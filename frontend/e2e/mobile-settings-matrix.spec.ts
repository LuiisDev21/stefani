import { expect, test, type Page } from "@playwright/test";

const THEMES = ["stefani", "papel", "medianoche", "vino", "bosque", "niebla", "artpop", "joanne", "paradise"];

async function assertNoHorizontalOverflow(page: Page, selector: string) {
  const overflow = await page.evaluate((target) => {
    const node = document.querySelector(target) as HTMLElement | null;
    const shell = document.querySelector(".mobile-shell") as HTMLElement | null;
    const nodeOverflow = node ? node.scrollWidth - node.clientWidth : 0;
    const shellOverflow = shell ? shell.scrollWidth - shell.clientWidth : 0;
    return Math.max(nodeOverflow, shellOverflow, document.documentElement.scrollWidth - document.documentElement.clientWidth);
  }, selector);
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe("STEFANI mobile settings matrix", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("Audio and Cuenta stay reachable at 360px, 200% text and all nine themes", async ({ page }) => {
    test.setTimeout(180_000);
    await page.route("**/wails/runtime", (route) => {
      const req = route.request();
      const args = req.method() === "POST" ? req.postDataJSON()?.args : null;
      if (args?.methodID === 4266181614) {
        return route.fulfill({ json: { processed: true, probeUrl: "http://127.0.0.1:41234/health?token=matrix" } });
      }
      if (args?.methodID === 514642179) {
        return route.fulfill({ json: { connected: false, loginIssue: "blocked" } });
      }
      return route.continue();
    });
    await page.route(/http:\/\/127\.0\.0\.1:41234\/health/, (route) =>
      route.fulfill({
        status: 204,
        headers: { "access-control-allow-origin": "*", "cache-control": "no-store" },
      }),
    );

    for (const theme of THEMES) {
      await page.goto("/?mobile=1");
      await page.evaluate((value) => localStorage.setItem("stefani.theme", value), theme);
      await page.reload();
      await expect(page.locator(".mobile-shell")).toBeVisible();
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });

      await page.locator(".m-tabbar").getByRole("button", { name: "Ajustes" }).click();
      await expect(page.getByRole("heading", { name: "Ajustes", exact: true })).toBeVisible();
      await assertNoHorizontalOverflow(page, ".m-settings-scroll");

      await page.getByRole("button", { name: /^Audio/ }).click();
      await expect(page.getByRole("heading", { name: "Audio", exact: true })).toBeVisible();
      await expect(page.getByRole("switch", { name: "Audio espacial" })).toBeEnabled();
      for (const mode of ["Apagado", "Suave", "Órbita", "Ancho", "Inmersivo", "Personalizado"]) {
        await expect(page.getByRole("button", { name: mode, exact: true })).toBeVisible();
      }
      await expect(page.getByRole("slider", { name: "Intensidad espacial" })).toBeVisible();
      await assertNoHorizontalOverflow(page, ".m-settings-scroll");

      await page.getByRole("button", { name: "Volver a ajustes" }).click();
      await page.getByRole("button", { name: /^Cuenta/ }).click();
      await expect(page.getByRole("heading", { name: "Cuenta", exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Conectar" })).toBeVisible();
      await assertNoHorizontalOverflow(page, ".m-settings-scroll");
    }
  });
});
