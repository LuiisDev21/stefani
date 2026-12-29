import { expect, test, type Page } from "@playwright/test";

/**
 * Mobile preview: the Android shell is selected with ?mobile=1 while the real
 * Go service supplies data. The viewport matches the TinyDroid phone screen.
 */
test.describe("STEFANI mobile shell", () => {
  test.use({ viewport: { width: 432, height: 768 } });

  async function openMobile(page: Page) {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Navegación principal" })).toBeVisible();
    // The desktop title bar and its hamburger must not appear.
    await expect(page.getByRole("button", { name: "Abrir navegación" })).toHaveCount(0);
    return errors;
  }

  test("tabs, search, full player and Android back route", async ({ page }) => {
    const errors = await openMobile(page);
    const tabs = page.getByRole("navigation", { name: "Navegación principal" });

    await tabs.getByRole("button", { name: "Biblioteca" }).click();
    await expect(page.getByRole("heading", { name: "Biblioteca", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Guardadas/ })).toBeVisible();

    await tabs.getByRole("button", { name: "Buscar" }).click();
    const field = page.getByRole("searchbox", { name: "Buscar canciones" });
    await field.fill("paper");
    await expect(page.getByRole("region", { name: "Resultados" })).toBeVisible();
    const result = page.locator(".m-track .m-track-main").first();
    await expect(result).toBeVisible();
    await result.click();

    const mini = page.getByRole("button", { name: /Abrir reproductor:/ });
    await expect(mini).toBeVisible();
    await mini.click();
    await expect(page.getByRole("dialog", { name: "Reproductor" })).toBeVisible();
    // Android Back closes the full player first.
    expect(await page.evaluate(() => (window as unknown as { __stefaniAndroidBack?: () => boolean }).__stefaniAndroidBack?.())).toBe(true);
    await expect(page.getByRole("dialog", { name: "Reproductor" })).toHaveCount(0);

    await mini.click();
    await page.getByRole("button", { name: "Letra", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Letra" })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __stefaniAndroidBack?: () => boolean }).__stefaniAndroidBack?.())).toBe(true);
    await expect(page.getByRole("dialog", { name: "Letra" })).toHaveCount(0);

    // Close the full player, leave search, then Back at Home lets Android exit.
    expect(await page.evaluate(() => (window as unknown as { __stefaniAndroidBack?: () => boolean }).__stefaniAndroidBack?.())).toBe(true);
    await expect(page.getByRole("dialog", { name: "Reproductor" })).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __stefaniAndroidBack?: () => boolean }).__stefaniAndroidBack?.())).toBe(true);
    await expect(page.getByRole("heading", { name: "Biblioteca", exact: true })).toBeVisible();
    await tabs.getByRole("button", { name: "Inicio" }).click();
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __stefaniAndroidBack?: () => boolean }).__stefaniAndroidBack?.())).toBe(false);

    expect(errors).toEqual([]);
  });
});
