/**
 * Resizable side panels: one number in pixels per panel, clamped and kept in
 * localStorage so the layout survives a restart.
 */

/** Rounds a width and keeps it between the panel's limits. */
export function clampPanelWidth(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

type Reader = Pick<Storage, "getItem">;
type Writer = Pick<Storage, "setItem">;

function defaultStorage(): (Reader & Writer) | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readPanelWidth(
  storageKey: string,
  fallback: number,
  min: number,
  max: number,
  storage: Reader | null = defaultStorage(),
): number {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(storageKey);
    if (raw === null || raw === "") return fallback;
    return clampPanelWidth(Number(raw), min, max, fallback);
  } catch {
    return fallback;
  }
}

export function writePanelWidth(
  storageKey: string,
  value: number,
  storage: Writer | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(storageKey, String(Math.round(value)));
  } catch {
    // Private mode or a locked profile: the width lives for this session.
  }
}
