import { expect, test, type Page } from "@playwright/test";

async function waitForApp(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Inicio" })).toBeVisible();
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
});
