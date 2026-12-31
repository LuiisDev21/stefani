import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent, type TouchEvent as ReactTouchEvent } from "react";

export type SwipeDirection = "up" | "down" | "left" | "right";

export interface SwipeOptions {
  onSwipe: (direction: SwipeDirection) => void;
  threshold?: number;
  axis?: "vertical" | "horizontal";
  disabled?: boolean;
  /** Rejects a gesture at its start, before the browser takes over scrolling. */
  allowStart?: (target: EventTarget | null) => boolean;
}

export function resolveSwipe(
  dx: number,
  dy: number,
  threshold: number,
  axis: "vertical" | "horizontal" = "vertical",
): SwipeDirection | null {
  if (axis === "vertical") {
    if (Math.abs(dy) < threshold || Math.abs(dy) <= Math.abs(dx)) return null;
    return dy < 0 ? "up" : "down";
  }
  if (Math.abs(dx) < threshold || Math.abs(dx) <= Math.abs(dy)) return null;
  return dx < 0 ? "left" : "right";
}

/**
 * Small, cancelable swipe recognizer. It never calls preventDefault, so the
 * surrounding scroll and the system Back gesture keep working; the caller
 * decides whether to act on the returned offset.
 */
export function useSwipeGesture({ onSwipe, threshold = 48, axis = "vertical", disabled = false, allowStart }: SwipeOptions) {
  const start = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  const canStart = useCallback(
    (target: EventTarget | null) => !disabled && (!allowStart || allowStart(target)),
    [allowStart, disabled],
  );

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (!canStart(event.target) || event.button > 0) return;
    start.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    setDragging(true);
  }, [canStart]);

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (!start.current || start.current.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.current.x;
    const dy = event.clientY - start.current.y;
    setOffset(axis === "vertical" ? dy : dx);
  }, [axis]);

  const finish = useCallback((event: ReactPointerEvent<HTMLElement>, cancelled = false) => {
    if (!start.current || start.current.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.current.x;
    const dy = event.clientY - start.current.y;
    start.current = null;
    setDragging(false);
    setOffset(0);
    if (cancelled) return;
    const direction = resolveSwipe(dx, dy, threshold, axis);
    if (direction) onSwipe(direction);
  }, [axis, onSwipe, threshold]);

  // Android WebView cancels pointer events as soon as the scroll container
  // claims the gesture. Touch events keep firing through that scroll, so they
  // act as a fallback; touchstart wins over the pointer start to avoid firing
  // the same swipe twice on browsers that emit both families.
  const onTouchStart = useCallback((event: ReactTouchEvent<HTMLElement>) => {
    if (!canStart(event.target)) return;
    const touch = event.touches[0];
    if (!touch) return;
    start.current = null;
    touchStart.current = { x: touch.clientX, y: touch.clientY };
    setDragging(true);
  }, [canStart]);

  const onTouchMove = useCallback((event: ReactTouchEvent<HTMLElement>) => {
    if (!touchStart.current) return;
    const touch = event.touches[0];
    if (!touch) return;
    const dx = touch.clientX - touchStart.current.x;
    const dy = touch.clientY - touchStart.current.y;
    setOffset(axis === "vertical" ? dy : dx);
  }, [axis]);

  const finishTouch = useCallback((event: ReactTouchEvent<HTMLElement>, cancelled = false) => {
    if (!touchStart.current) return;
    const touch = event.changedTouches[0] ?? event.touches[0];
    const startPoint = touchStart.current;
    touchStart.current = null;
    setDragging(false);
    setOffset(0);
    if (cancelled || !touch) return;
    const direction = resolveSwipe(touch.clientX - startPoint.x, touch.clientY - startPoint.y, threshold, axis);
    if (direction) onSwipe(direction);
  }, [axis, onSwipe, threshold]);

  return {
    offset,
    dragging,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: (event: ReactPointerEvent<HTMLElement>) => finish(event),
      onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => finish(event, true),
      onTouchStart,
      onTouchMove,
      onTouchEnd: (event: ReactTouchEvent<HTMLElement>) => finishTouch(event),
      onTouchCancel: (event: ReactTouchEvent<HTMLElement>) => finishTouch(event, true),
    },
  };
}
