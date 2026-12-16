import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installMemoryStorage } from "../../test/memoryStorage";
import { QUEUE_PREFS_STORAGE_KEY, resetQueuePrefsForTests } from "../../lib/queuePrefs";
import type { Track } from "../../lib/types";

const useApp = vi.hoisted(() => vi.fn());
const usePlayer = vi.hoisted(() => vi.fn());
vi.mock("../../stores/appStore", () => ({ useApp }));
vi.mock("../../stores/playerStore", () => ({ usePlayer }));

import { QueuePanel } from "./QueuePanel";

const track: Track = {
  id: "ytmusic:seed",
  provider: "ytmusic",
  providerId: "seed",
  title: "Midnight Signals",
  artist: "Neon",
  album: "",
  durationMs: 200000,
  artworkUrl: "",
  externalUrl: "",
  audioUrl: "",
  playable: true,
  inLibrary: false,
  favorite: false,
  unavailable: false,
  note: "",
};

beforeEach(() => {
  vi.clearAllMocks();
  installMemoryStorage();
  resetQueuePrefsForTests();
  const appState = { openTrack: vi.fn(), setSidePanel: vi.fn() };
  const playerState = { queue: [track], index: 0, current: track };
  useApp.mockImplementation((selector: (value: typeof appState) => unknown) => selector(appState));
  usePlayer.mockImplementation((selector: (value: typeof playerState) => unknown) =>
    selector(playerState),
  );
});

describe("QueuePanel autoplay toggle", () => {
  it("shows the pill toggle on by default and persists turning it off", async () => {
    render(<QueuePanel />);
    const toggle = screen.getByRole("switch", { name: "Reproducción automática" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("Añade canciones similares cuando la cola termina.")).toBeInTheDocument();

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(JSON.parse(window.localStorage.getItem(QUEUE_PREFS_STORAGE_KEY) as string)).toEqual({
      autoplay: false,
    });
  });

  it("uses the shared resizable side panel shell", () => {
    render(<QueuePanel />);
    expect(
      screen.getByRole("separator", { name: "Cambiar el ancho del panel de la cola" }),
    ).toHaveAttribute("aria-valuenow", "400");
  });
});
