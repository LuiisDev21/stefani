import type { CoverArt } from "./coverArt";
import { activity } from "./activity";

export const COVER_CACHE_LIMIT = 16;

class CoverCache {
  private entries = new Map<string, CoverArt>();

  get(key: string): CoverArt | undefined {
    const value = this.entries.get(key);
    if (value === undefined) return undefined;
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  set(key: string, value: CoverArt): void {
    if (!key) return;
    if (this.entries.has(key)) this.entries.delete(key);
    this.entries.set(key, value);
    while (this.entries.size > COVER_CACHE_LIMIT) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }

  clear(): void {
    this.entries.clear();
  }

  size(): number {
    return this.entries.size;
  }
}

export const coverCache = new CoverCache();

activity.subscribe(() => {
  if (activity.getSnapshot().memoryPressure) coverCache.clear();
});
