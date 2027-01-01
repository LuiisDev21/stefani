/**
 * Theme tokens and cover-derived accent.
 *
 * Every colour the UI reads is a CSS custom property declared in
 * styles/index.css. A theme is a complete token set with those same names, so
 * switching themes is one pass of setProperty on the document root and no
 * component needs to know which theme is active.
 */

import type { WindowEffect } from "./types";

export const STANDARD_THEME_IDS = ["stefani", "papel", "medianoche", "vino", "bosque", "niebla"] as const;
export const DEVELOPER_THEME_IDS = ["artpop", "joanne", "paradise"] as const;
export const APPLE_THEME_ID = "apple" as const;
/** The nine themes shared with the Android/mobile catalogue. */
export const MOBILE_THEME_IDS = [...STANDARD_THEME_IDS, ...DEVELOPER_THEME_IDS] as const;
/** Desktop keeps the nine existing themes and adds Apple in the normal section. */
export const DESKTOP_STANDARD_THEME_IDS = [...STANDARD_THEME_IDS, APPLE_THEME_ID] as const;
export const DESKTOP_THEME_IDS = [...DESKTOP_STANDARD_THEME_IDS, ...DEVELOPER_THEME_IDS] as const;
export const THEME_IDS = MOBILE_THEME_IDS;
export type ThemeId = (typeof DESKTOP_THEME_IDS)[number];
export type AccentMode = "theme" | "cover";

export const THEME_STORAGE_KEY = "stefani.theme";
export const ACCENT_STORAGE_KEY = "stefani.accent";

export const ACCENT_MODES: AccentMode[] = ["theme", "cover"];
export const WINDOW_EFFECTS: WindowEffect[] = ["solid", "mica", "acrylic", "transparent"];

export const THEME_LABELS: Record<ThemeId, string> = {
  stefani: "Oscuro",
  papel: "Claro",
  medianoche: "Medianoche",
  vino: "Vino",
  bosque: "Bosque",
  niebla: "Niebla",
  artpop: "ARTPOP",
  joanne: "Joanne",
  paradise: "Paradise",
  apple: "Apple",
};

export const THEME_DESCRIPTIONS: Record<ThemeId, string> = {
  stefani: "Negro neutro y texto claro.",
  papel: "Fondo crema y texto oscuro.",
  medianoche: "Azul profundo con acentos celestes.",
  vino: "Burdeos oscuro con acentos rosa.",
  bosque: "Verde oscuro con acentos salvia.",
  niebla: "Fondo claro frío con acentos azules.",
  artpop: "Fucsia, azul eléctrico y plata sobre violeta oscuro.",
  joanne: "Marfil, azul gastado y rosa empolvado.",
  paradise: "Dorado champán y bronce, con acentos verde petróleo.",
  apple: "Carbón oscuro con acentos verdes, superficies suaves y reproductor flotante.",
};

export const ACCENT_LABELS: Record<AccentMode, string> = {
  theme: "Del tema",
  cover: "De la portada",
};

export const WINDOW_EFFECT_DESCRIPTIONS: Record<WindowEffect, string> = {
  solid: "Fondo uniforme, sin mostrar el escritorio.",
  mica: "Toma un matiz del fondo de escritorio en Windows compatible.",
  acrylic: "Difumina lo que queda detrás, cuando Windows lo permite.",
  transparent: "Deja ver lo que queda detrás sin desenfoque, con un tinte para leer mejor.",
};

export const WINDOW_EFFECT_LABELS: Record<WindowEffect, string> = {
  solid: "Sólida",
  mica: "Mica",
  acrylic: "Acrílico",
  transparent: "Transparente",
};

/**
 * Token sets. stefani mirrors the values in styles/index.css exactly; papel
 * is a warm light paper surface with dark ink and the same token names.
 */
export const THEME_TOKENS: Record<ThemeId, Record<string, string>> = {
  stefani: {
    "--color-bg": "#07080a",
    "--color-elevated": "#0d0d0d",
    "--color-surface": "#101111",
    "--color-card": "#121212",
    "--color-ink": "#f4f4f6",
    "--color-body": "#cdcdcd",
    "--color-muted": "#a9a9ab",
    "--color-faint": "#909193",
    "--color-ash": "#7c7d80",
    "--color-line": "#242728",
    "--color-line-soft": "rgba(255, 255, 255, 0.07)",
    "--color-line-strong": "rgba(255, 255, 255, 0.16)",
    "--color-accent": "#ffffff",
    "--color-accent-focus": "#e8e8e8",
    "--color-on-accent": "#000000",
    "--color-danger": "#ff6161",
    "--color-amber": "#ffc000",
    "--color-titlebar": "#0b0c0e",
    "--color-titlebar-ink": "#f4f4f6",
    "--color-titlebar-muted": "#9a9a9d",
    "--color-titlebar-line": "#242728",
    "--color-titlebar-field": "rgba(255, 255, 255, 0.06)",
    "--color-titlebar-hover": "rgba(255, 255, 255, 0.08)",
    "--color-titlebar-close": "#c42b1c",
    "--color-titlebar-on-close": "#ffffff",
    "--color-window-shell": "rgba(7, 8, 10, 0.35)",
    "--color-window-panel": "rgba(13, 13, 13, 0.66)",
    "--color-window-titlebar": "rgba(11, 12, 14, 0.86)",
    "--color-window-border": "rgba(255, 255, 255, 0.14)",
    "--color-window-frame": "rgba(178, 92, 106, 0.34)",
  },
  apple: {
    "--color-bg": "#0f0f10",
    "--color-elevated": "#18181a",
    "--color-surface": "#212124",
    "--color-card": "#2c2c30",
    "--color-ink": "#f5f5f5",
    "--color-body": "#e4e4e7",
    "--color-muted": "#a1a1aa",
    "--color-faint": "#9898a1",
    "--color-ash": "#93939c",
    "--color-line": "#3a3a40",
    "--color-line-soft": "#27272b",
    "--color-line-strong": "#3a3a40",
    "--color-accent": "#ffffff",
    "--color-accent-focus": "#e5e5e5",
    "--color-on-accent": "#0f0f10",
    "--color-danger": "#f87171",
    "--color-amber": "#fbbf24",
    "--color-titlebar": "#0f0f10",
    "--color-titlebar-ink": "#f5f5f5",
    "--color-titlebar-muted": "#a1a1aa",
    "--color-titlebar-line": "#27272b",
    "--color-titlebar-field": "#212124",
    "--color-titlebar-hover": "#2c2c30",
    "--color-titlebar-close": "#dc2626",
    "--color-titlebar-on-close": "#ffffff",
    "--color-window-shell": "rgba(15, 15, 16, 0.50)",
    "--color-window-panel": "rgba(24, 24, 26, 0.85)",
    "--color-window-titlebar": "rgba(15, 15, 16, 0.96)",
    "--color-window-border": "#3a3a40",
    "--color-window-frame": "rgba(62, 62, 68, 0.50)",
  },
  papel: {
    "--color-bg": "#f5f1e8",
    "--color-elevated": "#fbf8f1",
    "--color-surface": "#f0ebe0",
    "--color-card": "#ebe5d8",
    "--color-ink": "#1d1b17",
    "--color-body": "#3b3832",
    "--color-muted": "#5f5a51",
    "--color-faint": "#756e62",
    "--color-ash": "#8f8779",
    "--color-line": "#d8d0c1",
    "--color-line-soft": "rgba(29, 27, 23, 0.08)",
    "--color-line-strong": "rgba(29, 27, 23, 0.2)",
    "--color-accent": "#1d1b17",
    "--color-accent-focus": "#3a362e",
    "--color-on-accent": "#fbf8f1",
    "--color-danger": "#b63a2e",
    "--color-amber": "#a96500",
    "--color-titlebar": "#f1ece2",
    "--color-titlebar-ink": "#1d1b17",
    "--color-titlebar-muted": "#6b655b",
    "--color-titlebar-line": "#d8d0c1",
    "--color-titlebar-field": "rgba(29, 27, 23, 0.05)",
    "--color-titlebar-hover": "rgba(29, 27, 23, 0.07)",
    "--color-titlebar-close": "#c42b1c",
    "--color-titlebar-on-close": "#ffffff",
    "--color-window-shell": "rgba(245, 241, 232, 0.55)",
    "--color-window-panel": "rgba(251, 248, 241, 0.78)",
    "--color-window-titlebar": "rgba(241, 236, 226, 0.88)",
    "--color-window-border": "rgba(29, 27, 23, 0.18)",
    "--color-window-frame": "rgba(122, 54, 64, 0.30)",
  },
  medianoche: {
    "--color-bg": "#0b1424",
    "--color-elevated": "#111e32",
    "--color-surface": "#172640",
    "--color-card": "#1d2d49",
    "--color-ink": "#f0f6ff",
    "--color-body": "#d4e2f3",
    "--color-muted": "#a9bad1",
    "--color-faint": "#92a6c2",
    "--color-ash": "#8499b6",
    "--color-line": "#34466a",
    "--color-line-soft": "rgba(167, 198, 240, 0.10)",
    "--color-line-strong": "rgba(167, 198, 240, 0.27)",
    "--color-accent": "#8dc7ff",
    "--color-accent-focus": "#b5dbff",
    "--color-on-accent": "#0b192c",
    "--color-danger": "#ff919c",
    "--color-amber": "#f7c67a",
    "--color-titlebar": "#0c1628",
    "--color-titlebar-ink": "#ebf4ff",
    "--color-titlebar-muted": "#a8bbd5",
    "--color-titlebar-line": "#314362",
    "--color-titlebar-field": "rgba(190, 218, 255, 0.08)",
    "--color-titlebar-hover": "rgba(190, 218, 255, 0.14)",
    "--color-titlebar-close": "#b63343",
    "--color-titlebar-on-close": "#ffffff",
    "--color-window-shell": "rgba(11, 20, 36, 0.43)",
    "--color-window-panel": "rgba(17, 30, 50, 0.79)",
    "--color-window-titlebar": "rgba(12, 22, 40, 0.91)",
    "--color-window-border": "rgba(167, 198, 240, 0.22)",
    "--color-window-frame": "rgba(117, 167, 222, 0.43)",
  },
  vino: {
    "--color-bg": "#191117",
    "--color-elevated": "#211720",
    "--color-surface": "#2a1d27",
    "--color-card": "#332330",
    "--color-ink": "#fff2f7",
    "--color-body": "#eddae4",
    "--color-muted": "#d0aabb",
    "--color-faint": "#c39bac",
    "--color-ash": "#b88ea2",
    "--color-line": "#563849",
    "--color-line-soft": "rgba(238, 172, 195, 0.09)",
    "--color-line-strong": "rgba(238, 172, 195, 0.26)",
    "--color-accent": "#f5afc5",
    "--color-accent-focus": "#ffd0df",
    "--color-on-accent": "#2a1420",
    "--color-danger": "#ff929b",
    "--color-amber": "#f2c08a",
    "--color-titlebar": "#1d131b",
    "--color-titlebar-ink": "#fff0f7",
    "--color-titlebar-muted": "#d2a9bb",
    "--color-titlebar-line": "#573849",
    "--color-titlebar-field": "rgba(244, 188, 209, 0.08)",
    "--color-titlebar-hover": "rgba(244, 188, 209, 0.15)",
    "--color-titlebar-close": "#bb394a",
    "--color-titlebar-on-close": "#ffffff",
    "--color-window-shell": "rgba(25, 17, 23, 0.43)",
    "--color-window-panel": "rgba(33, 23, 32, 0.79)",
    "--color-window-titlebar": "rgba(29, 19, 27, 0.91)",
    "--color-window-border": "rgba(238, 172, 195, 0.22)",
    "--color-window-frame": "rgba(209, 112, 149, 0.42)",
  },
  bosque: {
    "--color-bg": "#0d1813",
    "--color-elevated": "#132119",
    "--color-surface": "#192b21",
    "--color-card": "#21372a",
    "--color-ink": "#eef8f0",
    "--color-body": "#d2e8d9",
    "--color-muted": "#adc9b5",
    "--color-faint": "#97b9a3",
    "--color-ash": "#8cac98",
    "--color-line": "#365747",
    "--color-line-soft": "rgba(164, 213, 180, 0.09)",
    "--color-line-strong": "rgba(164, 213, 180, 0.24)",
    "--color-accent": "#a9dfb8",
    "--color-accent-focus": "#c8eed1",
    "--color-on-accent": "#102519",
    "--color-danger": "#ff9698",
    "--color-amber": "#ecd18c",
    "--color-titlebar": "#0f1c15",
    "--color-titlebar-ink": "#edf8f0",
    "--color-titlebar-muted": "#aad0b6",
    "--color-titlebar-line": "#355345",
    "--color-titlebar-field": "rgba(182, 226, 193, 0.08)",
    "--color-titlebar-hover": "rgba(182, 226, 193, 0.14)",
    "--color-titlebar-close": "#b63540",
    "--color-titlebar-on-close": "#ffffff",
    "--color-window-shell": "rgba(13, 24, 19, 0.45)",
    "--color-window-panel": "rgba(19, 33, 25, 0.79)",
    "--color-window-titlebar": "rgba(15, 28, 21, 0.91)",
    "--color-window-border": "rgba(164, 213, 180, 0.20)",
    "--color-window-frame": "rgba(110, 181, 136, 0.44)",
  },
  niebla: {
    "--color-bg": "#edf2f7",
    "--color-elevated": "#f6f8fc",
    "--color-surface": "#e3eaf3",
    "--color-card": "#dbe4ef",
    "--color-ink": "#182639",
    "--color-body": "#2c3a50",
    "--color-muted": "#455875",
    "--color-faint": "#4f6080",
    "--color-ash": "#526584",
    "--color-line": "#b4c2d3",
    "--color-line-soft": "rgba(31, 54, 86, 0.10)",
    "--color-line-strong": "rgba(31, 54, 86, 0.28)",
    "--color-accent": "#2858a0",
    "--color-accent-focus": "#1c4585",
    "--color-on-accent": "#ffffff",
    "--color-danger": "#a22a38",
    "--color-amber": "#7b4a03",
    "--color-titlebar": "#e6edf6",
    "--color-titlebar-ink": "#182639",
    "--color-titlebar-muted": "#465b77",
    "--color-titlebar-line": "#b8c7d9",
    "--color-titlebar-field": "rgba(24, 38, 57, 0.07)",
    "--color-titlebar-hover": "rgba(24, 38, 57, 0.12)",
    "--color-titlebar-close": "#b72e3d",
    "--color-titlebar-on-close": "#ffffff",
    "--color-window-shell": "rgba(237, 242, 247, 0.56)",
    "--color-window-panel": "rgba(246, 248, 252, 0.87)",
    "--color-window-titlebar": "rgba(230, 237, 246, 0.92)",
    "--color-window-border": "rgba(31, 54, 86, 0.27)",
    "--color-window-frame": "rgba(51, 99, 165, 0.48)",
  },
  artpop: {
    "--color-bg": "#0d0c13",
    "--color-elevated": "#191522",
    "--color-surface": "#20192c",
    "--color-card": "#251c31",
    "--color-ink": "#f5f0ed",
    "--color-body": "#c4c7d0",
    "--color-muted": "#aea8bd",
    "--color-faint": "#a19ab3",
    "--color-ash": "#968faa",
    "--color-line": "#463c55",
    "--color-line-soft": "rgba(196, 199, 208, 0.14)",
    "--color-line-strong": "rgba(196, 199, 208, 0.32)",
    "--color-accent": "#ff3eae",
    "--color-accent-focus": "#ff83c9",
    "--color-on-accent": "#0d0c13",
    "--color-danger": "#ff99ab",
    "--color-amber": "#d9b4ac",
    "--color-titlebar": "#0d0c13",
    "--color-titlebar-ink": "#f5f0ed",
    "--color-titlebar-muted": "#c4c7d0",
    "--color-titlebar-line": "#463c55",
    "--color-titlebar-field": "rgba(196, 199, 208, 0.10)",
    "--color-titlebar-hover": "rgba(101, 217, 255, 0.14)",
    "--color-titlebar-close": "#a92157",
    "--color-titlebar-on-close": "#ffffff",
    "--color-window-shell": "rgba(13, 12, 19, 0.48)",
    "--color-window-panel": "rgba(25, 21, 34, 0.82)",
    "--color-window-titlebar": "rgba(13, 12, 19, 0.90)",
    "--color-window-border": "rgba(196, 199, 208, 0.24)",
    "--color-window-frame": "rgba(101, 217, 255, 0.40)",
  },
  joanne: {
    "--color-bg": "#f7f1e8",
    "--color-elevated": "#fffaf5",
    "--color-surface": "#f0e7de",
    "--color-card": "#f5eae4",
    "--color-ink": "#282426",
    "--color-body": "#443c3f",
    "--color-muted": "#64585b",
    "--color-faint": "#695c60",
    "--color-ash": "#705f66",
    "--color-line": "#cdbcc0",
    "--color-line-soft": "rgba(89, 65, 78, 0.15)",
    "--color-line-strong": "#9b7d88",
    "--color-accent": "#8b465d",
    "--color-accent-focus": "#75364d",
    "--color-on-accent": "#fffaf5",
    "--color-danger": "#9e343f",
    "--color-amber": "#885313",
    "--color-titlebar": "#e5ebea",
    "--color-titlebar-ink": "#282426",
    "--color-titlebar-muted": "#5a5155",
    "--color-titlebar-line": "#b2bac0",
    "--color-titlebar-field": "rgba(49, 88, 103, 0.09)",
    "--color-titlebar-hover": "rgba(49, 88, 103, 0.15)",
    "--color-titlebar-close": "#a43144",
    "--color-titlebar-on-close": "#ffffff",
    "--color-window-shell": "rgba(247, 241, 232, 0.58)",
    "--color-window-panel": "rgba(255, 250, 245, 0.83)",
    "--color-window-titlebar": "rgba(229, 235, 234, 0.89)",
    "--color-window-border": "rgba(89, 65, 78, 0.23)",
    "--color-window-frame": "rgba(100, 131, 145, 0.50)",
  },
  paradise: {
    "--color-bg": "#211a10",
    "--color-elevated": "#2a2114",
    "--color-surface": "#35291a",
    "--color-card": "#3b2e1e",
    "--color-ink": "#f9edcf",
    "--color-body": "#e9d9b3",
    "--color-muted": "#d3c29e",
    "--color-faint": "#c5b38d",
    "--color-ash": "#c0af8b",
    "--color-line": "#645137",
    "--color-line-soft": "rgba(231, 196, 126, 0.13)",
    "--color-line-strong": "rgba(231, 196, 126, 0.35)",
    "--color-accent": "#e7c47e",
    "--color-accent-focus": "#f5db9d",
    "--color-on-accent": "#211b10",
    "--color-danger": "#ffa7a0",
    "--color-amber": "#edb677",
    "--color-titlebar": "#281f12",
    "--color-titlebar-ink": "#f9edcf",
    "--color-titlebar-muted": "#d3c29e",
    "--color-titlebar-line": "#645137",
    "--color-titlebar-field": "rgba(231, 196, 126, 0.12)",
    "--color-titlebar-hover": "rgba(231, 196, 126, 0.19)",
    "--color-titlebar-close": "#a4433a",
    "--color-titlebar-on-close": "#ffffff",
    "--color-window-shell": "rgba(33, 26, 16, 0.48)",
    "--color-window-panel": "rgba(42, 33, 20, 0.83)",
    "--color-window-titlebar": "rgba(40, 31, 18, 0.91)",
    "--color-window-border": "rgba(231, 196, 126, 0.30)",
    "--color-window-frame": "rgba(111, 164, 156, 0.44)",
  },
};

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && (DESKTOP_THEME_IDS as readonly string[]).includes(value);
}

export function isAccentMode(value: unknown): value is AccentMode {
  return typeof value === "string" && (ACCENT_MODES as string[]).includes(value);
}

export function isWindowEffect(value: unknown): value is WindowEffect {
  return typeof value === "string" && (WINDOW_EFFECTS as string[]).includes(value);
}

export function normalizeWindowEffect(value: unknown): WindowEffect {
  return isWindowEffect(value) ? value : "solid";
}

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
}

export function normalizeThemeId(value: unknown): ThemeId {
  return isThemeId(value) ? value : "stefani";
}

export type ThemeAppearance = "light" | "dark";

/** A fresh copy of the preset's tokens; unknown ids fall back to stefani. */
export function themeVars(id: string, accentHex?: string | null): Record<string, string> {
  const tokens = THEME_TOKENS[normalizeThemeId(id)];
  return isHexColor(accentHex) ? {
    ...tokens,
    "--color-accent": accentHex,
    "--color-on-accent": inkOn(accentHex),
  } : { ...tokens };
}

/**
 * Light/dark classification used for the Android system-bar icon appearance.
 * Derived from the existing canvas token, so no palette value is duplicated.
 */
export function themeAppearance(id: string): ThemeAppearance {
  const bg = THEME_TOKENS[normalizeThemeId(id)]?.["--color-bg"];
  if (!isHexColor(bg)) return "dark";
  return relativeLuminance(bg) > 0.45 ? "light" : "dark";
}

export function nextThemeId(current: string): ThemeId {
  const index = DESKTOP_THEME_IDS.indexOf(normalizeThemeId(current) as (typeof DESKTOP_THEME_IDS)[number]);
  return DESKTOP_THEME_IDS[(index + 1) % DESKTOP_THEME_IDS.length];
}

function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function inkOn(hex: string): string {
  const luminance = relativeLuminance(hex);
  const contrastDark = (luminance + 0.05) / 0.05;
  const contrastLight = 1.05 / (luminance + 0.05);
  return contrastDark >= contrastLight ? "#0b0b0c" : "#fbf8f1";
}

/**
 * Writes the theme tokens on `root`. A valid #rrggbb accent overrides
 * --color-accent and picks a readable --color-on-accent; anything else keeps
 * the theme's own accent.
 */
export function applyTheme(root: HTMLElement, id: string, accentHex?: string | null): void {
  const normalized = normalizeThemeId(id);
  root.dataset.stefaniTheme = normalized;
  root.dataset.stefaniAccent = isHexColor(accentHex) ? "cover" : "theme";
  const tokens = themeVars(normalized, accentHex);
  for (const [name, value] of Object.entries(tokens)) {
    root.style.setProperty(name, value);
  }
}

/**
 * Marks the document root with the window effect so CSS can make the shell
 * translucent. The native window itself applies the effect on startup; this
 * attribute only mirrors the choice for styling and live preview.
 */
export const DEFAULT_WINDOW_TRANSPARENCY = 24;
export const MAX_WINDOW_TRANSPARENCY = 60;

export function normalizeWindowTransparency(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(MAX_WINDOW_TRANSPARENCY, Math.round(value)))
    : DEFAULT_WINDOW_TRANSPARENCY;
}

export function applyWindowEffect(effect: unknown, transparency?: unknown): WindowEffect {
  const value = normalizeWindowEffect(effect);
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.setAttribute("data-window-effect", value);
    root.style.setProperty("--window-transparent-tint", (100 - normalizeWindowTransparency(transparency)) + "%");
  }
  return value;
}

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function readValue(key: string): string | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (raw === null) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return typeof parsed === "string" ? parsed : raw;
    } catch {
      return raw;
    }
  } catch {
    return null;
  }
}

function writeValue(key: string, value: string): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(key, value);
  } catch {
    // Private mode or a locked profile: the choice lives for this session only.
  }
}

export function loadStoredTheme(): ThemeId {
  return normalizeThemeId(readValue(THEME_STORAGE_KEY));
}

export function loadStoredAccentMode(): AccentMode {
  const value = readValue(ACCENT_STORAGE_KEY);
  return isAccentMode(value) ? value : "theme";
}

export function persistThemeId(id: ThemeId): void {
  writeValue(THEME_STORAGE_KEY, id);
}

export function persistAccentMode(mode: AccentMode): void {
  writeValue(ACCENT_STORAGE_KEY, mode);
}

/** RGB (0..255) to HSL with hue in degrees and saturation/lightness 0..1. */
export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return { h: 0, s: 0, l };
  const s = delta / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === rn) h = ((gn - bn) / delta) % 6;
  else if (max === gn) h = (bn - rn) / delta + 2;
  else h = (rn - gn) / delta + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s, l };
}

export function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = ((h % 360) + 360) % 360 / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const m = l - c / 2;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hp < 1) [rp, gp, bp] = [c, x, 0];
  else if (hp < 2) [rp, gp, bp] = [x, c, 0];
  else if (hp < 3) [rp, gp, bp] = [0, c, x];
  else if (hp < 4) [rp, gp, bp] = [0, x, c];
  else if (hp < 5) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)));
  return `#${[r, g, b].map((value) => clamp(value).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Picks a usable accent from RGBA pixel data: averages the opaque pixels that
 * are neither near-black nor near-white, then lifts saturation and lightness
 * so the colour stays legible as a focus ring and primary accent.
 */
export function accentFromPixels(data: ArrayLike<number>): string | null {
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha < 128) continue;
    const pr = data[i];
    const pg = data[i + 1];
    const pb = data[i + 2];
    const luminance = (0.2126 * pr + 0.7152 * pg + 0.0722 * pb) / 255;
    if (luminance < 0.1 || luminance > 0.9) continue;
    r += pr;
    g += pg;
    b += pb;
    count += 1;
  }
  if (count === 0) return null;
  const hsl = rgbToHsl(r / count, g / count, b / count);
  let s = hsl.s;
  let l = hsl.l;
  if (s < 0.12) {
    // Neutral artwork: keep the accent neutral, just light enough to read.
    s = 0;
    l = Math.min(0.82, Math.max(0.72, l + 0.15));
  } else {
    s = Math.min(1, Math.max(0.55, s * 1.15));
    l = Math.min(0.66, Math.max(0.56, l));
  }
  const rgb = hslToRgb(hsl.h, s, l);
  return toHex(rgb.r, rgb.g, rgb.b);
}

/**
 * Loads the artwork into a small canvas and returns its dominant accent as
 * #rrggbb. Resolves null on an empty URL, a load error, a tainted canvas or a
 * picture with no usable pixels.
 */
export function dominantAccent(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    if (!url || typeof Image === "undefined" || typeof document === "undefined") {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = 16;
          canvas.height = 16;
          const context = canvas.getContext("2d", { willReadFrequently: true });
          if (!context) {
            finish(null);
            return;
          }
          context.drawImage(img, 0, 0, 16, 16);
          const pixels = context.getImageData(0, 0, 16, 16).data;
          finish(accentFromPixels(pixels));
        } catch {
          finish(null);
        }
      };
      img.onerror = () => finish(null);
      img.src = url;
    } catch {
      finish(null);
    }
  });
}
