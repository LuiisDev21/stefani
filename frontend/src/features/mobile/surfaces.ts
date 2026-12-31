import type { MobileLayout, MobileSurface, MobileSurfaceId, WindowClass } from "./mobileTypes";

const compact: Record<WindowClass, MobileLayout> = { compact: "single", medium: "split", expanded: "split" };
const single: Record<WindowClass, MobileLayout> = { compact: "single", medium: "single", expanded: "single" };

export const MOBILE_SURFACES: Record<MobileSurfaceId, MobileSurface> = {
  home: { id: "home", layout: single, states: ["empty", "loading", "content"], scrollOwner: "mobile-main", preservesOnResize: true },
  library: { id: "library", layout: compact, states: ["empty", "loading", "content"], scrollOwner: "mobile-main", preservesOnResize: true },
  downloads: { id: "downloads", layout: compact, states: ["empty", "loading", "error", "offline", "content"], scrollOwner: "mobile-main", preservesOnResize: true },
  settings: { id: "settings", layout: single, states: ["content"], scrollOwner: "m-settings-scroll", preservesOnResize: true },
  search: { id: "search", layout: single, states: ["empty", "loading", "error", "content"], scrollOwner: "mobile-main", preservesOnResize: true },
  playlists: { id: "playlists", layout: compact, states: ["empty", "loading", "content"], scrollOwner: "mobile-main", preservesOnResize: true },
  collection: { id: "collection", layout: compact, states: ["empty", "loading", "error", "content"], scrollOwner: "mobile-main", preservesOnResize: true },
  favorites: { id: "favorites", layout: single, states: ["empty", "content"], scrollOwner: "mobile-main", preservesOnResize: true },
  "mini-player": { id: "mini-player", layout: single, states: ["content"], scrollOwner: "mobile-main", preservesOnResize: true },
  "now-playing": { id: "now-playing", layout: compact, states: ["content", "error"], scrollOwner: "m-now-body", preservesOnResize: true },
  lyrics: { id: "lyrics", layout: single, states: ["empty", "loading", "error", "content"], scrollOwner: "m-sheet-body", preservesOnResize: true },
  queue: { id: "queue", layout: compact, states: ["empty", "content"], scrollOwner: "m-sheet-body", preservesOnResize: true },
  about: { id: "about", layout: single, states: ["empty", "loading", "error", "content"], scrollOwner: "m-sheet-body", preservesOnResize: true },
};

export function surfaceFor(id: MobileSurfaceId): MobileSurface {
  return MOBILE_SURFACES[id];
}
