import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../lib/api";
import type { Track, TrackAbout } from "../../lib/types";
import { AboutView, clearAboutSnapshots } from "./AboutView";

vi.mock("../../lib/api", () => ({
  api: {
    aboutSource: vi.fn(),
    aboutTrack: vi.fn(),
    openExternal: vi.fn(),
  },
}));

const aboutSource = vi.mocked(api.aboutSource);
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

const excerpt = "«Angels» es una power ballad.";

const generated: TrackAbout = {
  trackId: "t1",
  subject: "song",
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
  excerpt,
  excerptUrl: "https://es.wikipedia.org/wiki/Angels",
  generated: true,
  needsSetup: false,
  notice: "",
  updatedAt: 1,
  searchUrl: "https://es.wikipedia.org/w/index.php?search=Angels",
  artist: {
    name: "Robbie Williams",
    extract: "Cantante británico.",
    image: "https://upload.wikimedia.org/robbie.jpg",
    url: "https://es.wikipedia.org/wiki/Robbie_Williams",
  },
  photos: [
    {
      url: "https://upload.wikimedia.org/robbie-1.jpg",
      page: "https://commons.wikimedia.org/wiki/File:Robbie_1.jpg",
      title: "Robbie Williams en directo",
      license: "CC BY-SA 4.0",
      author: "Fotógrafo",
    },
    {
      url: "https://upload.wikimedia.org/robbie-2.jpg",
      page: "https://commons.wikimedia.org/wiki/File:Robbie_2.jpg",
      title: "Robbie Williams en 2007",
      license: "CC BY 2.0",
      author: "Otro",
    },
  ],
};

// What AboutSource answers when the material is in and the model has not
// written yet: nothing generated and no notice, which is the pending signal.
const sourceOnly: TrackAbout = {
  ...generated,
  generated: false,
  summary: "",
  sections: [],
  facts: [],
  notice: "",
  updatedAt: 0,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

let user: ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  vi.resetAllMocks();
  clearAboutSnapshots();
  user = userEvent.setup();
  openExternal.mockResolvedValue(undefined);
});

describe("AboutView", () => {
  it("shows the blocks, the facts and the citation of each block", async () => {
    aboutSource.mockResolvedValue(generated);
    render(<AboutView track={track} />);

    expect(await screen.findByText("Angels convirtió a Robbie Williams en estrella.")).toBeInTheDocument();
    expect(screen.getByText("Cómo nació")).toBeInTheDocument();
    expect(screen.getByText("Dato curioso")).toBeInTheDocument();
    expect(screen.getByText(/n.º 4/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Wikipedia (es)" }).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Robbie Williams").length).toBeGreaterThan(0);
    expect(aboutSource).toHaveBeenCalledWith("t1", false);
    expect(aboutTrack).not.toHaveBeenCalled();
  });

  it("says when the text is about the artist because the song has no article", async () => {
    aboutSource.mockResolvedValue({ ...generated, subject: "artist" });
    render(<AboutView track={track} />);

    expect(
      await screen.findByRole("heading", { name: "Sobre el artista" }),
    ).toBeInTheDocument();
  });

  it("opens a cited source in the system browser", async () => {
    aboutSource.mockResolvedValue(generated);
    render(<AboutView track={track} />);
    const [firstSource] = await screen.findAllByRole("button", { name: "Wikipedia (es)" });

    await user.click(firstSource);
    expect(openExternal).toHaveBeenCalledWith("https://es.wikipedia.org/wiki/Angels");
  });

  it("asks for a refresh when Actualizar is pressed", async () => {
    aboutSource.mockResolvedValue(generated);
    aboutTrack.mockResolvedValue(generated);
    render(<AboutView track={track} />);
    await screen.findByText("Angels convirtió a Robbie Williams en estrella.");

    await user.click(screen.getByRole("button", { name: "Actualizar" }));
    await waitFor(() => expect(aboutTrack).toHaveBeenLastCalledWith("t1", true));
  });

  it("shows the artist photo and the Wikimedia photo gallery", async () => {
    aboutSource.mockResolvedValue(generated);
    render(<AboutView track={track} />);

    await user.click(await screen.findByText("Fuentes, créditos y más contexto"));
    expect(await screen.findByAltText("Foto de Robbie Williams")).toHaveAttribute(
      "src",
      "https://upload.wikimedia.org/robbie.jpg",
    );
    expect(screen.getByTestId("about-photos")).toBeInTheDocument();
    expect(screen.getByAltText("Robbie Williams en directo")).toHaveAttribute(
      "src",
      "https://upload.wikimedia.org/robbie-1.jpg",
    );
    expect(screen.getByText(/Fotos: Wikimedia Commons/)).toBeInTheDocument();

    await user.click(screen.getByAltText("Robbie Williams en directo"));
    expect(openExternal).toHaveBeenCalledWith("https://commons.wikimedia.org/wiki/File:Robbie_1.jpg");
  });

  it("paints the source first and swaps in the summary when the model answers", async () => {
    aboutSource.mockResolvedValue(sourceOnly);
    const waiting = deferred<TrackAbout>();
    aboutTrack.mockReturnValue(waiting.promise);
    render(<AboutView track={track} />);

    expect(await screen.findByText(excerpt)).toBeInTheDocument();
    expect(screen.getByText("Redactando el resumen con IA…")).toBeInTheDocument();
    expect(aboutTrack).toHaveBeenCalledWith("t1", false);

    await act(async () => {
      waiting.resolve(generated);
      await waiting.promise;
    });
    expect(await screen.findByText("Angels convirtió a Robbie Williams en estrella.")).toBeInTheDocument();
    expect(screen.queryByText("Redactando el resumen con IA…")).not.toBeInTheDocument();
  });

  it("keeps the source text when the model call fails", async () => {
    aboutSource.mockResolvedValue(sourceOnly);
    aboutTrack.mockRejectedValueOnce(new Error("model down"));
    render(<AboutView track={track} />);

    expect(await screen.findByText(excerpt)).toBeInTheDocument();
    expect(await screen.findByText(/No se pudo generar el resumen con IA/)).toBeInTheDocument();
    expect(screen.queryByText("Redactando el resumen con IA…")).not.toBeInTheDocument();
  });

  it("falls back to the source text when there is no provider", async () => {
    aboutSource.mockResolvedValue({
      ...sourceOnly,
      notice: "Configura un proveedor de IA en Ajustes para leer un resumen en español.",
    });
    render(<AboutView track={track} />);

    expect(await screen.findByText(excerpt)).toBeInTheDocument();
    expect(screen.getByText(/Configura un proveedor de IA/)).toBeInTheDocument();
    expect(aboutTrack).not.toHaveBeenCalled();
    expect(screen.queryByText("Cómo nació")).not.toBeInTheDocument();
  });

  it("says so when there are no sources and offers a manual search", async () => {
    aboutSource.mockResolvedValue({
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
    expect(aboutTrack).not.toHaveBeenCalled();
  });

  it("offers a retry when the lookup fails", async () => {
    aboutSource.mockRejectedValueOnce(new Error("offline"));
    render(<AboutView track={track} />);

    expect(await screen.findByText(/No se pudo consultar la fuente/)).toBeInTheDocument();
    aboutTrack.mockResolvedValue(generated);
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Angels convirtió a Robbie Williams en estrella.")).toBeInTheDocument();
    expect(aboutTrack).toHaveBeenLastCalledWith("t1", true);
  });


  it("shows the sleeve immediately and loads optional details without a provider", async () => {
    const lead = deferred<TrackAbout>();
    const details = deferred<TrackAbout>();
    aboutSource.mockReturnValue(lead.promise);
    aboutTrack.mockReturnValue(details.promise);
    render(<AboutView track={track} />);
    expect(screen.getByRole("heading", { name: "Angels" })).toBeVisible();
    expect(screen.getByText("Life thru a Lens")).toBeVisible();
    expect(screen.getByRole("status", { name: "Buscando fuentes" })).toBeVisible();
    await act(async () => lead.resolve({ ...sourceOnly, detailsPending: true, needsSetup: true, photos: [] }));
    expect(await screen.findByText(excerpt)).toBeVisible();
    expect(aboutTrack).toHaveBeenCalledWith("t1", false);
    await act(async () => details.resolve({ ...sourceOnly, needsSetup: true, notice: "Sin IA" }));
    expect(await screen.findByText("Sin IA")).toBeVisible();
  });

  it("keeps the last result visible when reopened but never carries it to a different track", async () => {
    aboutSource.mockResolvedValue(generated);
    const first = render(<AboutView track={track} />);
    await screen.findByText(generated.summary);
    first.unmount();
    aboutSource.mockReturnValue(deferred<TrackAbout>().promise);
    const second = render(<AboutView track={track} />);
    expect(screen.getByText(generated.summary)).toBeVisible();
    second.rerender(<AboutView track={{ ...track, id: "t2", title: "Feel" }} />);
    expect(screen.getByRole("heading", { name: "Feel" })).toBeVisible();
    expect(screen.queryByText(generated.summary)).not.toBeInTheDocument();
  });

  it("asks for a song when there is nothing playing", () => {
    render(<AboutView track={null} />);
    expect(screen.getByText(/Reproduce una canción/)).toBeInTheDocument();
    expect(aboutSource).not.toHaveBeenCalled();
  });
});
