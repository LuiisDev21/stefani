import { describe, expect, it } from "vitest";
import { MOBILE_SURFACES, surfaceFor } from "./surfaces";

describe("mobile surface registry", () => {
  it("covers every mobile surface and collapses to one column in compact", () => {
    const ids = Object.keys(MOBILE_SURFACES);
    expect(ids).toEqual(expect.arrayContaining([
      "home", "library", "downloads", "settings", "search", "playlists",
      "collection", "favorites", "mini-player", "now-playing", "lyrics", "queue", "about",
    ]));
    for (const surface of Object.values(MOBILE_SURFACES)) {
      expect(surface.layout.compact).toBe("single");
      expect(surface.scrollOwner.length).toBeGreaterThan(0);
      expect(surface.preservesOnResize).toBe(true);
    }
    expect(surfaceFor("library").layout.expanded).toBe("split");
    expect(surfaceFor("home").layout.expanded).toBe("single");
  });
});
