import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

  it("bounds the DOM for large lists and keeps the last row actionable", async () => {
    const tracks = Array.from({ length: 150 }, (_, index) => ({
      ...track,
      id: `t${index}`,
      title: `Song ${index}`,
    }));
    const onAdd = vi.fn();
    render(<MobileTrackList tracks={tracks as never} onAdd={onAdd} />);
    const list = screen.getByRole("list", { name: "Canciones" });
    expect(list).toHaveAttribute("data-windowed", "true");
    expect(list.querySelectorAll("li.m-track").length).toBeLessThanOrEqual(80);
    const scrollTop = 149 * 64;
    Object.defineProperty(window, "scrollY", { configurable: true, value: scrollTop });
    Object.defineProperty(document.documentElement, "scrollTop", { configurable: true, value: scrollTop });
    const rect = () => ({ top: -scrollTop, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: -scrollTop, toJSON: () => ({}) }) as DOMRect;
    list.getBoundingClientRect = rect;
    fireEvent.scroll(window);
    await waitFor(() => expect(screen.getByRole("button", { name: "Añadir Song 149 a una lista" })).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Añadir Song 149 a una lista" }).closest("li")).toHaveAttribute("aria-posinset", "150");
    screen.getByRole("button", { name: "Añadir Song 149 a una lista" }).click();
    expect(onAdd).toHaveBeenCalledWith(tracks[149]);
    Reflect.deleteProperty(window, "scrollY");
    Reflect.deleteProperty(document.documentElement, "scrollTop");
  });
});
