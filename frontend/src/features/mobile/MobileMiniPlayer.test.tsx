import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MobileMiniPlayer } from "./MobileMiniPlayer";
import { usePlayer } from "../../stores/playerStore";
import { useApp } from "../../stores/appStore";

const track = {
  id: "t1", title: "Green Hills", artist: "Ten Towers", artworkUrl: "",
  durationMs: 1000, playable: true, audioUrl: "/media/t1", provider: "local",
};

afterEach(() => cleanup());

describe("MobileMiniPlayer", () => {
  it("announces playback state and exposes controls", () => {
    usePlayer.setState({ current: track as never, playing: true, loading: false, toggle: vi.fn(), next: vi.fn() } as never);
    useApp.setState({ setImmersive: vi.fn() } as never);
    render(<MobileMiniPlayer />);
    expect(screen.getByRole("status")).toHaveTextContent("Reproduciendo Green Hills");
    expect(screen.getByRole("button", { name: /Pausar Green Hills/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Siguiente" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Abrir reproductor/ })).toBeInTheDocument();
  });
});
