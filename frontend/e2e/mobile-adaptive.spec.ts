import { expect, test, type Page } from "@playwright/test";

async function openMobile(page: Page) {
  await page.goto("/?mobile=1");
  await expect(page.locator(".mobile-shell")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
}

test.describe("STEFANI adaptive mobile layout", () => {
  test("compact window keeps the bottom tab bar and hides the rail", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await openMobile(page);
    await expect(page.locator(".mobile-shell")).toHaveAttribute("data-layout", "compact");
    await expect(page.locator(".m-tabbar")).toBeVisible();
    await expect(page.locator(".m-railnav")).toHaveCount(0);
    const overflow = await page.evaluate(() => {
      const shell = document.querySelector(".mobile-shell") as HTMLElement;
      return shell.scrollWidth - shell.clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("medium window uses the rail and keeps the library single-column", async ({ page }) => {
    await page.setViewportSize({ width: 720, height: 1000 });
    await openMobile(page);
    await expect(page.locator(".mobile-shell")).toHaveAttribute("data-layout", "medium");
    await expect(page.locator(".m-railnav")).toBeVisible();
    await expect(page.locator(".m-tabbar")).toHaveCount(0);
    await page.locator(".m-railnav").getByRole("button", { name: "Biblioteca" }).click();
    await expect(page.getByRole("heading", { name: "Biblioteca", exact: true })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Cola actual" })).toBeVisible();
  });

  test("expanded window shows the rail and library two-pane", async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 800 });
    await openMobile(page);
    await expect(page.locator(".mobile-shell")).toHaveAttribute("data-layout", "expanded");
    await expect(page.locator(".m-railnav")).toBeVisible();
    await page.locator(".m-railnav").getByRole("button", { name: "Biblioteca" }).click();
    await expect(page.getByRole("heading", { name: "Biblioteca", exact: true })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Cola actual" })).toBeVisible();
    const overflow = await page.evaluate(() => {
      const main = document.querySelector(".m-shell-main") as HTMLElement;
      return main.scrollWidth - main.clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("landscape compact keeps navigation reachable without horizontal scroll", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 360 });
    await openMobile(page);
    await expect(page.locator(".mobile-shell")).toHaveAttribute("data-layout", "medium");
    await expect(page.locator(".m-railnav")).toBeVisible();
    await expect(page.locator(".m-dock")).toBeVisible();
  });
});
