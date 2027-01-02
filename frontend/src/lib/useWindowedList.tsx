import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export interface UseWindowedListOptions {
  count: number;
  rowHeight: number;
  threshold?: number;
  overscan?: number;
}

export interface WindowedListState {
  containerRef: RefObject<HTMLElement | null>;
  windowed: boolean;
  start: number;
  end: number;
  topSpacer: number;
  bottomSpacer: number;
  pin: (index: number | null) => void;
  scrollToIndex: (index: number, behavior?: ScrollBehavior) => void;
}

function findScrollParent(node: HTMLElement | null): HTMLElement | null {
  let current = node?.parentElement ?? null;
  while (current) {
    if (typeof window !== "undefined") {
      const style = window.getComputedStyle(current);
      if (/(auto|scroll|overlay)/.test(style.overflowY) || /(auto|scroll|overlay)/.test(style.overflow)) {
        return current;
      }
    }
    current = current.parentElement;
  }
  return null;
}

export function windowRange(
  count: number,
  scrollTop: number,
  viewportHeight: number,
  rowHeight: number,
  listTop: number,
  overscan: number,
): { start: number; end: number } {
  if (count <= 0) return { start: 0, end: 0 };
  const relativeTop = Math.max(0, scrollTop - listTop);
  const row = Math.max(1, rowHeight);
  const firstVisible = Math.floor(relativeTop / row);
  const visibleCount = Math.max(1, Math.ceil(viewportHeight / row) + 1);
  const start = Math.max(0, firstVisible - overscan);
  const end = Math.min(count, firstVisible + visibleCount + overscan);
  return { start: Math.min(start, Math.max(0, count - 1)), end: Math.max(end, Math.min(count, start + 1)) };
}

export function useWindowedList({
  count,
  rowHeight,
  threshold = 120,
  overscan = 8,
}: UseWindowedListOptions): WindowedListState {
  const containerRef = useRef<HTMLElement | null>(null);
  const windowed = count > threshold;
  const [range, setRange] = useState(() => ({
    start: 0,
    end: windowed ? Math.min(count, threshold === 0 ? 1 : 60 + overscan) : count,
  }));
  const [pinned, setPinned] = useState<number | null>(null);

  const pin = useCallback((index: number | null) => {
    setPinned(index);
  }, []);

  const compute = useCallback(() => {
    const node = containerRef.current;
    if (!windowed || !node) return;
    const scrollParent = findScrollParent(node);
    try {
      let scrollTop = 0;
      let viewportHeight = 0;
      let listTop = 0;
      if (scrollParent) {
        const parentRect = scrollParent.getBoundingClientRect();
        const listRect = node.getBoundingClientRect();
        scrollTop = scrollParent.scrollTop;
        viewportHeight = scrollParent.clientHeight || window.innerHeight || 0;
        listTop = listRect.top - parentRect.top + scrollTop;
      } else if (typeof window !== "undefined") {
        const listRect = node.getBoundingClientRect();
        scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
        viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
        listTop = listRect.top + scrollTop;
      }
      if (viewportHeight <= 0) {
        setRange((previous) => {
          const end = Math.min(count, 60 + overscan);
          return previous.start === 0 && previous.end === end ? previous : { start: 0, end };
        });
        return;
      }
      const next = windowRange(count, scrollTop, viewportHeight, rowHeight, listTop, overscan);
      setRange((previous) => (previous.start === next.start && previous.end === next.end ? previous : next));
    } catch {
      // Layout is unavailable in some test environments; keep a bounded window.
    }
  }, [count, overscan, rowHeight, threshold, windowed]);

  useEffect(() => {
    if (!windowed) {
      setRange({ start: 0, end: count });
      return;
    }
    const node = containerRef.current;
    const scrollParent = findScrollParent(node);
    const target: EventTarget | null = scrollParent ?? (typeof window !== "undefined" ? window : null);
    if (!target) return;
    const onScroll = () => compute();
    target.addEventListener("scroll", onScroll, { passive: true });
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(onScroll);
      if (node) observer.observe(node);
      if (scrollParent) observer.observe(scrollParent);
    }
    if (typeof window !== "undefined") window.addEventListener("resize", onScroll);
    compute();
    return () => {
      target.removeEventListener("scroll", onScroll);
      if (typeof window !== "undefined") window.removeEventListener("resize", onScroll);
      observer?.disconnect();
    };
  }, [compute, count, windowed]);

  const scrollToIndex = useCallback(
    (index: number, behavior: ScrollBehavior = "auto") => {
      const node = containerRef.current;
      if (!node) return;
      const safeIndex = Math.max(0, Math.min(count - 1, index));
      const scrollParent = findScrollParent(node);
      if (scrollParent) {
        const parentRect = scrollParent.getBoundingClientRect();
        const listRect = node.getBoundingClientRect();
        const listTop = listRect.top - parentRect.top + scrollParent.scrollTop;
        const top = listTop + safeIndex * rowHeight;
        if (typeof scrollParent.scrollTo === "function") {
          scrollParent.scrollTo({ top: Math.max(0, top - 8), behavior });
        } else {
          scrollParent.scrollTop = Math.max(0, top - 8);
        }
      } else {
        const top = node.getBoundingClientRect().top + (typeof window !== "undefined" ? window.scrollY : 0) + safeIndex * rowHeight;
        if (typeof window !== "undefined" && typeof window.scrollTo === "function") {
          window.scrollTo({ top: Math.max(0, top - 8), behavior });
        }
      }
    },
    [count, rowHeight],
  );

  if (!windowed) {
    return {
      containerRef,
      windowed: false,
      start: 0,
      end: count,
      topSpacer: 0,
      bottomSpacer: 0,
      pin,
      scrollToIndex,
    };
  }

  let start = Math.max(0, Math.min(range.start, Math.max(0, count - 1)));
  let end = Math.max(start + 1, Math.min(count, range.end));
  if (pinned !== null && (pinned < start || pinned >= end)) {
    const size = Math.max(1, end - start);
    start = Math.max(0, Math.min(pinned - Math.floor(size / 2), count - size));
    end = Math.min(count, start + size);
  }
  const topSpacer = start * rowHeight;
  const bottomSpacer = Math.max(0, (count - end) * rowHeight);
  return { containerRef, windowed: true, start, end, topSpacer, bottomSpacer, pin, scrollToIndex };
}
