/**
 * Thin bridge to the Android media foreground service. The Java side exposes
 * stefaniPlayback(json) on the window.wails interface; everywhere else this is
 * a safe no-op.
 */
export interface AndroidPlaybackState {
  state: "playing" | "paused" | "stopped";
  title?: string;
  artist?: string;
  durationMs?: number;
  positionMs?: number;
}

interface AndroidWails {
  stefaniPlayback?: (json: string) => void;
}

export function sendAndroidPlayback(state: AndroidPlaybackState): void {
  try {
    const wails = (window as unknown as { wails?: AndroidWails }).wails;
    if (wails && typeof wails.stefaniPlayback === "function") {
      wails.stefaniPlayback(JSON.stringify(state));
    }
  } catch {
    // The native interface is optional (browser previews, tests).
  }
}
