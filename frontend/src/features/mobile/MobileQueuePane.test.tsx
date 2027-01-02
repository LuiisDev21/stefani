import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Track } from "../../lib/types";

const openTrack = vi.hoisted(() => vi.fn());
const setSidePanel = vi.hoisted(() => vi.fn());
const openPanel = vi.hoisted(() => vi.fn());
vi.mock("../../stores/appStore", () => ({
  useApp: (selector: (state: unknown) => unknown) =>
    selector({ openTrack, setSidePanel, openPanel }),
}));
vi.mock("../../stores/playerStore", () => ({
  usePlayer: (selector: (state: unknown) => unknown) => selector(stateForTest),
}));

import { MobileQueuePane } from "./MobileQueuePane";

let stateForTest: { queue: Track[]; index: number; current: Track } = { queue: [], index: 0, current: undefined as never };

function track(index: number): Track {
  return {
    id: `local:${index}`,
    provider: "local",
    providerId: String(index),
    title: `Song ${index}`,
    artist: "Artist",
    album: "",
    durationMs: 180000,
    artworkUrl: "",
    externalUrl: "",
    audioUrl: `/media/${index}`,
    playable: true,
    inLibrary: true,
    favorite: false,
    unavailable: false,
    note: "",
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("MobileQueuePane", () => {
  it("marks long queues for containment and keeps the last row actionable", () => {
    const queue = Array.from({ length: 40 }, (_, index) => track(index));
    stateForTest = { queue, index: 0, current: queue[0] };
    render(<MobileQueuePane />);
    expect(screen.getByRole("region", { name: "Cola actual" })).toBeInTheDocument();
    const list = document.querySelector(".m-queue-pane-list");
    expect(list).toHaveAttribute("data-long-list", "true");
    const rows = [...document.querySelectorAll(".m-queue-pane-list .m-row")];
    expect(rows).toHaveLength(39);
    fireEvent.click(rows[rows.length - 1]);
    expect(openTrack).toHaveBeenCalledWith(queue[39], queue, 39);
  });

  it("shows the empty state when nothing is playing", () => {
    stateForTest = { queue: [], index: 0, current: undefined as never };
    render(<MobileQueuePane />);
    expect(screen.getByText("Reproduce una canción para ver la cola.")).toBeInTheDocument();
  });
});
