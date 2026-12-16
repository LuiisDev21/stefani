import { useSyncExternalStore } from "react";

/**
 * Queue preferences. Kept in localStorage under its own key, like the lyric
 * view preferences, because it is a per-machine listening preference.
 */

export const QUEUE_PREFS_STORAGE_KEY = "stefani.queue";

export interface QueuePrefs {
  /** Keep playing similar songs when the queue reaches its end. */
  autoplay: boolean;
}

export function defaultQueuePrefs(): QueuePrefs {
  return { autoplay: true };
}

export function parseQueuePrefs(raw: string | null): QueuePrefs {
  const fallback = defaultQueuePrefs();
  if (!raw) return fallback;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (!parsed || typeof parsed !== "object") return fallback;
  const record = parsed as Record<string, unknown>;
  return { autoplay: typeof record.autoplay === "boolean" ? record.autoplay : fallback.autoplay };
}

function safeStorage(): Pick<Storage, "getItem" | "setItem"> | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readQueuePrefs(
  storage: Pick<Storage, "getItem"> | null = safeStorage(),
): QueuePrefs {
  if (!storage) return defaultQueuePrefs();
  let raw: string | null = null;
  try {
    raw = storage.getItem(QUEUE_PREFS_STORAGE_KEY);
  } catch {
    raw = null;
  }
  return parseQueuePrefs(raw);
}

export function writeQueuePrefs(
  prefs: QueuePrefs,
  storage: Pick<Storage, "setItem"> | null = safeStorage(),
): void {
  if (!storage) return;
  const payload: QueuePrefs = { autoplay: Boolean(prefs.autoplay) };
  try {
    storage.setItem(QUEUE_PREFS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Private mode or a locked profile: the preference lives for this session.
  }
}

let snapshot: QueuePrefs | null = null;
const listeners = new Set<() => void>();

function current(): QueuePrefs {
  if (!snapshot) snapshot = readQueuePrefs();
  return snapshot;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Patches the shared preferences, persists them and notifies subscribers. */
export function updateQueuePrefs(patch: Partial<QueuePrefs>): void {
  const prev = current();
  const next: QueuePrefs = {
    autoplay: typeof patch.autoplay === "boolean" ? patch.autoplay : prev.autoplay,
  };
  if (next.autoplay === prev.autoplay) return;
  snapshot = next;
  writeQueuePrefs(next);
  for (const listener of listeners) listener();
}

/** Subscribes a component to the queue preferences. */
export function useQueuePrefs(): QueuePrefs {
  return useSyncExternalStore(subscribe, current, current);
}

/** Drops the module snapshot and subscribers; tests call it with fresh storage. */
export function resetQueuePrefsForTests(): void {
  snapshot = null;
  listeners.clear();
}
