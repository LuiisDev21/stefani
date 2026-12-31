import { describe, expect, it } from "vitest";
// @ts-expect-error Node builtin is available in Vitest but not in the app tsconfig.
import { readdirSync, readFileSync } from "node:fs";
// @ts-expect-error Node builtin is available in Vitest but not in the app tsconfig.
import { join } from "node:path";

const roots = ["src/features/mobile", "src/components/mobile"];
const files = roots.flatMap((root) =>
  readdirSync(root)
    .filter((name) => /\.(tsx|css)$/.test(name) && !name.includes(".test."))
    .map((name) => join(root, name)),
);

describe("mobile theme coverage", () => {
  it("does not hardcode visible colours in mobile components or styles", () => {
    const offenders = files.flatMap((file) => {
      const text = readFileSync(file, "utf8");
      const matches = text.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? [];
      return matches.map((match) => `${file}: ${match}`);
    });
    expect(offenders).toEqual([]);
  });

  it("keeps the structural tokens in the mobile shell", () => {
    const css = readFileSync("src/features/mobile/mobile.css", "utf8");
    expect(css).toContain("--m-touch-min: 48px");
    expect(css).toContain("--m-motion-slow");
  });
});
