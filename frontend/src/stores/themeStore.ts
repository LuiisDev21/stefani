import { create } from "zustand";
import {
  APPLE_THEME_ID,
  applyTheme,
  dominantAccent,
  isAccentMode,
  isThemeId,
  loadStoredAccentMode,
  loadStoredTheme,
  persistAccentMode,
  persistThemeId,
  themeAppearance,
  type AccentMode,
  type ThemeId,
} from "../lib/theme";
import { isAndroidPlatform } from "../lib/platform";

/**
 * Appearance state: the selected theme tokens plus how --color-accent is
 * chosen. The theme is applied straight to the document root on every change.
 */

let coverRequest = 0;
const IMMERSIVE_PULSE_KEY = "stefani:immersive-cover-pulse:v1";

interface ThemeState {
  themeId: ThemeId;
  accentMode: AccentMode;
  coverAccent: string | null;
  immersiveCoverPulse: boolean;
  setImmersiveCoverPulse: (enabled: boolean) => void;
  initTheme: () => void;
  setTheme: (id: string) => void;
  setAccentMode: (mode: string) => void;
  refreshCoverAccent: (url: string) => Promise<void>;
}

function documentRoot(): HTMLElement | null {
  return typeof document === "undefined" ? null : document.documentElement;
}

function paint(themeId: ThemeId, accentMode: AccentMode, coverAccent: string | null): void {
  const root = documentRoot();
  if (!root) return;
  const accent = accentMode === "cover" && coverAccent ? coverAccent : undefined;
  applyTheme(root, themeId, accent);
}

/** Keeps Android status/navigation icon contrast in step with the active theme. */
function syncSystemBars(themeId: ThemeId): void {
  if (typeof window === "undefined") return;
  const bridge = (window as unknown as { wails?: { stefaniSystemBars?: (appearance: "light" | "dark") => void } }).wails;
  try {
    bridge?.stefaniSystemBars?.(themeAppearance(themeId));
  } catch { /* Optional native bridge. */ }
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  themeId: "stefani",
  accentMode: "theme",
  coverAccent: null,
  immersiveCoverPulse: true,

  setImmersiveCoverPulse: (enabled) => {
    set({ immersiveCoverPulse: enabled });
    try { window.localStorage.setItem(IMMERSIVE_PULSE_KEY, enabled ? "on" : "off"); } catch { /* Optional storage. */ }
  },

  initTheme: () => {
    const stored = loadStoredTheme();
    const themeId = isAndroidPlatform() && stored === APPLE_THEME_ID ? "stefani" : stored;
    const accentMode = loadStoredAccentMode();
    let immersiveCoverPulse = true;
    try { immersiveCoverPulse = window.localStorage.getItem(IMMERSIVE_PULSE_KEY) !== "off"; } catch { /* Optional storage. */ }
    set({ themeId, accentMode, coverAccent: null, immersiveCoverPulse });
    paint(themeId, accentMode, null);
    syncSystemBars(themeId);
  },

  setTheme: (id) => {
    if (!isThemeId(id) || (isAndroidPlatform() && id === APPLE_THEME_ID)) return;
    persistThemeId(id);
    const { accentMode, coverAccent } = get();
    set({ themeId: id });
    paint(id, accentMode, coverAccent);
    syncSystemBars(id);
  },

  setAccentMode: (mode) => {
    if (!isAccentMode(mode)) return;
    persistAccentMode(mode);
    const { themeId, coverAccent } = get();
    set({ accentMode: mode });
    if (mode === "theme") {
      coverRequest += 1;
      paint(themeId, mode, null);
      return;
    }
    paint(themeId, mode, coverAccent);
  },

  refreshCoverAccent: async (url) => {
    const token = ++coverRequest;
    if (get().accentMode !== "cover" || !url) {
      set({ coverAccent: null });
      paint(get().themeId, get().accentMode, null);
      return;
    }
    const color = await dominantAccent(url);
    // A newer track or a mode change already answered: drop this result.
    if (token !== coverRequest) return;
    if (get().accentMode !== "cover") return;
    set({ coverAccent: color });
    paint(get().themeId, get().accentMode, color);
  },
}));
