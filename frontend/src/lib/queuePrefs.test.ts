import { describe, expect, it } from "vitest";
import {
  defaultQueuePrefs,
  parseQueuePrefs,
  QUEUE_PREFS_STORAGE_KEY,
  readQueuePrefs,
  writeQueuePrefs,
} from "./queuePrefs";

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    storage: {
      getItem: (key: string) => (data.has(key) ? (data.get(key) as string) : null),
      setItem: (key: string, value: string) => {
        data.set(key, String(value));
      },
    },
  };
}

describe("queuePrefs", () => {
  it("defaults autoplay to on", () => {
    expect(defaultQueuePrefs()).toEqual({ autoplay: true });
    expect(parseQueuePrefs(null)).toEqual({ autoplay: true });
    expect(parseQueuePrefs("not json")).toEqual({ autoplay: true });
    expect(parseQueuePrefs("42")).toEqual({ autoplay: true });
  });

  it("reads and writes the autoplay flag", () => {
    const { storage } = memoryStore();
    expect(readQueuePrefs(storage)).toEqual({ autoplay: true });
    writeQueuePrefs({ autoplay: false }, storage);
    expect(JSON.parse(storage.getItem(QUEUE_PREFS_STORAGE_KEY) as string)).toEqual({
      autoplay: false,
    });
    expect(readQueuePrefs(storage)).toEqual({ autoplay: false });
    expect(parseQueuePrefs(JSON.stringify({ autoplay: "no" }))).toEqual({ autoplay: true });
  });

  it("survives missing or throwing storage", () => {
    expect(readQueuePrefs(null)).toEqual({ autoplay: true });
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readQueuePrefs(broken)).toEqual({ autoplay: true });
    expect(() => writeQueuePrefs({ autoplay: false }, broken)).not.toThrow();
  });
});
