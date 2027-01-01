import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

  it("shows local replay history without an account", () => {
    const track = {
      id: "ytmusic:local1", provider: "ytmusic", providerId: "local1", title: "Local Song", artist: "Artist",
      album: "", durationMs: 1000, artworkUrl: "", externalUrl: "", audioUrl: "", playable: true,
      inLibrary: false, favorite: false, unavailable: false, note: "",
    };
    usePlayer.setState({ current: null });
    useApp.setState({ library: [], recently: [track], homeFeed: [], loadHomeFeed: vi.fn() } as never);
    render(<MobileHome openSearch={() => undefined} />);
    expect(screen.getAllByRole("region", { name: "Escuchado hace poco" }).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Local Song").length).toBeGreaterThan(0);
  });

  it("merges the account replay shelf with local history without duplicates", () => {
    const local = {
      id: "ytmusic:local1", provider: "ytmusic", providerId: "local1", title: "Local Song", artist: "Artist",
      album: "", durationMs: 1000, artworkUrl: "", externalUrl: "", audioUrl: "", playable: true,
      inLibrary: false, favorite: false, unavailable: false, note: "",
    };
    usePlayer.setState({ current: null });
    useApp.setState({
      library: [],
      recently: [local],
      homeFeed: [{ title: "Escuchar de nuevo", items: [{ title: "Account Song", subtitle: "Artist", artist: "Artist", cover: "", videoId: "acc1", listId: "", artistId: "" }] }],
      loadHomeFeed: vi.fn(),
    } as never);
    render(<MobileHome openSearch={() => undefined} />);
    expect(screen.getAllByRole("region", { name: "Escuchar de nuevo" }).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Account Song").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Local Song").length).toBeGreaterThan(0);
  });

  it("keeps a local imported track playable next to the account replay shelf", () => {
    const local = {
      id: "local:1", provider: "local", providerId: "1", title: "Local Imported", artist: "Artist",
      album: "", durationMs: 1000, artworkUrl: "", externalUrl: "", audioUrl: "/media/local:1",
      playable: true, inLibrary: true, favorite: false, unavailable: false, note: "",
    };
    const openTrack = vi.fn().mockResolvedValue(undefined);
    usePlayer.setState({ current: null });
    useApp.setState({
      library: [],
      recently: [local],
      homeFeed: [{ title: "Escuchar de nuevo", items: [{ title: "Account Song", subtitle: "Artist", artist: "Artist", cover: "", videoId: "acc1", listId: "", artistId: "" }] }],
      loadHomeFeed: vi.fn(),
      openTrack,
    } as never);
    render(<MobileHome openSearch={() => undefined} />);
    expect(screen.getAllByRole("region", { name: "Escuchar de nuevo" }).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Local Imported").length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole("button", { name: "Reproducir Local Imported" })[0]);
    expect(openTrack).toHaveBeenCalledWith(local, [local], 0);
  });

  it("discards cards without a playable destination and keeps mix cards", () => {
    usePlayer.setState({ current: null });
    useApp.setState({
      library: [],
      recently: [],
      homeFeed: [{
        title: "Mezclas públicas",
        items: [
          { title: "Mix público", subtitle: "Mix", artist: "", cover: "", videoId: "", listId: "RDAMVMseed", artistId: "" },
          { title: "Tarjeta sin destino", subtitle: "", artist: "", cover: "", videoId: "", listId: "", artistId: "" },
        ],
      }],
      loadHomeFeed: vi.fn(),
    } as never);
    render(<MobileHome openSearch={() => undefined} />);
    expect(screen.getByRole("button", { name: "Abrir Mix público" })).toBeInTheDocument();
    expect(screen.queryByText("Tarjeta sin destino")).toBeNull();
  });

  it("drops a shelf whose cards have no destination", () => {
    usePlayer.setState({ current: null });
    useApp.setState({
      library: [],
      recently: [],
      homeFeed: [{ title: "Fila vacía", items: [{ title: "Nada", subtitle: "", artist: "", cover: "", videoId: "", listId: "", artistId: "" }] }],
      loadHomeFeed: vi.fn(),
    } as never);
    render(<MobileHome openSearch={() => undefined} />);
    expect(screen.queryByText("Fila vacía")).toBeNull();
    expect(screen.getByText("Todavía no guardaste nada")).toBeInTheDocument();
  });
});
