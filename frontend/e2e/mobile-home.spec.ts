import { expect, test, type Page } from "@playwright/test";

async function playDemoTrack(page: Page) {
  await page.goto("/?mobile=1");
  await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Buscar" }).click();
  const field = page.getByRole("searchbox", { name: "Buscar canciones" });
  await field.fill("paper");
  const results = page.getByRole("region", { name: "Resultados" });
  await expect(results).toBeVisible();
  await results.locator(".m-track").filter({ hasText: "Stefani Studio" }).locator(".m-track-main").first().click();
  await expect(page.getByRole("button", { name: /Abrir reproductor:/ })).toBeVisible();
}

test.describe("STEFANI mobile home and mixes without an account", () => {
  test.use({ viewport: { width: 432, height: 768 } });

  test("shows local replay history without an account", async ({ page }) => {
    await page.route("**/wails/runtime", async (route) => {
      const req = route.request();
      const args = req.method() === "POST" ? req.postDataJSON()?.args : null;
      if (args?.methodID !== 3259567964) return route.continue();
      const response = await route.fetch();
      const data = await response.json();
      const source = data.recentlyPlayed?.[0] ?? data.library?.[0];
      data.recentlyPlayed = source ? [{ ...source, id: "demo:paper-boats", title: "Local Replay", playable: true, audioUrl: "/media/demo:paper-boats" }] : [];
      return route.fulfill({ response, json: data });
    });

    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await expect(page.getByText("Escuchado hace poco").first()).toBeVisible();
    await expect(page.getByText("Local Replay").first()).toBeVisible();
  });

  test("starts ten mixes from a song without an account and fills the queue each time", async ({ page }) => {
    let attempts = 0;
    await page.route("**/wails/runtime", (route) => {
      const req = route.request();
      const args = req.method() === "POST" ? req.postDataJSON()?.args : null;
      if (args?.methodID !== 2939678383) return route.continue();
      attempts += 1;
      const n = attempts;
      return route.fulfill({
        json: [{
          id: "ytmusic:mix-" + n, provider: "ytmusic", providerId: "mix-" + n,
          title: "Mix " + n, artist: "Artist", album: "", durationMs: 180000,
          artworkUrl: "", externalUrl: "", audioUrl: "/media/ytmusic:mix-" + n,
          playable: true, inLibrary: false, favorite: false, unavailable: false, note: "",
        }],
      });
    });

    await playDemoTrack(page);
    await page.getByRole("button", { name: /Abrir reproductor:/ }).click();
    await expect(page.getByRole("dialog", { name: "Reproductor" })).toBeVisible();

    let filled = 0;
    for (let n = 1; n <= 10; n += 1) {
      await page.getByRole("button", { name: "Mix de esta canción" }).click();
      await expect(page.locator(".m-now-title")).toHaveText("Mix " + n);
      filled += 1;
    }
    expect(attempts).toBe(10);
    expect(filled).toBe(10);
  });

  test("explains an offline mix without losing the current song", async ({ page }) => {
    await page.route("**/wails/runtime", (route) => {
      const req = route.request();
      const args = req.method() === "POST" ? req.postDataJSON()?.args : null;
      if (args?.methodID === 2939678383) return route.fulfill({ status: 422, body: "radio down" });
      return route.continue();
    });

    await playDemoTrack(page);
    await page.getByRole("button", { name: /Abrir reproductor:/ }).click();
    await expect(page.getByRole("dialog", { name: "Reproductor" })).toBeVisible();
    const titleBefore = await page.locator(".m-now-title").textContent();
    await page.getByRole("button", { name: "Mix de esta canción" }).click();
    await expect(page.getByText("No hay un mix disponible para esta canción")).toBeVisible();
    await expect(page.locator(".m-now-title")).toHaveText(titleBefore ?? "");
  });
});
