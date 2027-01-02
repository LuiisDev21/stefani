import { useSyncExternalStore } from "react";
import { Events } from "@wailsio/runtime";

export type ActivitySource =
  | "initial"
  | "visibility"
  | "desktop-window"
  | "android-lifecycle"
  | "reduced-motion"
  | "memory-pressure";

export interface ActivityState {
  foreground: boolean;
  screenOn: boolean;
  reducedMotion: boolean;
  memoryPressure: boolean;
  source: ActivitySource;
  updatedAt: number;
}

export interface ActivityAttention {
  canAnimate: boolean;
  canPublishClock: boolean;
  shouldRefreshUi: boolean;
}

export function attentionOf(state: ActivityState): ActivityAttention {
  const awake = state.foreground && state.screenOn;
  return {
    canAnimate: awake && !state.reducedMotion,
    canPublishClock: awake,
    shouldRefreshUi: awake,
  };
}

type Listener = () => void;

function nowMs(): number {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
}

function preferredReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return Boolean(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch {
    return false;
  }
}

function initialForeground(): boolean {
  if (typeof document === "undefined") return true;
  return !document.hidden;
}

export class ActivityModel {
  private state: ActivityState = {
    foreground: initialForeground(),
    screenOn: true,
    reducedMotion: preferredReducedMotion(),
    memoryPressure: false,
    source: "initial",
    updatedAt: nowMs(),
  };
  private listeners = new Set<Listener>();
  private clock = nowMs();

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): ActivityState => this.state;

  private stamp(): number {
    const t = nowMs();
    this.clock = t > this.clock ? t : this.clock + 1;
    return this.clock;
  }

  update(patch: Partial<Omit<ActivityState, "source" | "updatedAt">>, source: ActivitySource): void {
    const next: ActivityState = {
      ...this.state,
      ...patch,
      source,
      updatedAt: this.stamp(),
    };
    if (
      next.foreground === this.state.foreground &&
      next.screenOn === this.state.screenOn &&
      next.reducedMotion === this.state.reducedMotion &&
      next.memoryPressure === this.state.memoryPressure
    ) {
      // Keep the latest source/time without waking consumers when nothing changed.
      this.state = next;
      return;
    }
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }

  setForeground(foreground: boolean, source: ActivitySource = "visibility"): void {
    this.update({ foreground }, source);
  }

  setScreenOn(screenOn: boolean, source: ActivitySource = "android-lifecycle"): void {
    this.update({ screenOn }, source);
  }

  setReducedMotion(reducedMotion: boolean): void {
    this.update({ reducedMotion }, "reduced-motion");
  }

  setMemoryPressure(memoryPressure: boolean): void {
    this.update({ memoryPressure }, "memory-pressure");
  }

  resetForTests(): void {
    this.state = {
      foreground: initialForeground(),
      screenOn: true,
      reducedMotion: preferredReducedMotion(),
      memoryPressure: false,
      source: "initial",
      updatedAt: this.stamp(),
    };
    this.listeners.forEach((listener) => listener());
  }
}

export const activity = new ActivityModel();

function parsePayload(event: unknown): Record<string, unknown> | null {
  const data = (event as { data?: unknown } | null)?.data;
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data) as unknown;
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  if (data && typeof data === "object") return data as Record<string, unknown>;
  if (event && typeof event === "object") return event as Record<string, unknown>;
  return null;
}

export function applyWindowVisibilityPayload(model: ActivityModel, event: unknown): void {
  const payload = parsePayload(event);
  if (!payload) return;
  const visible = payload.visible;
  const minimised = payload.minimised;
  if (typeof visible !== "boolean" && typeof minimised !== "boolean") return;
  const foreground = (visible !== false) && (minimised !== true);
  model.update({ foreground }, "desktop-window");
}

export function applyAndroidForegroundEvent(model: ActivityModel, event: unknown): void {
  const payload = parsePayload(event);
  if (!payload || typeof payload.foreground !== "boolean") return;
  const foreground = payload.foreground;
  const patch: Partial<Omit<ActivityState, "source" | "updatedAt">> = { foreground };
  if (foreground) patch.memoryPressure = false;
  model.update(patch, "android-lifecycle");
}

let signalsInitialized = false;

/** Attaches browser, Wails desktop and Android lifecycle listeners once. */
export function initActivitySignals(model: ActivityModel = activity): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => undefined;
  }
  if (signalsInitialized && model === activity) return () => undefined;
  if (model === activity) signalsInitialized = true;

  const onVisibility = () => {
    const hidden = document.hidden;
    model.update({ foreground: !hidden }, "visibility");
  };
  const onPageHide = () => model.update({ foreground: false }, "visibility");
  const onPageShow = () => model.update({ foreground: true }, "visibility");
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", onPageHide);
  window.addEventListener("pageshow", onPageShow);

  let motion: MediaQueryList | null = null;
  const onMotion = () => model.setReducedMotion(preferredReducedMotion());
  try {
    motion = window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;
    motion?.addEventListener?.("change", onMotion);
  } catch {
    motion = null;
  }

  let offWindowVisibility: (() => void) | undefined;
  let offAndroidForeground: (() => void) | undefined;
  let offScreenLocked: (() => void) | undefined;
  let offScreenUnlocked: (() => void) | undefined;
  let offMemoryPressure: (() => void) | undefined;
  try {
    offWindowVisibility = Events.On("window:visibility", (event: unknown) => applyWindowVisibilityPayload(model, event));
    offAndroidForeground = Events.On("android:ForegroundChanged", (event: unknown) => applyAndroidForegroundEvent(model, event));
    offScreenLocked = Events.On("android:ScreenLocked", () => model.setScreenOn(false));
    offScreenUnlocked = Events.On("android:ScreenUnlocked", () => model.setScreenOn(true));
    offMemoryPressure = Events.On("android:MemoryPressure", () => model.setMemoryPressure(true));
  } catch {
    // Wails runtime is absent in browser unit tests; DOM signals still work.
  }

  if (model === activity) {
    (window as unknown as { __stefaniActivity?: ActivityModel }).__stefaniActivity = activity;
  }

  return () => {
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", onPageHide);
    window.removeEventListener("pageshow", onPageShow);
    motion?.removeEventListener?.("change", onMotion);
    offWindowVisibility?.();
    offAndroidForeground?.();
    offScreenLocked?.();
    offScreenUnlocked?.();
    offMemoryPressure?.();
    if (model === activity) signalsInitialized = false;
  };
}

export function useActivity(): ActivityState {
  return useSyncExternalStore(activity.subscribe, activity.getSnapshot, activity.getSnapshot);
}

export function useActivityAttention(): ActivityAttention {
  return attentionOf(useActivity());
}

if (typeof window !== "undefined") {
  initActivitySignals();
}
