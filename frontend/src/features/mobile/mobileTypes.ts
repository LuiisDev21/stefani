export type WindowClass = "compact" | "medium" | "expanded";
export type MobileLayout = "single" | "split";
export type MobileOrientation = "portrait" | "landscape";
export type MobileSurfaceState = "empty" | "loading" | "error" | "offline" | "content";

export type MobileSurfaceId =
  | "home"
  | "library"
  | "downloads"
  | "settings"
  | "search"
  | "playlists"
  | "collection"
  | "favorites"
  | "mini-player"
  | "now-playing"
  | "lyrics"
  | "queue"
  | "about";

export interface MobileSurface {
  id: MobileSurfaceId;
  layout: Record<WindowClass, MobileLayout>;
  states: MobileSurfaceState[];
  scrollOwner: string;
  preservesOnResize: boolean;
}

export interface AdaptiveContext {
  windowClass: WindowClass;
  width: number;
  height: number;
  orientation: MobileOrientation;
  twoPane: boolean;
  fontScale: number;
  reducedMotion: boolean;
  insets: { top: number; right: number; bottom: number; left: number };
}
