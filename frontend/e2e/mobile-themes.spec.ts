import { expect, test } from "@playwright/test";

test.describe("STEFANI mobile theme previews", () => {
  test.use({ viewport: { width: 432, height: 768 } });

  test("settings shows nine live mobile previews and applies themes", async ({ page }) => {
    await page.goto("/?mobile=1");
    await expect(page.locator(".mobile-shell")).toBeVisible();
    await page.locator(".m-tabbar").getByRole("button", { name: "Ajustes" }).click();
    await expect(page.getByRole("heading", { name: "Ajustes", exact: true })).toBeVisible();
    await page.getByRole("button", { name: /^Apariencia/ }).click();
    await expect(page.getByRole("heading", { name: "Apariencia", exact: true })).toBeVisible();
    await expect(page.locator(".m-theme-preview")).toHaveCount(9);
    await expect(page.locator("svg.theme-shot")).toHaveCount(0);

    await page.getByRole("button", { name: "Claro", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-stefani-theme", "papel");
    await expect(page.locator('[data-theme-preview="papel"]')).toHaveAttribute("data-theme-preview-interactive", "false");
    await page.getByRole("button", { name: "Oscuro", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-stefani-theme", "stefani");
  });
});
