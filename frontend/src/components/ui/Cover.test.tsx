import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Cover } from "./Cover";

afterEach(() => cleanup());

describe("Cover", () => {
  it("loads artwork lazily and asynchronously", () => {
    const { container } = render(<Cover title="Alma Rota" src="https://img.test/cover.jpg" size={96} />);
    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    expect(img).toHaveAttribute("src", "https://img.test/cover.jpg");
    expect(img).toHaveAttribute("loading", "lazy");
    expect(img).toHaveAttribute("decoding", "async");
  });

  it("falls back to initials for a broken image and renders mosaic tiles lazily", () => {
    const { container, rerender } = render(<Cover title="Alma Rota" src="https://img.test/missing.jpg" size={40} />);
    const img = container.querySelector("img")!;
    fireEvent.error(img);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("AR");

    rerender(<Cover title="Mix" mosaic={["a.jpg", "b.jpg", "c.jpg"]} size={80} />);
    const tiles = [...container.querySelectorAll(".stage-collage-tile img")];
    expect(tiles).toHaveLength(3);
    for (const tile of tiles) {
      expect(tile).toHaveAttribute("loading", "lazy");
      expect(tile).toHaveAttribute("decoding", "async");
    }
  });

  it("resets the error state when the artwork source changes", () => {
    const { container, rerender } = render(<Cover title="Alma Rota" src="https://img.test/missing.jpg" size={40} />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    rerender(<Cover title="Alma Rota" src="https://img.test/fixed.jpg" size={40} />);
    expect(container.querySelector("img")).toHaveAttribute("src", "https://img.test/fixed.jpg");
  });
});
