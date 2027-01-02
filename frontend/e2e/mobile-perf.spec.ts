import { expect, test, type Page } from "@playwright/test";

test.describe("STEFANI mobile performance probe", () => {
  test.use({ viewport: { width: 432, height: 768 } });

  test("scrolls Home without long frame stalls", async ({ page }) => {
    await page.goto("/?mobile=1");
    await expect(page.locator(".mobile-shell")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    const result = await page.evaluate(async () => {
      const scroller = document.querySelector(".m-scroll") as HTMLElement | null;
      if (!scroller) return { frames: 0, p95: 999, average: 999 };
      const deltas: number[] = [];
      let last = performance.now();
      const start = last;
      await new Promise<void>((resolve) => {
        const tick = (now: number) => {
          deltas.push(now - last);
          last = now;
          const progress = ((now - start) % 900) / 900;
          scroller.scrollTop = (scroller.scrollHeight - scroller.clientHeight) * progress;
          if (now - start < 900) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
      const sorted = [...deltas].sort((a, b) => a - b);
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 999;
      const average = deltas.reduce((sum, value) => sum + value, 0) / Math.max(1, deltas.length);
      return { frames: deltas.length, p95, average };
    });
    // Headless CI is noisy; this is a regression guard, not the 60 FPS device claim.
    console.log("mobile-perf", JSON.stringify(result));
    expect(result.frames).toBeGreaterThan(10);
    expect(result.p95).toBeLessThan(120);
  });

  test("stops hidden work and restores the mobile shell after lifecycle events", async ({ page }) => {
    await page.goto("/?mobile=1");
    await expect(page.locator(".mobile-shell")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.evaluate(() => {
      let calls = 0;
      const original = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = ((callback: FrameRequestCallback) => {
        calls += 1;
        return original(callback);
      }) as typeof window.requestAnimationFrame;
      (window as unknown as { __probeCount: () => number }).__probeCount = () => calls;
    });
    await page.evaluate(() => {
      const activity = (window as unknown as { __stefaniActivity: { setForeground: (v: boolean, s?: string) => void; setScreenOn: (v: boolean, s?: string) => void } }).__stefaniActivity;
      activity.setForeground(false, "android-lifecycle");
      activity.setScreenOn(false, "android-lifecycle");
    });
    const start = await page.evaluate(() => (window as unknown as { __probeCount: () => number }).__probeCount());
    await page.waitForTimeout(260);
    const end = await page.evaluate(() => (window as unknown as { __probeCount: () => number }).__probeCount());
    expect(end - start).toBe(0);
    await page.evaluate(() => {
      const activity = (window as unknown as { __stefaniActivity: { setForeground: (v: boolean, s?: string) => void; setScreenOn: (v: boolean, s?: string) => void } }).__stefaniActivity;
      activity.setScreenOn(true, "android-lifecycle");
      activity.setForeground(true, "android-lifecycle");
    });
    await expect(page.locator(".mobile-shell")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
  });

  test("plays a mobile track and keeps frame p95 bounded through the player", async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Buscar" }).click();
    const field = page.getByRole("searchbox", { name: "Buscar canciones" });
    await field.fill("paper");
    const results = page.getByRole("region", { name: "Resultados" });
    await expect(results).toBeVisible();
    await results.locator(".m-track").filter({ hasText: "Stefani Studio" }).locator(".m-track-main").first().click();
    const open = page.getByRole("button", { name: /Abrir reproductor:/ });
    await expect(open).toBeVisible();
    await open.click();
    await expect(page.getByRole("dialog", { name: "Reproductor" })).toBeVisible();
    await page.waitForTimeout(250);
    const result = await page.evaluate(async () => {
      const deltas: number[] = [];
      let last = performance.now();
      const start = last;
      await new Promise<void>((resolve) => {
        const tick = (now: number) => {
          deltas.push(now - last);
          last = now;
          if (now - start < 650) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
      const sorted = [...deltas].sort((a, b) => a - b);
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 999;
      return { frames: deltas.length, p95 };
    });
    expect(result.frames).toBeGreaterThan(10);
    expect(result.p95).toBeLessThan(150);
    expect(errors).toEqual([]);
  });

  test("windows a 2000-track mobile library and keeps the last row actionable", async ({ page }) => {
    test.setTimeout(90_000);
    const tracks = Array.from({ length: 2000 }, (_, index) => ({
      id: `local:mobile-${index}`,
      provider: "local",
      providerId: `mobile-${index}`,
      title: `Track ${index}`,
      artist: "Bulk Artist",
      album: "",
      durationMs: 180000,
      artworkUrl: "",
      externalUrl: "",
      audioUrl: "/media/demo:paper-boats",
      playable: true,
      inLibrary: true,
      favorite: false,
      unavailable: false,
      note: "",
      downloaded: false,
      downloadStatus: "",
      hasLyrics: false,
      lyricsSync: "",
    }));
    await page.route("**/wails/runtime", async (route) => {
      const args = route.request().postDataJSON()?.args;
      if (args?.methodID === 3102670385) return route.fulfill({ json: tracks });
      if (args?.methodID === 3259567964) {
        const response = await route.fetch();
        const data = await response.json();
        data.library = tracks;
        if (data.counts) data.counts.libraryTracks = tracks.length;
        return route.fulfill({ response, json: data });
      }
      return route.continue();
    });
    await page.goto("/?mobile=1");
    await expect(page.locator(".mobile-shell")).toBeVisible();
    await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Biblioteca" }).click();
    await expect(page.getByRole("heading", { name: "Biblioteca", level: 1 })).toBeVisible();
    const list = page.locator('ul[aria-label="Canciones"]');
    await expect(list).toBeVisible();
    expect(await list.locator(".m-track").count()).toBeLessThanOrEqual(80);
    const scroller = page.locator(".m-scroll");
    await scroller.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      el.dispatchEvent(new Event("scroll", { bubbles: true }));
    });
    const add = page.getByRole("button", { name: "Añadir Track 1999 a una lista" });
    await expect(add).toBeVisible({ timeout: 5000 });
    expect(await list.locator(".m-track").count()).toBeLessThanOrEqual(80);
    await add.click();
    await expect(page.getByRole("dialog", { name: "Agregar a una lista" })).toBeVisible();
  });
});
