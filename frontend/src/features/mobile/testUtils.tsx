import type { ReactElement } from "react";
import { render, type RenderOptions } from "@testing-library/react";
import type { MobileSurface, WindowClass } from "./mobileTypes";

/** Window widths used by the mobile layout tests and audit matrix. */
export const MOBILE_VIEWPORTS: Record<WindowClass, { width: number; height: number }> = {
  compact: { width: 360, height: 800 },
  medium: { width: 720, height: 1000 },
  expanded: { width: 1100, height: 800 },
};

export function mobileSurface(overrides: Partial<MobileSurface> & Pick<MobileSurface, "id">): MobileSurface {
  return {
    layout: { compact: "single", medium: "single", expanded: "split" },
    states: ["content"],
    scrollOwner: "mobile-main",
    preservesOnResize: true,
    ...overrides,
  };
}

export function renderMobile(ui: ReactElement, options?: RenderOptions) {
  return render(ui, options);
}

export function setViewport(width: number, height: number): void {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
  Object.defineProperty(window, "innerHeight", { configurable: true, writable: true, value: height });
  window.dispatchEvent(new Event("resize"));
}
