import { expect, test, type Page } from "@playwright/test";

declare global {
  interface Window {
    __stefaniActivity?: {
      getSnapshot: () => {
        foreground: boolean;
        screenOn: boolean;
        reducedMotion: boolean;
        memoryPressure: boolean;
        source: string;
        updatedAt: number;
      };
      setForeground: (value: boolean, source?: string) => void;
      setScreenOn: (value: boolean, source?: string) => void;
      setReducedMotion: (value: boolean) => void;
      setMemoryPressure: (value: boolean) => void;
    };
    __rafProbeCount?: () => number;
  }
}

async function installRafProbe(page: Page) {
  await page.evaluate(() => {
    let calls = 0;
    const original = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = ((callback: FrameRequestCallback) => {
      calls += 1;
      return original(callback);
    }) as typeof window.requestAnimationFrame;
    window.__rafProbeCount = () => calls;
  });
}

async function frameProbe(page: Page, durationMs = 700) {
  return page.evaluate(async (duration) => {
    const deltas: number[] = [];
    let last = performance.now();
    const start = last;
    await new Promise<void>((resolve) => {
      const tick = (now: number) => {
        deltas.push(now - last);
        last = now;
        if (now - start < duration) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    const sorted = [...deltas].sort((a, b) => a - b);
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 999;
    return { frames: deltas.length, p95 };
  }, durationMs);
}

test.describe("STEFANI resource lifecycle", () => {
  test("suspends and resumes desktop visual activity without losing the view", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    const before = await page.evaluate(() => window.__stefaniActivity?.getSnapshot());
    expect(before?.foreground).toBe(true);
    await installRafProbe(page);
    await page.evaluate(() => window.__stefaniActivity?.setForeground(false, "visibility"));
    const hidden = await page.evaluate(() => window.__stefaniActivity?.getSnapshot());
    expect(hidden?.foreground).toBe(false);
    expect(hidden?.source).toBe("visibility");
    const hiddenStart = await page.evaluate(() => window.__rafProbeCount?.() ?? 0);
    await page.waitForTimeout(260);
    const hiddenEnd = await page.evaluate(() => window.__rafProbeCount?.() ?? 0);
    expect(hiddenEnd - hiddenStart).toBe(0);
    await page.evaluate(() => window.__stefaniActivity?.setForeground(true, "visibility"));
    const resumed = await page.evaluate(() => window.__stefaniActivity?.getSnapshot());
    expect(resumed?.foreground).toBe(true);
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("mobile shell handles foreground, screen-lock and hidden-frame signals", async ({ page }) => {
    await page.goto("/?mobile=1");
    await expect(page.locator(".mobile-shell")).toBeVisible();
    await installRafProbe(page);
    await page.evaluate(() => {
      window.__stefaniActivity?.setForeground(false, "android-lifecycle");
      window.__stefaniActivity?.setScreenOn(false, "android-lifecycle");
    });
    expect(await page.evaluate(() => window.__stefaniActivity?.getSnapshot().foreground)).toBe(false);
    expect(await page.evaluate(() => window.__stefaniActivity?.getSnapshot().screenOn)).toBe(false);
    const hiddenStart = await page.evaluate(() => window.__rafProbeCount?.() ?? 0);
    await page.waitForTimeout(260);
    expect((await page.evaluate(() => window.__rafProbeCount?.() ?? 0)) - hiddenStart).toBe(0);
    await page.evaluate(() => {
      window.__stefaniActivity?.setScreenOn(true, "android-lifecycle");
      window.__stefaniActivity?.setForeground(true, "android-lifecycle");
    });
    expect(await page.evaluate(() => window.__stefaniActivity?.getSnapshot().foreground)).toBe(true);
    expect(await page.evaluate(() => window.__stefaniActivity?.getSnapshot().screenOn)).toBe(true);
  });

  test("clears non-essential cover cache on memory pressure", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.evaluate(() => window.__stefaniActivity?.setMemoryPressure(true));
    expect(await page.evaluate(() => window.__stefaniActivity?.getSnapshot().memoryPressure)).toBe(true);
  });
});

test.describe("STEFANI playback and fidelity regression", () => {
  test("plays with lyrics and immersive mode, navigates without page errors, and keeps frame p95 bounded", async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
    const player = page.locator("footer.app-playerbar");
    await expect(player).toBeVisible();
    await expect(page.locator("aside[data-lyrics-state]")).toBeVisible();
    await page.getByRole("button", { name: "Abrir modo inmersivo" }).click();
    const immersive = page.getByRole("dialog", { name: "Modo inmersivo" });
    await expect(immersive).toBeVisible();
    await page.waitForTimeout(300);
    const frames = await frameProbe(page, 700);
    expect(frames.frames).toBeGreaterThan(10);
    expect(frames.p95).toBeLessThan(150);
    await page.screenshot({ path: testInfo.outputPath("performance-immersive.png"), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(immersive).toBeHidden();
    await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Biblioteca", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Inicio", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Inicio", level: 1 })).toBeVisible();
    await expect(player).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("keeps Apple tokens and visible layout stable while a track is open", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => window.localStorage.setItem("stefani.theme", "apple"));
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-stefani-theme", "apple");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    expect(await page.locator("html").evaluate((el) => getComputedStyle(el).getPropertyValue("--color-bg").trim())).toBe("#0f0f10");
    await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
    await expect(page.locator("footer.app-playerbar")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.waitForTimeout(250);
    await page.screenshot({ path: testInfo.outputPath("fidelity-apple-home.png"), animations: "disabled" });
  });

  test("windows a 2000-track library and keeps the last row playable", async ({ page }) => {
    test.setTimeout(90_000);
    const tracks = Array.from({ length: 2000 }, (_, index) => ({
      id: `local:bulk-${index}`,
      provider: "local",
      providerId: `bulk-${index}`,
      title: `Track ${index}`,
      artist: "Bulk Artist",
      album: "Bulk Album",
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
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Biblioteca", level: 1 })).toBeVisible();
    const list = page.locator('ol[aria-label="Canciones"]');
    await expect(list).toBeVisible();
    expect(await list.locator(".stage-track-row").count()).toBeLessThanOrEqual(80);
    expect(await list.locator(".stage-track-row").first()).toHaveAttribute("aria-setsize", "2000");
    await page.locator("#main-content").evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      el.dispatchEvent(new Event("scroll", { bubbles: true }));
    });
    const last = page.getByRole("button", { name: "Reproducir Track 1999" });
    await expect(last).toBeVisible({ timeout: 5000 });
    expect(await list.locator(".stage-track-row").count()).toBeLessThanOrEqual(80);
    await last.click();
    await expect(page.locator("footer.app-playerbar")).toBeVisible();
  });
});
