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
});
