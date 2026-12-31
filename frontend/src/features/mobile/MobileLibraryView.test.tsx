import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MobileLibraryView } from "./MobileLibraryView";
import { useApp } from "../../stores/appStore";
import { setViewport } from "./testUtils";

afterEach(() => {
  cleanup();
  setViewport(1024, 768);
});

describe("MobileLibraryView adaptive layout", () => {
  it("shows the queue pane on an expanded window", () => {
    setViewport(1100, 800);
    useApp.setState({ library: [], favorites: [] } as never);
    render(<MobileLibraryView openSearch={() => undefined} />);
    expect(screen.getByRole("complementary", { name: "Cola actual" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Guardadas/ })).toBeInTheDocument();
  });

  it("uses a single column on a compact window", () => {
    setViewport(360, 800);
    useApp.setState({ library: [], favorites: [] } as never);
    render(<MobileLibraryView openSearch={() => undefined} />);
    expect(screen.queryByRole("complementary", { name: "Cola actual" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Descargas/ })).toBeInTheDocument();
  });
});
