import { coverCache, COVER_CACHE_LIMIT } from "./coverCache";

describe("coverCache", () => {
  beforeEach(() => coverCache.clear());

  it("keeps at most 16 entries and evicts the least recently used", () => {
    expect(COVER_CACHE_LIMIT).toBe(16);
    const art = { pixels: new Uint8Array(4), peak: 0.5 } as never;
    for (let i = 0; i < COVER_CACHE_LIMIT; i += 1) {
      coverCache.set(`url-${i}`, art);
    }
    expect(coverCache.size()).toBe(16);
    // Touch url-0 so url-1 becomes the oldest.
    expect(coverCache.get("url-0")).toBe(art);
    coverCache.set("url-new", art);
    expect(coverCache.size()).toBe(16);
    expect(coverCache.get("url-1")).toBeUndefined();
    expect(coverCache.get("url-0")).toBe(art);
    expect(coverCache.get("url-new")).toBe(art);
  });

  it("clears all entries on demand", () => {
    coverCache.set("a", { pixels: new Uint8Array(4), peak: 0 } as never);
    coverCache.clear();
    expect(coverCache.size()).toBe(0);
    expect(coverCache.get("a")).toBeUndefined();
  });
});
