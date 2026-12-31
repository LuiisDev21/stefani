import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MobileTrackList } from "./MobileTrackList";

const track = {
  id: "t1", title: "Green Hills", artist: "Ten Towers", album: "Green Hills",
  artworkUrl: "", durationMs: 180000, playable: true, audioUrl: "/media/t1", provider: "local",
};

afterEach(() => cleanup());

describe("MobileTrackList", () => {
  it("uses a plus icon for adding a track to a list", () => {
    render(<MobileTrackList tracks={[track as never]} />);
    const button = screen.getByRole("button", { name: "Añadir Green Hills a una lista" });
    expect(button.querySelector("svg.lucide-plus")).not.toBeNull();
    expect(button.querySelector("svg.lucide-list-plus")).toBeNull();
  });
});
