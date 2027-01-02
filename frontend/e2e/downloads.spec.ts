import { expect, test, type Page } from "@playwright/test";

async function waitForApp(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Inicio" })).toBeVisible();
}

async function createPlaylistWithPaperBoats(page: Page, name: string) {
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  const row = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Reproducir Paper Boats" }) });
  await row.getByRole("button", { name: "Agregar a una lista" }).click();
  const dialog = page.getByRole("dialog", { name: "Agregar a una lista" });
  await dialog.getByLabel("Nueva lista").fill(name);
  await dialog.getByRole("button", { name: "Crear y agregar" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Canción añadida." })).toBeVisible();
  await dialog.getByRole("button", { name: "Listo", exact: true }).click();
  await page.getByRole("button", { name: "Abrir lista " + name }).click();
}

test.describe("STEFANI offline downloads UI", () => {
  test("opens the downloads section from the library", async ({ page }) => {
    await waitForApp(page);
    await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
    await page.getByRole("button", { name: "Descargas", exact: true }).first().click();
    await expect(page.getByRole("heading", { name: "Descargas" })).toBeVisible();
    await expect(page.getByText("Todavía no descargaste canciones")).toBeVisible();
    await expect(page.getByText("Carpeta actual")).toHaveCount(0);
    await page.getByRole("button", { name: "Volver" }).click();
    await expect(page.getByRole("heading", { name: "Biblioteca" })).toBeVisible();
  });

  test("shows the downloads folder setting in desktop settings", async ({ page }) => {
    await waitForApp(page);
    await page.getByRole("button", { name: "Ajustes", exact: true }).click();
    await page.getByRole("button", { name: "Descargas", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Descargas" })).toBeVisible();
    await expect(page.getByText("Carpeta actual")).toBeVisible();
    await expect(page.getByRole("button", { name: /Elegir carpeta/ })).toBeVisible();
  });

  test("shows the offline error and empty downloads state on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 432, height: 768 });
    await page.route("**/wails/runtime*", async (route) => {
      const body = route.request().postData() ?? "";
      if (body.includes("2431089711")) {
        await route.fulfill({ status: 503, contentType: "text/plain", body: "Sin conexión" });
      } else {
        await route.continue();
      }
    });
    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    const tabs = page.getByRole("navigation", { name: "Navegación principal" });
    await tabs.getByRole("button", { name: "Biblioteca" }).click();
    await page.getByRole("button", { name: /^Descargas/ }).click();
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("Sin conexión");
    await expect(page.getByText("Todavía no descargaste canciones")).toBeVisible();
    await alert.getByRole("button", { name: "Cerrar" }).click();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("keeps download settings touch targets at least 44px on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 432, height: 768 });
    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: /^Descargas/ }).click();
    const choose = page.getByRole("button", { name: /Elegir carpeta/ });
    await expect(choose).toBeVisible();
    const box = await choose.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });

  test("aligns playlist search with the sort dropdown and animates the download button", async ({ page }) => {
    const name = "Descarga UI " + Date.now();
    await waitForApp(page);
    await createPlaylistWithPaperBoats(page, name);

    await page.setViewportSize({ width: 1024, height: 768 });
    await page.getByRole("button", { name: "Cola de reproducción" }).click();
    await expect(page.getByRole("complementary", { name: "Cola", exact: true })).toBeVisible();
    const sort = page.getByRole("combobox", { name: "Orden de la lista" });
    const search = page.getByRole("searchbox", { name: "Buscar en esta lista" });
    const searchBar = page.locator(".stage-playlist-filter");
    const sortBox = await sort.boundingBox();
    const searchBox = await searchBar.boundingBox();
    expect(sortBox).not.toBeNull();
    expect(searchBox).not.toBeNull();
    expect(Math.abs(sortBox!.height - searchBox!.height)).toBeLessThanOrEqual(1.5);
    expect(Math.abs((sortBox!.y + sortBox!.height / 2) - (searchBox!.y + searchBox!.height / 2))).toBeLessThanOrEqual(1.5);
    expect(searchBox!.x).toBeGreaterThanOrEqual(sortBox!.x + sortBox!.width - 1);
    expect(searchBox!.x + searchBox!.width).toBeLessThanOrEqual(1024);
    await expect(search).toBeVisible();
    expect(await page.locator("#main-content").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);

    await page.setViewportSize({ width: 1440, height: 900 });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let calls = 0;
    await page.route("**/wails/runtime*", async (route) => {
      const req = route.request();
      const args = req.method() === "POST" ? req.postDataJSON()?.args : null;
      if (args?.methodID === 1980213554) {
        calls += 1;
        await gate;
        return route.fulfill({ json: { batchId: "b-ui", title: name, queued: 1, skipped: 0, failed: 0 } });
      }
      await route.continue();
    });

    try {
      await page.getByRole("button", { name: "Descargar", exact: true }).click();
      const busy = page.getByRole("button", { name: "Descargando…", exact: true });
      await expect(busy).toBeVisible();
      await expect(busy).toBeDisabled();
      await expect(busy).toHaveAttribute("aria-busy", "true");
      await expect.poll(() => calls).toBe(1);
      release();
      await expect(page.getByText(`Lote "${name}": 1 en cola, 0 omitidas, 0 fallidas`)).toBeVisible();
      await expect(page.getByRole("button", { name: "Descargar", exact: true })).toBeEnabled();
    } finally {
      release();
    }
  });

  test("shows a visible error when queueing a playlist download fails", async ({ page }) => {
    const name = "Descarga Error " + Date.now();
    await waitForApp(page);
    await createPlaylistWithPaperBoats(page, name);
    await page.route("**/wails/runtime*", async (route) => {
      const req = route.request();
      const args = req.method() === "POST" ? req.postDataJSON()?.args : null;
      if (args?.methodID === 1980213554) {
        return route.fulfill({ status: 422, contentType: "text/plain", body: "list downloads: SQL logic error: no such table: downloads (1)" });
      }
      await route.continue();
    });

    await page.getByRole("button", { name: "Descargar", exact: true }).click();
    await expect(page.getByText(/no such table: downloads/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Descargar", exact: true })).toBeEnabled();
  });
});
