import { chromium } from "playwright";
import { performance } from "node:perf_hooks";

/**
 * Local-only CDP scenario probe. The desktop app must be running with
 * STEFANI_DEBUG_WEBVIEW=1 (remote debugging port 9222). Prints one JSON line
 * with the web metrics consumed by scripts/perf/measure-windows.ps1.
 */
function arg(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

async function measure(page: import("playwright").Page, durationMs: number) {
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
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? null;
    const memory = (performance as unknown as { memory?: { usedJSHeapSize?: number } }).memory;
    return {
      frames: deltas.length,
      frameP95Ms: p95,
      jsHeapBytes: memory?.usedJSHeapSize ?? null,
      domNodes: document.getElementsByTagName("*").length,
    };
  }, durationMs);
}

const durationMs = Number(arg("duration-ms", "10000"));
const mode = arg("mode", "idle");
const endpoint = arg("endpoint", "http://127.0.0.1:9222");

const browser = await chromium.connectOverCDP(endpoint);
const contexts = browser.contexts();
const pages = contexts.flatMap((context) => context.pages());
const page = pages.find((candidate) => candidate.url().startsWith("http")) ?? pages[0];
if (!page) {
  console.log(JSON.stringify({ error: "no page in CDP endpoint" }));
  process.exit(1);
}
await page.waitForFunction(() => document.body && document.querySelectorAll("*").length > 30, undefined, { timeout: 30000 });
await page.waitForTimeout(1500);
if (mode === "playback") {
  await page.evaluate(() => {
    const play = document.querySelector<HTMLElement>("[data-stefani-player]");
    void play;
  });
}
const metrics = await measure(page, durationMs);
console.log(JSON.stringify({ mode, durationMs, ...metrics, capturedAt: new Date().toISOString() }));
await browser.close();
