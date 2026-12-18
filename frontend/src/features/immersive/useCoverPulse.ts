import { useEffect, useRef } from "react";
import { audioEngine } from "../../audio/engine";

/** Detect a bass onset, not just a loud passage. All values are spectrum magnitudes. */
export class CoverBeat {
  private average: number | undefined;
  private previous = 0;
  private lastBeat = -Infinity;

  sample(level: number, now: number): boolean {
    const average = this.average ?? level;
    const hit = level > 32 && level - average > Math.max(7, average * 0.065) &&
      level - this.previous > 2 && now - this.lastBeat >= 275;
    this.average = average + (level - average) * 0.12;
    this.previous = level;
    if (hit) this.lastBeat = now;
    return hit;
  }
}

/**
 * Read the existing audio graph without reconnecting it. Update only the artwork
 * layer, not React, and stop sampling when paused, hidden, or motion is disabled.
 */
export function useCoverPulse(enabled: boolean, scene: string, trackId?: string) {
  const target = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = target.current;
    if (!enabled || !trackId || !node?.animate) return;
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const spectrum = new Uint8Array(1024);
    let detector = new CoverBeat();
    let frame = 0;
    let lastRead = -Infinity;
    let heartbeat: Animation | undefined;
    // The square sleeve can move farther. A full-bleed cover is already large,
    // so use a smaller amount of zoom there without moving the lyrics or scrim.
    const primary = scene === "classic" ? "1.068" : "1.047";
    const secondary = scene === "classic" ? "1.031" : "1.024";

    function tick(now: number) {
      if (!node) return;
      if (now - lastRead >= 30) {
        lastRead = now;
        const ctx = audioEngine.getContext();
        if (ctx?.state === "running" && audioEngine.readSpectrum(spectrum)) {
          const hzPerBin = ctx.sampleRate / (spectrum.length * 2);
          const first = Math.max(1, Math.ceil(42 / hzPerBin));
          const last = Math.max(first, Math.floor(145 / hzPerBin));
          let energy = 0;
          for (let bin = first; bin <= last; bin++) energy += spectrum[bin];
          if (detector.sample(energy / (last - first + 1), now)) {
            heartbeat?.cancel();
            heartbeat = node.animate([
              { scale: "1", offset: 0 },
              { scale: primary, offset: .19 },
              { scale: "1.008", offset: .39 },
              { scale: secondary, offset: .57 },
              { scale: "1", offset: 1 },
            ], { duration: 275, easing: "ease-out" });
          }
        }
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      heartbeat?.cancel();
      detector = new CoverBeat();
      if (!motion?.matches && !document.hidden) frame = requestAnimationFrame(tick);
    }
    motion?.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      motion?.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      cancelAnimationFrame(frame);
      heartbeat?.cancel();
    };
  }, [enabled, scene, trackId]);
  return target;
}
