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
  /** Public image URL or a data: URL the Android service can decode. */
  artworkUrl?: string;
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

/**
 * The Android service can download http(s) artwork itself. Relative artwork
 * (for example the in-process /media/ covers) is fetched here and sent as a
 * data URL, since the Java side cannot reach the WebView asset host.
 */
export async function resolveAndroidArtwork(src: string): Promise<string> {
  if (!src) return "";
  if (src.startsWith("data:") || /^https?:\/\//i.test(src)) return src;
  try {
    const response = await fetch(src);
    if (!response.ok) return "";
    const blob = await response.blob();
    if (blob.size > 1_500_000) return "";
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
      reader.onerror = () => resolve("");
      reader.readAsDataURL(blob);
    });
  } catch {
    return "";
  }
}
