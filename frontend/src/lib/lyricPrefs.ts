import { useSyncExternalStore } from "react";

/**
 * Lyric view preferences: text size, weight, translation options, karaoke glow
 * and karaoke motion.
 *
 * They live in localStorage (one key, one JSON object) instead of the Go
 * settings document because they are per-machine view preferences, like the
 * IPA and translation flags. The module keeps one snapshot shared by every
 * consumer through useSyncExternalStore.
 */

export const LYRIC_SCALE_MIN = 90;
export const LYRIC_SCALE_MAX = 130;
export const LYRIC_SCALE_STEP = 5;
export const LYRIC_WEIGHT_MIN = 400;
export const LYRIC_WEIGHT_MAX = 700;
export const LYRIC_WEIGHT_STEP = 100;
export const TRANSLATION_SCALE_MIN = 80;
export const TRANSLATION_SCALE_MAX = 140;
export const TRANSLATION_SCALE_STEP = 5;
export const LYRIC_PREFS_STORAGE_KEY = "stefani.lyrics";

export const TRANSLATION_TARGETS = ["es", "en", "fr", "pt", "it", "de", "zh", "ja"] as const;
export type TranslationTarget = (typeof TRANSLATION_TARGETS)[number];
export const DEFAULT_TRANSLATION_TARGET: TranslationTarget = "es";

export const TRANSLATION_PROVIDERS = ["unison", "google", "chrome"] as const;
export type TranslationProvider = (typeof TRANSLATION_PROVIDERS)[number];
export const DEFAULT_TRANSLATION_PROVIDERS: TranslationProvider[] = [...TRANSLATION_PROVIDERS];

export interface LyricPrefs {
  scale: number;
  glow: boolean;
  animate: boolean;
  /** Show the pronunciation reading under each line. */
  pronunciation: boolean;
  /** Show the translation of each line. */
  translation: boolean;
  /** Language the machine translation is requested in. */
  target: TranslationTarget;
  /** Font weight of the lyric text. */
  weight: number;
  /** Translation size percentage, applied on top of `scale`. */
  translationScale: number;
  /** Provider order used by machine translation. */
  providers: TranslationProvider[];
}

/** Snaps a percentage to the 5-point ladder and keeps it between 90 and 130. */
export function clampLyricScale(value: number): number {
  if (!Number.isFinite(value)) return 100;
  const rounded = Math.round(value / LYRIC_SCALE_STEP) * LYRIC_SCALE_STEP;
  return Math.max(LYRIC_SCALE_MIN, Math.min(LYRIC_SCALE_MAX, rounded));
}

/** Snaps the weight to the 100-point ladder and keeps it between 400 and 700. */
export function clampLyricWeight(value: number): number {
  if (!Number.isFinite(value)) return 500;
  const rounded = Math.round(value / LYRIC_WEIGHT_STEP) * LYRIC_WEIGHT_STEP;
  return Math.max(LYRIC_WEIGHT_MIN, Math.min(LYRIC_WEIGHT_MAX, rounded));
}

/** Snaps the translation percentage to the 5-point ladder and clamps to 80..140. */
export function clampTranslationScale(value: number): number {
  if (!Number.isFinite(value)) return 100;
  const rounded = Math.round(value / TRANSLATION_SCALE_STEP) * TRANSLATION_SCALE_STEP;
  return Math.max(TRANSLATION_SCALE_MIN, Math.min(TRANSLATION_SCALE_MAX, rounded));
}

export function normalizeTranslationTarget(value: unknown): TranslationTarget {
  return typeof value === "string" && (TRANSLATION_TARGETS as readonly string[]).includes(value)
    ? (value as TranslationTarget)
    : DEFAULT_TRANSLATION_TARGET;
}

/**
 * Keeps the stored provider order, dropping unknowns and duplicates and
 * appending any missing provider in the default order.
 */
export function normalizeTranslationProviders(value: unknown): TranslationProvider[] {
  const known = TRANSLATION_PROVIDERS as readonly string[];
  const out: TranslationProvider[] = [];
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item !== "string" || !known.includes(item)) continue;
      const provider = item as TranslationProvider;
      if (out.includes(provider)) continue;
      out.push(provider);
    }
  }
  for (const provider of TRANSLATION_PROVIDERS) {
    if (!out.includes(provider)) out.push(provider);
  }
  return out;
}

function sameProviders(a: TranslationProvider[], b: TranslationProvider[]): boolean {
  return a.length === b.length && a.every((provider, index) => provider === b[index]);
}

/** True when the OS asks for reduced motion; false without matchMedia. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Defaults: 100% text at weight 500, Spanish translation, full-size glosses. */
export function defaultLyricPrefs(reduced = prefersReducedMotion()): LyricPrefs {
  return {
    scale: 100,
    glow: !reduced,
    animate: !reduced,
    pronunciation: true,
    translation: true,
    target: DEFAULT_TRANSLATION_TARGET,
    weight: 500,
    translationScale: 100,
    providers: [...DEFAULT_TRANSLATION_PROVIDERS],
  };
}

/** Parses the stored JSON; anything missing or malformed falls back field by field. */
export function parseLyricPrefs(raw: string | null, reduced: boolean): LyricPrefs {
  const fallback = defaultLyricPrefs(reduced);
  if (!raw) return fallback;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (!parsed || typeof parsed !== "object") return fallback;
  const record = parsed as Record<string, unknown>;
  return {
    scale: typeof record.scale === "number" ? clampLyricScale(record.scale) : fallback.scale,
    glow: typeof record.glow === "boolean" ? record.glow : fallback.glow,
    animate: typeof record.animate === "boolean" ? record.animate : fallback.animate,
    pronunciation:
      typeof record.pronunciation === "boolean" ? record.pronunciation : fallback.pronunciation,
    translation: typeof record.translation === "boolean" ? record.translation : fallback.translation,
    target: record.target === undefined ? fallback.target : normalizeTranslationTarget(record.target),
    weight: typeof record.weight === "number" ? clampLyricWeight(record.weight) : fallback.weight,
    translationScale:
      typeof record.translationScale === "number"
        ? clampTranslationScale(record.translationScale)
        : fallback.translationScale,
    providers:
      record.providers === undefined
        ? fallback.providers
        : normalizeTranslationProviders(record.providers),
  };
}

function safeStorage(): Pick<Storage, "getItem" | "setItem"> | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readLyricPrefs(
  storage: Pick<Storage, "getItem"> | null = safeStorage(),
): LyricPrefs {
  const reduced = prefersReducedMotion();
  if (!storage) return defaultLyricPrefs(reduced);
  let raw: string | null = null;
  try {
    raw = storage.getItem(LYRIC_PREFS_STORAGE_KEY);
  } catch {
    raw = null;
  }
  return parseLyricPrefs(raw, reduced);
}

export function writeLyricPrefs(
  prefs: LyricPrefs,
  storage: Pick<Storage, "setItem"> | null = safeStorage(),
): void {
  if (!storage) return;
  const payload: LyricPrefs = {
    scale: clampLyricScale(prefs.scale),
    glow: prefs.glow,
    animate: prefs.animate,
    pronunciation: prefs.pronunciation,
    translation: prefs.translation,
    target: normalizeTranslationTarget(prefs.target),
    weight: clampLyricWeight(prefs.weight),
    translationScale: clampTranslationScale(prefs.translationScale),
    providers: normalizeTranslationProviders(prefs.providers),
  };
  try {
    storage.setItem(LYRIC_PREFS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Private mode or a locked profile: the preference lives for this session.
  }
}

let snapshot: LyricPrefs | null = null;
const listeners = new Set<() => void>();

function current(): LyricPrefs {
  if (!snapshot) snapshot = readLyricPrefs();
  return snapshot;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Patches the shared preferences, persists them and notifies subscribers. */
export function updateLyricPrefs(patch: Partial<LyricPrefs>): void {
  const prev = current();
  const next: LyricPrefs = {
    scale: clampLyricScale(patch.scale ?? prev.scale),
    glow: typeof patch.glow === "boolean" ? patch.glow : prev.glow,
    animate: typeof patch.animate === "boolean" ? patch.animate : prev.animate,
    pronunciation:
      typeof patch.pronunciation === "boolean" ? patch.pronunciation : prev.pronunciation,
    translation: typeof patch.translation === "boolean" ? patch.translation : prev.translation,
    target: patch.target === undefined ? prev.target : normalizeTranslationTarget(patch.target),
    weight: clampLyricWeight(patch.weight ?? prev.weight),
    translationScale: clampTranslationScale(patch.translationScale ?? prev.translationScale),
    providers:
      patch.providers === undefined
        ? prev.providers
        : normalizeTranslationProviders(patch.providers),
  };
  if (
    next.scale === prev.scale &&
    next.glow === prev.glow &&
    next.animate === prev.animate &&
    next.pronunciation === prev.pronunciation &&
    next.translation === prev.translation &&
    next.target === prev.target &&
    next.weight === prev.weight &&
    next.translationScale === prev.translationScale &&
    sameProviders(next.providers, prev.providers)
  ) {
    return;
  }
  snapshot = next;
  writeLyricPrefs(next);
  for (const listener of listeners) listener();
}

/** Subscribes a component to the lyric preferences. */
export function useLyricPrefs(): LyricPrefs {
  return useSyncExternalStore(subscribe, current, current);
}

/** Drops the module snapshot and subscribers; tests call it with fresh storage. */
export function resetLyricPrefsForTests(): void {
  snapshot = null;
  listeners.clear();
}
