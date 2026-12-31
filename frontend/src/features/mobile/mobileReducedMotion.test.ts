import { describe, expect, it } from "vitest";
// @ts-expect-error Node builtin is available in Vitest but not in the app tsconfig.
import { readFileSync } from "node:fs";

describe("mobile reduced-motion regressions", () => {
  it("keeps reduced-motion rules for shell, sheet, player and primitives", () => {
    const css = readFileSync("src/features/mobile/mobile.css", "utf8");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain(".m-now,");
    expect(css).toContain(".m-sheet");
    expect(css).toContain(".m-action");
  });

  it("keeps WavyProgress aware of the reduced-motion preference", () => {
    const source = readFileSync("src/components/ui/WavyProgress.tsx", "utf8");
    expect(source).toContain("prefers-reduced-motion");
  });
});
