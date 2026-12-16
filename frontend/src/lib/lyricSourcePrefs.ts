import { useCallback, useState } from "react";
import { LYRIC_SOURCES, lyricSourceById } from "./lyricSources";

/** Enabled/ordered lyric sources, kept per device in localStorage. */
export interface LyricSourcePrefs {
  order: string[];
  disabled: string[];
}

export const LYRIC_SOURCE_PREFS_KEY = "stefani.lyricSources";
export const LYRIC_SOURCE_PREFS_EVENT = "stefani:lyricSources";

const DEFAULT_ORDER = LYRIC_SOURCES.map((source) => source.id);
// NetEase starts off like the reference catalogue; the listener can enable it.
const DEFAULT_DISABLED = LYRIC_SOURCES.filter(
  (source) => source.integrated && source.name === "NetEase Cloud Music",
).map((source) => source.id);

export function normalizeLyricSourcePrefs(raw: unknown): LyricSourcePrefs {
  if (!raw || typeof raw !== "object") {
    return { order: [...DEFAULT_ORDER], disabled: [...DEFAULT_DISABLED] };
  }
  const value = raw as Partial<LyricSourcePrefs>;
  const order: string[] = [];
  const seen = new Set<string>();
  if (Array.isArray(value.order)) {
    for (const id of value.order) {
      if (typeof id === "string" && lyricSourceById(id) && !seen.has(id)) {
        seen.add(id);
        order.push(id);
      }
    }
  }
  for (const id of DEFAULT_ORDER) {
    if (!seen.has(id)) order.push(id);
  }
  const disabled: string[] = [];
  if (Array.isArray(value.disabled)) {
    for (const id of value.disabled) {
      if (typeof id === "string" && lyricSourceById(id) && !disabled.includes(id)) {
        disabled.push(id);
      }
    }
  } else {
    disabled.push(...DEFAULT_DISABLED);
  }
  return { order, disabled };
}

export function loadLyricSourcePrefs(): LyricSourcePrefs {
  if (typeof window === "undefined" || !window.localStorage) {
    return normalizeLyricSourcePrefs(null);
  }
  try {
    const stored = window.localStorage.getItem(LYRIC_SOURCE_PREFS_KEY);
    if (!stored) return normalizeLyricSourcePrefs(null);
    return normalizeLyricSourcePrefs(JSON.parse(stored));
  } catch {
    return normalizeLyricSourcePrefs(null);
  }
}

function persist(prefs: LyricSourcePrefs): void {
  try {
    window.localStorage.setItem(LYRIC_SOURCE_PREFS_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent(LYRIC_SOURCE_PREFS_EVENT));
  } catch {
    // Storage disabled: preferences still hold for this view.
  }
}

/** Ordered source IDs the backend should try for a lyrics lookup. */
export function enabledLyricSources(prefs: LyricSourcePrefs = loadLyricSourcePrefs()): string[] {
  const disabled = new Set(prefs.disabled);
  const enabled = prefs.order.filter((id) => {
    const source = lyricSourceById(id);
    return Boolean(source?.integrated) && !disabled.has(id);
  });
  return enabled;
}

export function useLyricSourcePrefs() {
  const [prefs, setPrefs] = useState<LyricSourcePrefs>(() => loadLyricSourcePrefs());

  const commit = useCallback((next: LyricSourcePrefs) => {
    const normalized = normalizeLyricSourcePrefs(next);
    persist(normalized);
    setPrefs(normalized);
  }, []);

  const isEnabled = useCallback(
    (id: string) => {
      const source = lyricSourceById(id);
      return Boolean(source?.integrated) && !prefs.disabled.includes(id);
    },
    [prefs.disabled],
  );

  const toggle = useCallback(
    (id: string) => {
      const source = lyricSourceById(id);
      if (!source?.integrated) return;
      const disabled = prefs.disabled.includes(id)
        ? prefs.disabled.filter((item) => item !== id)
        : [...prefs.disabled, id];
      commit({ ...prefs, disabled });
    },
    [commit, prefs],
  );

  const move = useCallback(
    (id: string, direction: -1 | 1) => {
      const source = lyricSourceById(id);
      if (!source?.integrated) return;
      const sameFormat = prefs.order.filter((item) => lyricSourceById(item)?.format === source.format);
      const index = sameFormat.indexOf(id);
      const swapWith = sameFormat[index + direction];
      if (index < 0 || !swapWith) return;
      const order = [...prefs.order];
      const from = order.indexOf(id);
      const to = order.indexOf(swapWith);
      [order[from], order[to]] = [order[to], order[from]];
      commit({ ...prefs, order });
    },
    [commit, prefs],
  );

  const reset = useCallback(() => commit(normalizeLyricSourcePrefs(null)), [commit]);

  return { prefs, isEnabled, toggle, move, reset };
}
