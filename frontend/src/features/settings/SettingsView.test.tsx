import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../lib/api";
import type { Account, AppUpdate, Info, Settings } from "../../lib/types";
import { ACCENT_STORAGE_KEY, THEME_STORAGE_KEY, THEME_TOKENS } from "../../lib/theme";
import { LYRIC_PREFS_STORAGE_KEY, resetLyricPrefsForTests } from "../../lib/lyricPrefs";
import { useThemeStore } from "../../stores/themeStore";
import { installMemoryStorage } from "../../test/memoryStorage";

const useApp = vi.hoisted(() => Object.assign(vi.fn(), { setState: vi.fn() }));
const usePlayer = vi.hoisted(() => vi.fn());

vi.mock("../../stores/appStore", () => ({ useApp }));
vi.mock("../../stores/playerStore", () => ({ usePlayer }));
vi.mock("../../lib/api", () => ({
  api: {
    exportSettings: vi.fn(),
    importSettings: vi.fn(),
    settings: vi.fn(),
    trackOffset: vi.fn(),
    saveTrackOffset: vi.fn(),
  },
  errorMessage: (error: unknown) => (error instanceof Error ? error.message : String(error)),
}));
vi.mock("./AudioPanel", () => ({ AudioPanel: () => <div data-testid="audio-panel" /> }));

import { SettingsView } from "./SettingsView";

const settings: Settings = {
  llm: {
    provider: "",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    temperature: 0.7,
    timeoutSeconds: 30,
    maxRetries: 2,
    jsonMode: true,
  },
  features: { youtubeMusic: false },
  accent: "en-US",
  windowEffect: "solid",
  windowTransparency: 24,
  hasKey: false,
  keyStoreAvailable: true,
  configPath: "",
  keyStoreError: "",
};

const info: Info = {
  desktop: true,
  name: "Oscuro",
  tagline: "",
  version: "0.1.0",
  identifier: "stefani",
  dbPath: "",
  schema: 4,
  online: { enabled: true, available: true, playable: true, version: "2025.1", detail: "yt-dlp listo" },
};

const account: Account = {
  connected: false,
  name: "",
  email: "",
  avatar: "",
  playlists: 0,
  locked: false,
  connecting: false,
  expired: false,
};

const appUpdate: AppUpdate = {
  current: "0.1.0",
  latest: "0.1.0",
  available: false,
  ready: false,
  url: "",
  detail: "Al día",
  storeManaged: false,
};

function makeState(overrides: { account?: Account; info?: Info } = {}) {
  return {
    settings,
    info: overrides.info ?? info,
    appUpdate,
    appUpdateBusy: false,
    loadAppUpdate: vi.fn().mockResolvedValue(undefined),
    installAppUpdate: vi.fn().mockResolvedValue(undefined),
    saveSettings: vi.fn().mockResolvedValue(true),
    testLLM: vi.fn().mockResolvedValue(null),
    clearKey: vi.fn().mockResolvedValue(undefined),
    account: overrides.account ?? account,
    connectAccount: vi.fn().mockResolvedValue(undefined),
    refreshAccount: vi.fn().mockResolvedValue(undefined),
    loadAccount: vi.fn().mockResolvedValue(undefined),
    signOutAccount: vi.fn().mockResolvedValue(undefined),
    updateYtDlp: vi.fn().mockResolvedValue(undefined),
    loadLyrics: vi.fn().mockResolvedValue(undefined),
  };
}

let user: ReturnType<typeof userEvent.setup>;

function renderSettings(overrides?: { account?: Account; info?: Info }) {
  const state = makeState(overrides);
  useApp.mockImplementation((selector: (value: typeof state) => unknown) => selector(state));
  usePlayer.mockImplementation((selector: (value: { current: null }) => unknown) => selector({ current: null }));
  return render(<SettingsView />);
}

beforeEach(() => {
  // Radix focuses and scrolls the highlighted option; jsdom has no layout.
  for (const name of ["scrollIntoView", "hasPointerCapture", "releasePointerCapture", "setPointerCapture"]) {
    if (!(name in Element.prototype)) Object.defineProperty(Element.prototype, name, { configurable: true, value: () => false });
  }
  vi.clearAllMocks();
  vi.mocked(api.trackOffset).mockResolvedValue(0);
  vi.mocked(api.saveTrackOffset).mockResolvedValue(undefined);
  installMemoryStorage();
  resetLyricPrefsForTests();
  document.documentElement.removeAttribute("style");
  document.documentElement.removeAttribute("data-window-effect");
  useThemeStore.setState({ themeId: "stefani", accentMode: "theme", coverAccent: null });
  user = userEvent.setup();
});

describe("SettingsView", () => {
  it("explains that the Google account is unavailable on Android", async () => {
    renderSettings({ info: { ...info, desktop: false, platform: "android" } });
    await user.click(screen.getByRole("button", { name: "Cuenta" }));
    expect(screen.getByText(/todavía no está disponible en Android/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Conectar" })).not.toBeInTheDocument();
  });

  it("hides desktop window material settings on Android", async () => {
    renderSettings({ info: { ...info, desktop: false, platform: "android" } });
    await user.click(screen.getByRole("button", { name: "Apariencia" }));
    expect(screen.queryByText("Efecto de ventana")).not.toBeInTheDocument();
  });


  it("requires a fresh key when a saved key belongs to another host", async () => {
    const state = makeState();
    state.settings = { ...settings, hasKey: true };
    useApp.mockImplementation((selector: (value: typeof state) => unknown) => selector(state));
    usePlayer.mockImplementation((selector: (value: { current: null }) => unknown) => selector({ current: null }));
    render(<SettingsView />);
    await user.click(screen.getByRole("button", { name: "Proveedor de IA" }));
    await user.type(screen.getByLabelText("Clave guardada (escribe otra para reemplazarla)"), "old-draft");
    await user.click(screen.getByRole("button", { name: "Cerebras" }));
    expect(screen.getByLabelText("Clave del nuevo proveedor")).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "Guardar y probar conexión" }));
    expect(screen.getByRole("alert")).toHaveTextContent("No se reutilizará la clave guardada");
    expect(state.saveSettings).not.toHaveBeenCalled();
    expect(state.testLLM).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Clave del nuevo proveedor"), "cerebras-test-key");
    await user.click(screen.getByRole("button", { name: "Guardar y probar conexión" }));
    await waitFor(() => expect(state.saveSettings).toHaveBeenCalledWith(expect.objectContaining({
      apiKey: "cerebras-test-key",
      llm: expect.objectContaining({ provider: "cerebras", baseUrl: "https://api.cerebras.ai/v1", model: "gpt-oss-120b" }),
    })));
    expect(state.testLLM).toHaveBeenCalledOnce();
  });

  it("starts on Apariencia with the active nav button marked as the current page", () => {
    renderSettings();

    const appearance = screen.getByRole("button", { name: "Apariencia" });
    expect(appearance).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("heading", { name: "Apariencia" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeDisabled();
    expect(screen.queryByRole("heading", { name: "Proveedor de IA" })).not.toBeInTheDocument();
  });

  it("shows only Proveedor de IA when the search box matches it", async () => {
    renderSettings();

    await user.type(screen.getByRole("searchbox", { name: "Buscar ajustes" }), "clave");

    expect(screen.getByRole("button", { name: "Proveedor de IA" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("button", { name: "Cuenta" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Proveedor de IA" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Cuenta" })).not.toBeInTheDocument();
  });

  it("switches the visible section when a nav button is pressed", async () => {
    renderSettings();

    await user.click(screen.getByRole("button", { name: "Acerca de" }));

    const acerca = screen.getByRole("button", { name: "Acerca de" });
    expect(acerca).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("heading", { name: "Acerca de" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Cuenta" })).not.toBeInTheDocument();
  });

  it("explains that the session expired when the account reports it", async () => {
    renderSettings({ account: { ...account, expired: true } });
    await user.click(screen.getByRole("button", { name: "Cuenta" }));

    expect(screen.getByText("La sesión caducó. Vuelve a conectar tu cuenta.")).toBeInTheDocument();
  });

  it("explains a closed login window and gives the user a verification action", async () => {
    const user = userEvent.setup();
    renderSettings({ account: { ...account, loginIssue: "not_confirmed" } });
    await user.click(screen.getByRole("button", { name: "Cuenta" }));
    expect(screen.getByRole("status")).toHaveTextContent(/No se confirm. la sesi.n/);
    expect(screen.getByRole("button", { name: "Conectar" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Comprobar de nuevo" })).toBeEnabled();
  });

  it("locks the connect button while the sign-in session is being captured", async () => {
    renderSettings({ account: { ...account, locked: true, connecting: true } });
    await user.click(screen.getByRole("button", { name: "Cuenta" }));

    const busy = screen.getByRole("button", { name: "Inicié, estoy conectando" });
    expect(busy).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Listo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Conectar" })).not.toBeInTheDocument();
    expect(screen.getByText("Termina el inicio de sesión en la ventana")).toBeInTheDocument();
  });

  it("shows logout once the session connects", async () => {
    renderSettings({ account: { ...account, connected: true, name: "Luis", playlists: 2 } });
    await user.click(screen.getByRole("button", { name: "Cuenta" }));

    expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeInTheDocument();
  });

  it("keeps Audio to the audio controls: no online switch and no resolver status", async () => {
    renderSettings();

    await user.click(screen.getByRole("button", { name: "Audio" }));

    expect(screen.getByTestId("audio-panel")).toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: /YouTube Music/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/yt-dlp/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Actualizar" })).not.toBeInTheDocument();
  });

  it("shows the lyric section and persists its controls", async () => {
    renderSettings();

    await user.click(screen.getByRole("button", { name: "Letras" }));
    expect(screen.getByRole("heading", { name: "Letras" })).toBeInTheDocument();

    const slider = screen.getByRole("slider", { name: "Tamaño de la letra" });
    expect(slider).toHaveValue("100");
    expect(screen.getByTestId("lyric-scale-value")).toHaveTextContent("100%");

    fireEvent.change(slider, { target: { value: "115" } });
    expect(screen.getByTestId("lyric-scale-value")).toHaveTextContent("115%");
    expect(JSON.parse(window.localStorage.getItem(LYRIC_PREFS_STORAGE_KEY) as string).scale).toBe(115);

    const glow = screen.getByRole("switch", { name: "Brillo de la letra" });
    const animate = screen.getByRole("switch", { name: "Animación de karaoke" });
    expect(glow).toHaveAttribute("aria-checked", "true");
    expect(animate).toHaveAttribute("aria-checked", "true");

    await user.click(glow);
    expect(glow).toHaveAttribute("aria-checked", "false");
    expect(JSON.parse(window.localStorage.getItem(LYRIC_PREFS_STORAGE_KEY) as string)).toMatchObject({
      scale: 115,
      glow: false,
      animate: true,
    });

    await user.click(animate);
    expect(animate).toHaveAttribute("aria-checked", "false");
    expect(JSON.parse(window.localStorage.getItem(LYRIC_PREFS_STORAGE_KEY) as string).animate).toBe(false);
  });

  it("persists the translation language, weight and translation size from Letras", async () => {
    renderSettings();
    await user.click(screen.getByRole("button", { name: "Letras" }));

    const target = screen.getByRole("combobox", { name: "Idioma de la traducción" });
    expect(target).toHaveTextContent("Espa\u00f1ol");
    target.focus();
    await user.keyboard("{Enter}");
    expect(within(screen.getByRole("listbox")).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Español",
      "Inglés",
      "Francés",
      "Portugués",
      "Italiano",
      "Alemán",
      "Chino",
      "Japonés",
    ]);
    await user.click(screen.getByRole("option", { name: "Franc\u00e9s" }));
    expect(target).toHaveTextContent("Franc\u00e9s");

    const weight = screen.getByRole("slider", { name: "Grosor de la letra" });
    expect(weight).toHaveValue("500");
    fireEvent.change(weight, { target: { value: "700" } });
    expect(screen.getByTestId("lyric-weight-value")).toHaveTextContent("700");

    const translationScale = screen.getByRole("slider", { name: "Tamaño de la traducción" });
    expect(translationScale).toHaveValue("100");
    fireEvent.change(translationScale, { target: { value: "120" } });
    expect(screen.getByTestId("lyric-translation-scale-value")).toHaveTextContent("120%");

    expect(JSON.parse(window.localStorage.getItem(LYRIC_PREFS_STORAGE_KEY) as string)).toMatchObject({
      target: "fr",
      weight: 700,
      translationScale: 120,
    });
  });

  it("reorders the translation providers and persists the order", async () => {
    renderSettings();
    await user.click(screen.getByRole("button", { name: "Letras" }));

    const providers = () =>
      screen.getAllByTestId("lyric-provider").map((item) => item.textContent?.trim());
    expect(providers()).toEqual(["Unison", "Google Translate", "Google Dictionary"]);
    expect(screen.getByRole("button", { name: "Subir Unison" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bajar Google Dictionary" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Bajar Unison" }));
    expect(providers()).toEqual(["Google Translate", "Unison", "Google Dictionary"]);
    expect(
      JSON.parse(window.localStorage.getItem(LYRIC_PREFS_STORAGE_KEY) as string).providers,
    ).toEqual(["google", "unison", "chrome"]);

    await user.click(screen.getByRole("button", { name: "Subir Google Dictionary" }));
    expect(providers()).toEqual(["Google Translate", "Google Dictionary", "Unison"]);
    expect(
      JSON.parse(window.localStorage.getItem(LYRIC_PREFS_STORAGE_KEY) as string).providers,
    ).toEqual(["google", "chrome", "unison"]);
  });

  it("moves pronunciation and translation into Letras and leaves the offset for the playing track", async () => {
    renderSettings();
    await user.click(screen.getByRole("button", { name: "Letras" }));

    const pronunciation = screen.getByRole("switch", { name: "Mostrar pronunciación" });
    const translation = screen.getByRole("switch", { name: "Mostrar traducción" });
    expect(pronunciation).toHaveAttribute("aria-checked", "true");
    expect(translation).toHaveAttribute("aria-checked", "true");

    await user.click(translation);
    expect(translation).toHaveAttribute("aria-checked", "false");
    expect(JSON.parse(window.localStorage.getItem(LYRIC_PREFS_STORAGE_KEY) as string)).toMatchObject({
      pronunciation: true,
      translation: false,
    });

    expect(screen.getByText("Reproduce una canción para ajustar su desfase.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buscar de nuevo" })).toBeDisabled();
  });

  it("adjusts the lyric offset of the current track from Letras", async () => {
    vi.mocked(api.trackOffset).mockResolvedValue(0);
    vi.mocked(api.saveTrackOffset).mockResolvedValue(undefined);
    const state = makeState();
    useApp.mockImplementation((selector: (value: typeof state) => unknown) => selector(state));
    usePlayer.mockImplementation((selector: (value: { current: { id: string; title: string } }) => unknown) =>
      selector({ current: { id: "track-1", title: "Paper Boats" } }),
    );
    render(<SettingsView />);

    await user.click(screen.getByRole("button", { name: "Letras" }));
    expect(screen.getByText(/Solo para Paper Boats/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Adelantar la letra 100 milisegundos" }));
    expect(await screen.findByTestId("lyric-offset-value")).toHaveTextContent("100 ms");
    expect(api.saveTrackOffset).toHaveBeenCalledWith("track-1", 100);
  });

  it("switches theme tokens and accent mode from Apariencia", async () => {
    renderSettings();

    await user.click(screen.getByRole("button", { name: "Apariencia" }));
    expect(screen.getByRole("heading", { name: "Apariencia" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Oscuro" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Claro" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Del tema" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "De la portada" })).toHaveAttribute("aria-pressed", "false");

    await user.click(screen.getByRole("button", { name: "Claro" }));
    expect(screen.getByRole("button", { name: "Claro" })).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("papel");
    expect(document.documentElement.style.getPropertyValue("--color-bg")).toBe(THEME_TOKENS.papel["--color-bg"]);

    await user.click(screen.getByRole("button", { name: "De la portada" }));
    expect(screen.getByRole("button", { name: "De la portada" })).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("cover");
  });

  it("applies Apple from Apariencia without changing the accent mode", async () => {
    renderSettings();

    await user.click(screen.getByRole("button", { name: "Apariencia" }));
    await user.click(screen.getByRole("button", { name: "Apple" }));

    expect(screen.getByRole("button", { name: "Apple" })).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("apple");
    expect(document.documentElement.style.getPropertyValue("--color-bg")).toBe(THEME_TOKENS.apple["--color-bg"]);
    expect(screen.getByRole("button", { name: "Del tema" })).toHaveAttribute("aria-pressed", "true");
  });

  it("previews and persists the window effect from Apariencia", async () => {
    const state = makeState();
    useApp.mockImplementation((selector: (value: typeof state) => unknown) => selector(state));
    usePlayer.mockImplementation((selector: (value: { current: null }) => unknown) => selector({ current: null }));
    render(<SettingsView />);

    await user.click(screen.getByRole("button", { name: "Apariencia" }));
    expect(screen.getByRole("button", { name: "Sólida" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Mica" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Acrílico" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Transparente" })).toBeInTheDocument();
    expect(screen.getByText(/al reiniciar/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Mica" }));
    expect(screen.getByRole("button", { name: "Mica" })).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.getAttribute("data-window-effect")).toBe("mica");

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(state.saveSettings).toHaveBeenCalledTimes(1));
    expect(state.saveSettings.mock.calls[0][0]).toMatchObject({ windowEffect: "mica" });
  });

  it("exports settings as a JSON download", async () => {
    const raw = '{"app":"stefani-settings","version":1}';
    vi.mocked(api.exportSettings).mockResolvedValue(raw);
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    let blob: Blob | undefined;
    const createObjectURL = vi.fn((value: Blob) => {
      blob = value;
      return "blob:stefani-ajustes";
    });
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
    let downloaded = "";
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloaded = this.download;
      });
    try {
      renderSettings();
      await user.click(screen.getByRole("button", { name: "Acerca de" }));
      await user.click(screen.getByRole("button", { name: "Exportar ajustes" }));

      await waitFor(() => expect(api.exportSettings).toHaveBeenCalledTimes(1));
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(downloaded).toBe("stefani-ajustes.json");
      expect(blob?.type).toBe("application/json");
      const exported = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        if (blob) reader.readAsText(blob);
        else reject(new Error("no blob"));
      });
      expect(exported).toBe(raw);
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:stefani-ajustes");
      expect(screen.getByRole("status")).toHaveTextContent("Ajustes exportados.");
    } finally {
      clickSpy.mockRestore();
      Object.defineProperty(URL, "createObjectURL", { configurable: true, value: originalCreate });
      Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: originalRevoke });
    }
  });

  it("imports settings from a file, reloads them and reports success", async () => {
    const contents = '{"app":"stefani-settings","version":1}';
    const imported: Settings = {
      ...settings,
      llm: { ...settings.llm, model: "deepseek-chat" },
      accent: "en-GB",
    };
    vi.mocked(api.importSettings).mockResolvedValue(imported);
    vi.mocked(api.settings).mockResolvedValue(imported);

    const { container } = renderSettings();
    await user.click(screen.getByRole("button", { name: "Acerca de" }));
    const file = new File([contents], "stefani-ajustes.json", { type: "application/json" });
    if (typeof file.text !== "function") {
      Object.defineProperty(file, "text", { value: () => Promise.resolve(contents) });
    }
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).not.toBeNull();

    await user.upload(input, file);

    await waitFor(() => expect(api.importSettings).toHaveBeenCalledWith(contents));
    expect(api.settings).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("status")).toHaveTextContent("Ajustes importados.");
  });

  it("shows the error when importing settings fails and disables the buttons while busy", async () => {
    let reject!: (error: Error) => void;
    vi.mocked(api.importSettings).mockReturnValue(
      new Promise<Settings>((_, fail) => {
        reject = fail;
      }),
    );
    vi.mocked(api.settings).mockResolvedValue(settings);

    const { container } = renderSettings();
    await user.click(screen.getByRole("button", { name: "Acerca de" }));
    const file = new File(["{}"], "roto.json", { type: "application/json" });
    if (typeof file.text !== "function") {
      Object.defineProperty(file, "text", { value: () => Promise.resolve("{}") });
    }
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    await user.upload(input, file);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Exportar ajustes" })).toBeDisabled(),
    );
    expect(screen.getByRole("button", { name: "Importar ajustes" })).toBeDisabled();

    reject(new Error("el archivo no es un JSON válido"));

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("el archivo no es un JSON válido"),
    );
    expect(api.settings).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Exportar ajustes" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Importar ajustes" })).toBeEnabled();
  });
});
