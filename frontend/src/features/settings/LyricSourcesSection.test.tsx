import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LYRIC_SOURCES } from "../../lib/lyricSources";
import { LyricSourcesSection } from "./LyricSourcesSection";

describe("LyricSourcesSection", () => {
  it("groups every lyric source by format and marks which ones are integrated", () => {
    render(<LyricSourcesSection />);
    expect(screen.getByRole("heading", { name: "Fuentes de letras" })).toBeInTheDocument();

    const rows = screen.getAllByTestId("lyric-source");
    expect(rows).toHaveLength(LYRIC_SOURCES.length);
    expect(rows.filter((row) => row.getAttribute("data-integrated") === "true")).toHaveLength(2);

    const groups = ["Sílaba", "Palabra", "Línea", "Plana"];
    for (const group of groups) {
      expect(screen.getByRole("list", { name: `Fuentes de letras: ${group}` })).toBeInTheDocument();
    }

    expect(screen.getAllByText("Integrada")).toHaveLength(2);
    expect(screen.getAllByText("Disponible")).toHaveLength(LYRIC_SOURCES.length - 2);
  });

  it("keeps LRCLib on in line and plain formats and the rest disabled", () => {
    render(<LyricSourcesSection />);
    const lineRow = document.querySelector('[data-source-id="lrclib-line"]');
    const plainRow = document.querySelector('[data-source-id="lrclib-plain"]');
    const wordRow = document.querySelector('[data-source-id="unison-word"]');
    expect(lineRow?.getAttribute("data-integrated")).toBe("true");
    expect(plainRow?.getAttribute("data-integrated")).toBe("true");
    expect(wordRow?.getAttribute("data-integrated")).toBe("false");

    const switches = screen.getAllByRole("switch");
    expect(switches.filter((control) => control.getAttribute("aria-checked") === "true")).toHaveLength(2);
    expect(switches.every((control) => (control as HTMLButtonElement).disabled)).toBe(true);
  });
});
