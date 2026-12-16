import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../lib/api";
import type { Track, TrackAbout } from "../../lib/types";
import { AboutView } from "./AboutView";

vi.mock("../../lib/api", () => ({
  api: {
    aboutTrack: vi.fn(),
    openExternal: vi.fn(),
  },
}));

const aboutTrack = vi.mocked(api.aboutTrack);
const openExternal = vi.mocked(api.openExternal);

const track: Track = {
  id: "t1",
  provider: "local",
  providerId: "t1",
  title: "Angels",
  artist: "Robbie Williams",
  album: "Life thru a Lens",
  durationMs: 263_000,
  artworkUrl: "",
  externalUrl: "",
  audioUrl: "",
  playable: true,
  inLibrary: false,
  favorite: false,
  unavailable: false,
  note: "",
};

const generated: TrackAbout = {
  trackId: "t1",
  available: true,
  summary: "Angels convirtió a Robbie Williams en estrella.",
  sections: [
    { kind: "origin", title: "Cómo nació", text: "La escribieron en unos 25 minutos.", sources: ["wiki-es"] },
    { kind: "trivia", title: "Dato curioso", text: "En 2005 la votaron para los funerales.", sources: ["wiki-es"] },
  ],
  facts: [{ label: "Reino Unido", value: "n.º 4" }],
  sources: [
    { id: "wiki-es", title: "Wikipedia (es)", url: "https://es.wikipedia.org/wiki/Angels", license: "CC BY-SA 4.0" },
  ],
  excerpt: "«Angels» es una power ballad.",
  excerptUrl: "https://es.wikipedia.org/wiki/Angels",
  generated: true,
  needsSetup: false,
  notice: "",
  updatedAt: 1,
  searchUrl: "https://es.wikipedia.org/w/index.php?search=Angels",
  artist: { name: "Robbie Williams", extract: "Cantante británico.", url: "https://es.wikipedia.org/wiki/Robbie_Williams" },
};

let user: ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  vi.clearAllMocks();
  user = userEvent.setup();
  openExternal.mockResolvedValue(undefined);
});

describe("AboutView", () => {
  it("shows the blocks, the facts and the citation of each block", async () => {
    aboutTrack.mockResolvedValue(generated);
    render(<AboutView track={track} />);

    expect(await screen.findByText("Angels convirtió a Robbie Williams en estrella.")).toBeInTheDocument();
    expect(screen.getByText("Cómo nació")).toBeInTheDocument();
    expect(screen.getByText("Dato curioso")).toBeInTheDocument();
    expect(screen.getByText(/n.º 4/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Wikipedia (es)" }).length).toBeGreaterThan(0);
    expect(screen.getByText("Robbie Williams")).toBeInTheDocument();
    expect(aboutTrack).toHaveBeenCalledWith("t1", false);
  });

  it("opens a cited source in the system browser", async () => {
    aboutTrack.mockResolvedValue(generated);
    render(<AboutView track={track} />);
    const [firstSource] = await screen.findAllByRole("button", { name: "Wikipedia (es)" });

    await user.click(firstSource);
    expect(openExternal).toHaveBeenCalledWith("https://es.wikipedia.org/wiki/Angels");
  });

  it("asks for a refresh when Actualizar is pressed", async () => {
    aboutTrack.mockResolvedValue(generated);
    render(<AboutView track={track} />);
    await screen.findByText("Angels convirtió a Robbie Williams en estrella.");

    await user.click(screen.getByRole("button", { name: "Actualizar" }));
    await waitFor(() => expect(aboutTrack).toHaveBeenLastCalledWith("t1", true));
  });

  it("falls back to the source text when there is no summary", async () => {
    aboutTrack.mockResolvedValue({
      ...generated,
      generated: false,
      summary: "",
      sections: [],
      facts: [],
      notice: "Configura un proveedor de IA en Ajustes para leer un resumen en español.",
    });
    render(<AboutView track={track} />);

    expect(await screen.findByText("«Angels» es una power ballad.")).toBeInTheDocument();
    expect(screen.getByText(/Configura un proveedor de IA/)).toBeInTheDocument();
    expect(screen.queryByText("Cómo nació")).not.toBeInTheDocument();
  });

  it("says so when there are no sources and offers a manual search", async () => {
    aboutTrack.mockResolvedValue({
      ...generated,
      available: false,
      generated: false,
      summary: "",
      sections: [],
      facts: [],
      sources: [],
      excerpt: "",
      artist: null,
      notice: "No encontré fuentes verificadas para esta canción.",
    });
    render(<AboutView track={track} />);

    expect(await screen.findByText("Sin fuentes verificadas")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Buscar en Wikipedia" }));
    expect(openExternal).toHaveBeenCalledWith("https://es.wikipedia.org/w/index.php?search=Angels");
  });

  it("offers a retry when the lookup fails", async () => {
    aboutTrack.mockRejectedValueOnce(new Error("offline"));
    render(<AboutView track={track} />);

    expect(await screen.findByText(/No se pudo consultar la fuente/)).toBeInTheDocument();
    aboutTrack.mockResolvedValue(generated);
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Angels convirtió a Robbie Williams en estrella.")).toBeInTheDocument();
  });

  it("asks for a song when there is nothing playing", () => {
    render(<AboutView track={null} />);
    expect(screen.getByText(/Reproduce una canción/)).toBeInTheDocument();
    expect(aboutTrack).not.toHaveBeenCalled();
  });
});
