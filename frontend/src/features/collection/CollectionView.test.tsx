import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CollectionView } from "./CollectionView";
import { useApp } from "../../stores/appStore";

afterEach(() => cleanup());

describe("CollectionView public error state", () => {
  it("does not mention an account and offers a way back", () => {
    const back = vi.fn();
    useApp.setState({ collection: null, collectionLoading: false, back } as never);
    render(<CollectionView />);
    expect(screen.getByText("No se pudo abrir")).toBeInTheDocument();
    expect(screen.getByText(/No encontramos esta colección o no está disponible/)).toBeInTheDocument();
    expect(screen.queryByText(/cuenta/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("shows the public empty state for a collection without songs", () => {
    useApp.setState({
      collection: {
        id: "empty", title: "Vacía", subtitle: "", artist: "", artistId: "", cover: "",
        kind: "playlist", meta: "", tracks: [], shelves: [],
      },
      collectionLoading: false,
      back: vi.fn(),
      openTrack: vi.fn(),
      openCollection: vi.fn(),
      notify: vi.fn(),
    } as never);
    render(<CollectionView />);
    expect(screen.getByText("Sin canciones")).toBeInTheDocument();
    expect(screen.getByText("Esta colección no tiene canciones disponibles en este momento.")).toBeInTheDocument();
  });
});
