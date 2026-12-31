import { describe, expect, it } from "vitest";
// @ts-expect-error Node builtin is available in Vitest but not in the app tsconfig.
import { readFileSync } from "node:fs";

const css = readFileSync("src/features/mobile/mobile.css", "utf8");

describe("mobile design tokens", () => {
  it("declares the structural tokens under the mobile shell", () => {
    for (const token of [
      "--m-touch-min: 48px",
      "--m-gutter",
      "--m-gap-sm",
      "--m-radius-md",
      "--m-motion-fast",
      "--m-ease-standard",
    ]) {
      expect(css).toContain(token);
    }
  });

  it("keeps structural tokens scoped to .mobile-shell", () => {
    const shell = css.slice(css.indexOf(".mobile-shell {"), css.indexOf(".m-shell-main {"));
    expect(shell).toContain("--m-touch-min");
    expect(css).not.toMatch(/^\s*:root\s*\{[^}]*--m-touch-min/m);
  });
});
