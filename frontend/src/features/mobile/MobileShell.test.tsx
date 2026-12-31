import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { MobileShell } from "./MobileShell";
import { useApp } from "../../stores/appStore";
import { setViewport } from "./testUtils";

vi.mock("@radix-ui/react-tooltip", () => ({
  TooltipProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("../../components/ui/Toast", () => ({ Toast: () => null }));
vi.mock("../../components/track/PlaylistPicker", () => ({ PlaylistPicker: () => null }));
vi.mock("../../player/MediaSessionBridge", () => ({ MediaSessionBridge: () => null }));
vi.mock("../favorites/FavoritesView", () => ({ FavoritesView: () => <div>favorites-view</div> }));
vi.mock("../collection/CollectionView", () => ({ CollectionView: () => <div>collection-view</div> }));
vi.mock("../playlists/PlaylistsView", () => ({ PlaylistsView: () => <div>playlists-view</div> }));
vi.mock("./MobileSettingsView", () => ({ MobileSettingsView: () => <div>settings-view</div> }));
vi.mock("./MobileHome", () => ({ MobileHome: () => <div>home-view</div> }));
vi.mock("./MobileSearchView", () => ({ MobileSearchView: () => <div>search-view</div> }));
vi.mock("./MobileLibraryView", () => ({ MobileLibraryView: () => <div>library-view</div> }));
vi.mock("./MobileMiniPlayer", () => ({ MobileMiniPlayer: () => <div className="m-mini" /> }));
vi.mock("./MobileTabBar", () => ({ MobileTabBar: () => <nav className="m-tabbar" /> }));
vi.mock("./MobileNavRail", () => ({ MobileNavRail: () => <nav className="m-railnav" /> }));
vi.mock("./MobileNowPlaying", () => ({ MobileNowPlaying: () => <div>now-playing-view</div> }));
vi.mock("./MobileSheet", () => ({ MobileSheet: () => null }));
vi.mock("./MobileCollectionsLayout", () => ({
  MobileCollectionsLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

function setState(overrides: Record<string, unknown> = {}) {
  useApp.setState({
    view: "home",
    activePlaylist: null,
    collection: null,
    historyIndex: 0,
    back: vi.fn(),
    go: vi.fn(),
    immersive: false,
    setImmersive: vi.fn(),
    pickerTrack: null,
    playlists: [],
    closePicker: vi.fn(),
    searchFocus: 0,
    panelOpen: false,
    closePanel: vi.fn(),
    ...overrides,
  } as never);
}

afterEach(() => {
  cleanup();
  delete (window as unknown as { __stefaniAndroidBack?: () => boolean }).__stefaniAndroidBack;
  setViewport(1024, 768);
});

describe("MobileShell", () => {
  it("uses the tab bar in compact and the rail in expanded", () => {
    setViewport(360, 800);
    setState();
    const { container, unmount } = render(<MobileShell />);
    expect(container.querySelector(".mobile-shell")).toHaveAttribute("data-layout", "compact");
    expect(container.querySelector(".m-tabbar")).toBeTruthy();
    expect(container.querySelector(".m-railnav")).toBeNull();
    unmount();

    setViewport(1100, 800);
    setState();
    const expanded = render(<MobileShell />);
    expect(expanded.container.querySelector(".mobile-shell")).toHaveAttribute("data-layout", "expanded");
    expect(expanded.container.querySelector(".m-railnav")).toBeTruthy();
    expect(expanded.container.querySelector(".m-tabbar")).toBeNull();
  });

  it("routes Android Back through overlays before leaving Home", () => {
    setViewport(360, 800);
    const closePanel = vi.fn();
    const setImmersive = vi.fn();
    const go = vi.fn();
    setState({ view: "settings", panelOpen: true, closePanel, immersive: true, setImmersive, go });
    render(<MobileShell />);
    const back = (window as unknown as { __stefaniAndroidBack: () => boolean }).__stefaniAndroidBack;
    expect(back()).toBe(true);
    expect(closePanel).toHaveBeenCalledTimes(1);

    useApp.setState({ panelOpen: false } as never);
    expect(back()).toBe(true);
    expect(setImmersive).toHaveBeenCalledWith(false);

    useApp.setState({ immersive: false, view: "settings" } as never);
    expect(back()).toBe(true);
    expect(go).toHaveBeenCalledWith("home");

    useApp.setState({ view: "home" } as never);
    expect(back()).toBe(false);
  });
});
