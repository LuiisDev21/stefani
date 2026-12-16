import { describe, expect, it } from "vitest";
import { clampPanelWidth, readPanelWidth, writePanelWidth } from "./panelWidth";

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    storage: {
      getItem: (key: string) => (data.has(key) ? (data.get(key) as string) : null),
      setItem: (key: string, value: string) => {
        data.set(key, String(value));
      },
    },
  };
}

describe("clampPanelWidth", () => {
  it("rounds and clamps to the panel limits", () => {
    expect(clampPanelWidth(400.4, 320, 1100, 400)).toBe(400);
    expect(clampPanelWidth(10, 180, 320, 232)).toBe(180);
    expect(clampPanelWidth(900, 180, 320, 232)).toBe(320);
    expect(clampPanelWidth(Number.NaN, 180, 320, 232)).toBe(232);
  });
});

describe("readPanelWidth / writePanelWidth", () => {
  it("round-trips a value and clamps what it reads", () => {
    const { storage } = memoryStore();
    expect(readPanelWidth("stefani.test.width", 400, 320, 1100, storage)).toBe(400);

    writePanelWidth("stefani.test.width", 520, storage);
    expect(readPanelWidth("stefani.test.width", 400, 320, 1100, storage)).toBe(520);

    storage.setItem("stefani.test.width", "9999");
    expect(readPanelWidth("stefani.test.width", 400, 320, 1100, storage)).toBe(1100);
    storage.setItem("stefani.test.width", "not a number");
    expect(readPanelWidth("stefani.test.width", 400, 320, 1100, storage)).toBe(400);
  });

  it("survives a missing or throwing storage", () => {
    expect(readPanelWidth("k", 400, 320, 1100, null)).toBe(400);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readPanelWidth("k", 400, 320, 1100, broken)).toBe(400);
    expect(() => writePanelWidth("k", 500, broken)).not.toThrow();
  });
});
