export type HapticType = "selection" | "impact-light" | "impact-medium" | "success" | "warning" | "error";

const THROTTLE_MS = 40;
let lastAt = 0;

interface AndroidBridgeWindow {
  wails?: {
    stefaniHaptic?: (type: HapticType) => void;
  };
}

/**
 * Requests a short Android haptic through the native bridge. Outside Android
 * (or when the bridge is absent) it is a silent no-op, and repeated calls in
 * the same frame are throttled so a seek drag does not buzz continuously.
 */
export function haptic(type: HapticType, now = Date.now()): boolean {
  if (now - lastAt < THROTTLE_MS) return false;
  lastAt = now;
  if (typeof window === "undefined") return false;
  const bridge = (window as unknown as AndroidBridgeWindow).wails;
  if (!bridge?.stefaniHaptic) return false;
  try {
    bridge.stefaniHaptic(type);
    return true;
  } catch {
    return false;
  }
}

/** Test-only helper to reset the throttle window. */
export function resetHapticThrottle(): void {
  lastAt = 0;
}
