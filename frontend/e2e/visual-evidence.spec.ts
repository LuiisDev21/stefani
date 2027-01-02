import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const outDir = resolve(process.cwd(), "../specs/007-optimizacion-recursos-desktop-movil/screenshots/after-desktop");
mkdirSync(outDir, { recursive: true });

async function waitForApp(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Inicio" })).toBeVisible();
}

test("captures desktop after-optimization evidence for the feature report", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => window.localStorage.setItem("stefani.theme", "apple"));
  await waitForApp(page);
  await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
  const player = page.locator("footer.app-playerbar");
  await expect(player).toBeVisible();
  await expect(page.locator("aside[data-lyrics-state]")).toBeVisible();
  await page.waitForTimeout(350);
  await page.screenshot({ path: testInfo.outputPath("home.png"), animations: "disabled" });

  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await page.getByRole("navigation", { name: "Secciones de ajustes" }).getByRole("button", { name: "Apariencia", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Apariencia", exact: true })).toBeVisible();
  await page.waitForTimeout(250);
  await page.screenshot({ path: testInfo.outputPath("settings.png"), animations: "disabled" });

  await page.getByRole("button", { name: "Inicio", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Inicio", level: 1 })).toBeVisible();
  const add = player.getByRole("button", { name: "Agregar a una lista" });
  await add.click();
  const picker = page.getByRole("dialog", { name: "Agregar a una lista" });
  const playlistName = `Perf ${Date.now().toString().slice(-4)}`;
  await picker.getByLabel("Nueva lista").fill(playlistName);
  await picker.getByRole("button", { name: "Crear y agregar" }).click();
  await expect(picker.getByRole("button", { name: new RegExp(playlistName) })).toHaveAttribute("aria-pressed", "true");
  await picker.getByRole("button", { name: "Listo", exact: true }).click();
  await expect(picker).toBeHidden();
  await page.getByRole("button", { name: "Abrir lista " + playlistName, exact: true }).click();
  await expect(page.locator(".stage-playlist-row")).toHaveCount(1);
  await page.waitForTimeout(250);
  await page.screenshot({ path: testInfo.outputPath("playlist.png"), animations: "disabled" });

  await page.getByRole("button", { name: "Abrir modo inmersivo" }).click();
  const immersive = page.getByRole("dialog", { name: "Modo inmersivo" });
  await expect(immersive).toBeVisible();
  await page.waitForTimeout(450);
  await page.screenshot({ path: testInfo.outputPath("immersive.png"), animations: "disabled" });
  await page.keyboard.press("Escape");
  await expect(immersive).toBeHidden();
});
