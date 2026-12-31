import { expect, test } from "@playwright/test";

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
});
