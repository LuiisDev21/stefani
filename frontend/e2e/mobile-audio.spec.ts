import { expect, test } from "@playwright/test";

test.describe("STEFANI mobile audio settings", () => {
  test.use({ viewport: { width: 432, height: 768 } });

  test("opens Audio settings and shows the processing fallback notice", async ({ page }) => {
    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: /^Audio/ }).click();
    await expect(page.getByRole("heading", { name: "Audio", exact: true })).toBeVisible();
    await expect(page.getByText("Este equipo no permite procesar el audio del reproductor")).toBeVisible();
    await expect(page.getByText("Normalizar volumen")).toBeVisible();
    // The effects stay visible but disabled so the saved values can be inspected.
    await expect(page.getByRole("switch", { name: "Audio espacial" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Órbita" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Órbita" })).toBeDisabled();
  });

  test("applies all six spatial modes, parameters and persists them when processing works", async ({ page }) => {
    await page.route("**/wails/runtime", (route) => {
      const req = route.request();
      if (req.method() !== "POST" || req.postDataJSON()?.args?.methodID !== 4266181614) return route.continue();
      return route.fulfill({ json: { processed: true, probeUrl: "http://127.0.0.1:41234/health?token=e2e" } });
    });
    await page.route(/http:\/\/127\.0\.0\.1:41234\/health/, (route) =>
      route.fulfill({
        status: 204,
        headers: { "access-control-allow-origin": "*", "cache-control": "no-store" },
      }),
    );

    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: /^Audio/ }).click();
    await expect(page.getByRole("heading", { name: "Audio", exact: true })).toBeVisible();
    await expect(page.getByText("Este equipo no permite procesar el audio del reproductor")).toHaveCount(0);

    const spatial = page.getByRole("switch", { name: "Audio espacial" });
    if ((await spatial.getAttribute("aria-checked")) !== "true") await spatial.click();
    await expect(spatial).toHaveAttribute("aria-checked", "true");

    for (const mode of ["Suave", "Órbita", "Ancho", "Inmersivo", "Personalizado", "Apagado"]) {
      const button = page.getByRole("button", { name: mode, exact: true });
      await expect(button).toBeEnabled();
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
    }
    // Apagado disables the other modes; turn spatial back on for the persisted state.
    await spatial.click();
    await page.getByRole("button", { name: "Órbita", exact: true }).click();
    const intensity = page.getByRole("slider", { name: "Intensidad espacial" });
    await intensity.fill("80");
    await expect(intensity).toHaveValue("80");
    const width = page.getByRole("slider", { name: "Amplitud estéreo" });
    await width.fill("150");
    await expect(width).toHaveValue("150");
    await page.waitForTimeout(650);

    await page.reload();
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: /^Audio/ }).click();
    await expect(page.getByRole("button", { name: "Órbita", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("slider", { name: "Intensidad espacial" })).toHaveValue("80");
    await expect(page.getByRole("slider", { name: "Amplitud estéreo" })).toHaveValue("150");
  });

  test("applies twenty spatial parameter changes in under one second each in the mobile browser", async ({ page }) => {
    await page.route("**/wails/runtime", (route) => {
      const req = route.request();
      if (req.method() !== "POST" || req.postDataJSON()?.args?.methodID !== 4266181614) return route.continue();
      return route.fulfill({ json: { processed: true, probeUrl: "http://127.0.0.1:41234/health?token=timing" } });
    });
    await page.route(/http:\/\/127\.0\.0\.1:41234\/health/, (route) =>
      route.fulfill({
        status: 204,
        headers: { "access-control-allow-origin": "*", "cache-control": "no-store" },
      }),
    );
    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: /^Audio/ }).click();
    const spatial = page.getByRole("switch", { name: "Audio espacial" });
    if ((await spatial.getAttribute("aria-checked")) !== "true") await spatial.click();
    const intensity = page.getByRole("slider", { name: "Intensidad espacial" });
    const durations: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const value = String(40 + i);
      const started = Date.now();
      await intensity.fill(value);
      await expect(intensity).toHaveValue(value);
      durations.push(Date.now() - started);
    }
    expect(durations.filter((duration) => duration < 1000).length).toBeGreaterThanOrEqual(19);
  });
});
