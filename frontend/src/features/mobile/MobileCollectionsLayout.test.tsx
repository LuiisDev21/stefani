import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MobileCollectionsLayout } from "./MobileCollectionsLayout";
import { setViewport } from "./testUtils";

afterEach(() => {
  cleanup();
  setViewport(1024, 768);
});

describe("MobileCollectionsLayout", () => {
  it("shows a secondary detail pane in expanded windows", () => {
    setViewport(1100, 800);
    render(
      <MobileCollectionsLayout kind="playlists">
        <p>Contenido de listas</p>
      </MobileCollectionsLayout>,
    );
    expect(screen.getByText("Contenido de listas")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Detalle de la lista" })).toBeInTheDocument();
    expect(screen.getByText("Selecciona una lista para ver su detalle.")).toBeInTheDocument();
  });

  it("uses the collection label and collapses in compact windows", () => {
    setViewport(1100, 800);
    const { rerender } = render(
      <MobileCollectionsLayout kind="collection">
        <p>Contenido de colección</p>
      </MobileCollectionsLayout>,
    );
    expect(screen.getByRole("complementary", { name: "Detalle de la colección" })).toBeInTheDocument();
    setViewport(360, 800);
    rerender(
      <MobileCollectionsLayout kind="collection">
        <p>Contenido de colección</p>
      </MobileCollectionsLayout>,
    );
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });
});
