/**
 * Theme tokens and cover-derived accent.
 *
 * Every colour the UI reads is a CSS custom property declared in
 * styles/index.css. A theme is a complete token set with those same names, so
 * switching themes is one pass of setProperty on the document root and no
 * component needs to know which theme is active.
 */

import type { WindowEffect } from "./types";

export type ThemeId = "stefani" | "papel";
export type AccentMode = "theme" | "cover";

export const THEME_STORAGE_KEY = "stefani.theme";
export const ACCENT_STORAGE_KEY = "stefani.accent";

export const THEME_IDS: ThemeId[] = ["stefani", "papel"];
export const ACCENT_MODES: AccentMode[] = ["theme", "cover"];
export const WINDOW_EFFECTS: WindowEffect[] = ["solid", "mica", "acrylic", "transparent"];

export const THEME_LABELS: Record<ThemeId, string> = {
  stefani: "STEFANI",
  papel: "Papel",
};

export const ACCENT_LABELS: Record<AccentMode, string> = {
  theme: "Del tema",
  cover: "De la portada",
};

export const WINDOW_EFFECT_LABELS: Record<WindowEffect, string> = {
  solid: "Sólida",
  mica: "Mica",
  acrylic: "Acrílico",
  transparent: "Transparente",
};

export const WINDOW_EFFECT_DESCRIPTIONS: Record<WindowEffect, string> = {
  solid: "Superficie opaca con los colores del tema. Es el modo con más contraste y el más ligero.",
  mica: "Deja ver el tema del escritorio con un tinte sutil. Sin desenfoque ni sombras CSS.",
  acrylic: "Paneles translúcidos con desenfoque y saturación de lo que queda detrás de la ventana.",
  transparent: "Ventana transparente con paneles semitransparentes del tema y un borde fino.",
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
    "--color-titlebar": "#2a1216",
    "--color-titlebar-ink": "#f5ecec",
    "--color-titlebar-muted": "#c2a3a8",
    "--color-titlebar-line": "#4b222a",
    "--color-titlebar-field": "rgba(255, 255, 255, 0.08)",
    "--color-titlebar-hover": "rgba(255, 255, 255, 0.1)",
    "--color-titlebar-close": "#c42b1c",
    "--color-titlebar-on-close": "#ffffff",
    "--color-window-shell": "rgba(7, 8, 10, 0.35)",
    "--color-window-panel": "rgba(13, 13, 13, 0.66)",
    "--color-window-titlebar": "rgba(42, 18, 22, 0.78)",
    "--color-window-border": "rgba(255, 255, 255, 0.14)",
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
    "--color-titlebar": "#3b1c22",
    "--color-titlebar-ink": "#fbf1f0",
    "--color-titlebar-muted": "#d6b9bd",
    "--color-titlebar-line": "#5c2b34",
    "--color-titlebar-field": "rgba(255, 255, 255, 0.1)",
    "--color-titlebar-hover": "rgba(255, 255, 255, 0.12)",
    "--color-titlebar-close": "#c42b1c",
    "--color-titlebar-on-close": "#ffffff",
    "--color-window-shell": "rgba(245, 241, 232, 0.55)",
    "--color-window-panel": "rgba(251, 248, 241, 0.78)",
    "--color-window-titlebar": "rgba(59, 28, 34, 0.82)",
    "--color-window-border": "rgba(29, 27, 23, 0.18)",
  },
};

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && (THEME_IDS as string[]).includes(value);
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

/** A fresh copy of the preset's tokens; unknown ids fall back to stefani. */
export function themeVars(id: string): Record<string, string> {
  return { ...THEME_TOKENS[normalizeThemeId(id)] };
}

export function nextThemeId(current: string): ThemeId {
  const index = THEME_IDS.indexOf(normalizeThemeId(current));
  return THEME_IDS[(index + 1) % THEME_IDS.length];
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
  const tokens = themeVars(id);
  for (const [name, value] of Object.entries(tokens)) {
    root.style.setProperty(name, value);
  }
  if (isHexColor(accentHex)) {
    root.style.setProperty("--color-accent", accentHex);
    root.style.setProperty("--color-on-accent", inkOn(accentHex));
  }
}

/**
 * Marks the document root with the window effect so CSS can make the shell
 * translucent. The native window itself applies the effect on startup; this
 * attribute only mirrors the choice for styling and live preview.
 */
export function applyWindowEffect(effect: unknown): WindowEffect {
  const value = normalizeWindowEffect(effect);
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-window-effect", value);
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
