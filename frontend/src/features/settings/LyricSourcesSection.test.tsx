import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { installMemoryStorage } from "../../test/memoryStorage";
import { LYRIC_SOURCE_PREFS_KEY, enabledLyricSources } from "../../lib/lyricSourcePrefs";
import { LYRIC_SOURCES } from "../../lib/lyricSources";
import { LyricSourcesSection } from "./LyricSourcesSection";

beforeEach(() => {
  installMemoryStorage();
});

describe("LyricSourcesSection", () => {
  it("groups every lyric source by format and marks which ones are integrated", () => {
    render(<LyricSourcesSection />);
    expect(screen.getByRole("heading", { name: "Fuentes de letras" })).toBeInTheDocument();

    const rows = screen.getAllByTestId("lyric-source");
    expect(rows).toHaveLength(LYRIC_SOURCES.length);
    const integrated = LYRIC_SOURCES.filter((source) => source.integrated).length;
    expect(rows.filter((row) => row.getAttribute("data-integrated") === "true")).toHaveLength(integrated);
    expect(screen.getAllByText("Integrada")).toHaveLength(integrated);
    expect(screen.getAllByText("Disponible")).toHaveLength(LYRIC_SOURCES.length - integrated);
  });

  it("enables integrated sources, keeps available ones disabled and defaults NetEase off", () => {
    render(<LyricSourcesSection />);
    expect(document.querySelector('[data-source-id="lrclib-line"]')?.getAttribute("data-integrated")).toBe("true");
    expect(document.querySelector('[data-source-id="blyrics-syllable"]')?.getAttribute("data-integrated")).toBe("true");
    expect(document.querySelector('[data-source-id="synced-original-line"]')?.getAttribute("data-integrated")).toBe("false");

    const switches = screen.getAllByRole("switch");
    const integrated = LYRIC_SOURCES.filter((source) => source.integrated).length;
    expect(switches.filter((control) => control.getAttribute("aria-checked") === "true")).toHaveLength(integrated - 3);
    expect((screen.getByRole("switch", { name: "NetEase Cloud Music (palabra)" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("switch", { name: /Sincronizada a partir de la original/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("toggles a source and reorders within its format, persisting the enabled order", () => {
    render(<LyricSourcesSection />);

    const netease = screen.getByRole("switch", { name: "NetEase Cloud Music (palabra)" });
    fireEvent.click(netease);
    expect(netease).toHaveAttribute("aria-checked", "true");

    fireEvent.click(screen.getByRole("button", { name: "Subir BiniLyrics (sílaba)" }));
    const stored = JSON.parse(window.localStorage.getItem(LYRIC_SOURCE_PREFS_KEY) ?? "{}");
    expect(stored.order.indexOf("bini-syllable")).toBeLessThan(stored.order.indexOf("unison-syllable"));

    const enabled = enabledLyricSources();
    expect(enabled.indexOf("bini-syllable")).toBeLessThan(enabled.indexOf("unison-syllable"));
    expect(enabled).toContain("netease-word");
    expect(enabled).not.toContain("synced-original-line");
  });
});
