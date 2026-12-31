import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MobileHome } from "./MobileHome";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";

afterEach(() => cleanup());

describe("MobileHome", () => {
  it("shows the empty state with real import and search actions", () => {
    usePlayer.setState({ current: null });
    useApp.setState({ library: [], recently: [], homeFeed: [], loadHomeFeed: vi.fn() } as never);
    render(<MobileHome openSearch={() => undefined} />);
    expect(screen.getByText("Todavía no guardaste nada")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Importar audio/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Buscar música/ })).toBeInTheDocument();
  });

  it("shows the continue-listening hero when a track is restored", () => {
    const track = {
      id: "t1", title: "Green Hills", artist: "Ten Towers", artworkUrl: "",
      durationMs: 1000, playable: true, audioUrl: "/media/t1", provider: "local",
    };
    usePlayer.setState({ current: track as never, playing: false, restored: true });
    useApp.setState({ library: [], recently: [], homeFeed: [], loadHomeFeed: vi.fn() } as never);
    render(<MobileHome openSearch={() => undefined} />);
    expect(screen.getByRole("region", { name: "Seguir escuchando" })).toBeInTheDocument();
    expect(screen.getByText("Green Hills")).toBeInTheDocument();
    expect(screen.getByText("Continuar escuchando")).toBeInTheDocument();
  });
});
