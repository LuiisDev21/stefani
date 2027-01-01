import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MobileNowPlaying } from "./MobileNowPlaying";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";

const autoplayTracks = vi.hoisted(() => vi.fn());
vi.mock("../../lib/api", () => ({ api: { autoplayTracks } }));

vi.mock("../../player/clock", () => ({
  useDuration: () => 180000,
  usePlaybackTime: () => 30000,
}));
vi.mock("../../components/ui/WavyProgress", () => ({
  WavyProgress: ({ onSeek }: { onSeek: (ms: number) => void }) => (
    <button type="button" onClick={() => onSeek(60000)}>Progreso</button>
  ),
}));
vi.mock("../../components/track/FavoriteButton", () => ({ FavoriteButton: () => null }));
vi.mock("../../components/track/PlaylistSongButton", () => ({ PlaylistSongButton: () => null }));

const track = {
  id: "t1", title: "Green Hills", artist: "Ten Towers", album: "Green Hills",
  artworkUrl: "", durationMs: 180000, playable: true, audioUrl: "/media/t1", provider: "local",
};

afterEach(() => cleanup());

describe("MobileNowPlaying", () => {
  it("renders the immersive controls and seeks from the progress control", () => {
    const seekMs = vi.fn();
    const toggle = vi.fn();
    usePlayer.setState({
      current: track as never, playing: true, loading: false, shuffleOrder: null,
      repeat: "off", seekMs, toggle, next: vi.fn(), previous: vi.fn(),
      toggleShuffle: vi.fn(), setRepeat: vi.fn(),
    } as never);
    useApp.setState({
      setImmersive: vi.fn(), openArtist: vi.fn(), sidePanel: "lyrics",
      panelOpen: false, setSidePanel: vi.fn(), openPanel: vi.fn(),
    } as never);
    render(<MobileNowPlaying />);
    expect(screen.getByRole("dialog", { name: "Reproductor" })).toBeInTheDocument();
    expect(screen.getAllByText("Green Hills").length).toBeGreaterThan(0);
    const secondary = screen.getByRole("group", { name: "Más opciones" });
    expect(within(secondary).getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual([
      "Letra",
      "Acerca de esta canción",
      "Cola",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Progreso" }));
    expect(seekMs).toHaveBeenCalledWith(60000);
    fireEvent.click(screen.getByRole("button", { name: /Pausar Green Hills/ }));
    expect(toggle).toHaveBeenCalled();
  });

  it("closes the immersive player on a downward swipe", () => {
    const setImmersive = vi.fn();
    usePlayer.setState({
      current: track as never, playing: false, loading: false, shuffleOrder: null,
      repeat: "off", seekMs: vi.fn(), toggle: vi.fn(), next: vi.fn(), previous: vi.fn(),
      toggleShuffle: vi.fn(), setRepeat: vi.fn(),
    } as never);
    useApp.setState({
      setImmersive, openArtist: vi.fn(), sidePanel: "lyrics", panelOpen: false,
      setSidePanel: vi.fn(), openPanel: vi.fn(),
    } as never);
    render(<MobileNowPlaying />);
    const dialog = screen.getByRole("dialog", { name: "Reproductor" });
    fireEvent.pointerDown(dialog, { clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(dialog, { clientY: 220, pointerId: 1 });
    fireEvent.pointerUp(dialog, { clientY: 220, pointerId: 1 });
    expect(setImmersive).toHaveBeenCalledWith(false);
  });

  it("closes on a downward touch swipe when WebView cancels pointer events", () => {
    const setImmersive = vi.fn();
    usePlayer.setState({
      current: track as never, playing: false, loading: false, shuffleOrder: null,
      repeat: "off", seekMs: vi.fn(), toggle: vi.fn(), next: vi.fn(), previous: vi.fn(),
      toggleShuffle: vi.fn(), setRepeat: vi.fn(),
    } as never);
    useApp.setState({
      setImmersive, openArtist: vi.fn(), sidePanel: "lyrics", panelOpen: false,
      setSidePanel: vi.fn(), openPanel: vi.fn(),
    } as never);
    render(<MobileNowPlaying />);
    const dialog = screen.getByRole("dialog", { name: "Reproductor" });
    fireEvent.pointerDown(dialog, { clientY: 100, pointerId: 1 });
    fireEvent.touchStart(dialog, { touches: [{ clientY: 100 }] });
    fireEvent.pointerCancel(dialog, { pointerId: 1 });
    fireEvent.touchMove(dialog, { touches: [{ clientY: 260 }] });
    fireEvent.touchEnd(dialog, { changedTouches: [{ clientY: 260 }] });
    expect(setImmersive).toHaveBeenCalledWith(false);
  });

  it("shows the playback error so a failed stream is not a silent button", () => {
    usePlayer.setState({
      current: track as never, playing: false, loading: false, shuffleOrder: null,
      repeat: "off", error: "No se pudo cargar el audio. Vuelve a intentarlo.",
      seekMs: vi.fn(), toggle: vi.fn(), next: vi.fn(), previous: vi.fn(),
      toggleShuffle: vi.fn(), setRepeat: vi.fn(),
    } as never);
    useApp.setState({
      setImmersive: vi.fn(), openArtist: vi.fn(), sidePanel: "lyrics", panelOpen: false,
      setSidePanel: vi.fn(), openPanel: vi.fn(),
    } as never);
    render(<MobileNowPlaying />);
    expect(screen.getByRole("status")).toHaveTextContent("No se pudo cargar el audio. Vuelve a intentarlo.");
  });

  it("starts a mix from the current track without an account", async () => {
    const enqueue = vi.fn(() => true);
    const next = vi.fn();
    autoplayTracks.mockResolvedValue([
      { id: "ytmusic:m1", provider: "ytmusic", providerId: "m1", title: "Mix Song", artist: "Artist", album: "", durationMs: 1000, artworkUrl: "", externalUrl: "", audioUrl: "", playable: true, inLibrary: false, favorite: false, unavailable: false, note: "" },
    ]);
    usePlayer.setState({
      current: track as never, queue: [track as never], index: 0, playing: true, loading: false, shuffleOrder: null,
      repeat: "off", error: null, seekMs: vi.fn(), toggle: vi.fn(), next, previous: vi.fn(),
      toggleShuffle: vi.fn(), setRepeat: vi.fn(), enqueue,
    } as never);
    useApp.setState({
      setImmersive: vi.fn(), openArtist: vi.fn(), sidePanel: "lyrics", panelOpen: false,
      setSidePanel: vi.fn(), openPanel: vi.fn(), notify: vi.fn(),
    } as never);
    render(<MobileNowPlaying />);
    fireEvent.click(screen.getByRole("button", { name: "Mix de esta canción" }));
    await vi.waitFor(() => expect(autoplayTracks).toHaveBeenCalledWith("t1", 15));
    await vi.waitFor(() => expect(enqueue).toHaveBeenCalled());
    expect(next).toHaveBeenCalled();
  });
});
