import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Account, AppUpdate, Info, Settings } from "../../lib/types";
import { ACCENT_STORAGE_KEY, THEME_STORAGE_KEY, THEME_TOKENS } from "../../lib/theme";
import { LYRIC_PREFS_STORAGE_KEY, resetLyricPrefsForTests } from "../../lib/lyricPrefs";
import { useThemeStore } from "../../stores/themeStore";
import { installMemoryStorage } from "../../test/memoryStorage";

const useApp = vi.hoisted(() => vi.fn());

vi.mock("../../stores/appStore", () => ({ useApp }));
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
  hasKey: false,
  keyStoreAvailable: true,
  configPath: "",
  keyStoreError: "",
};

const info: Info = {
  desktop: true,
  name: "STEFANI",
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
    finishAccount: vi.fn().mockResolvedValue(undefined),
    loadAccount: vi.fn().mockResolvedValue(undefined),
    signOutAccount: vi.fn().mockResolvedValue(undefined),
    updateYtDlp: vi.fn().mockResolvedValue(undefined),
  };
}

let user: ReturnType<typeof userEvent.setup>;

function renderSettings(overrides?: { account?: Account; info?: Info }) {
  const state = makeState(overrides);
  useApp.mockImplementation((selector: (value: typeof state) => unknown) => selector(state));
  return render(<SettingsView />);
}

beforeEach(() => {
  vi.clearAllMocks();
  installMemoryStorage();
  resetLyricPrefsForTests();
  document.documentElement.removeAttribute("style");
  useThemeStore.setState({ themeId: "stefani", accentMode: "theme", coverAccent: null });
  user = userEvent.setup();
});

describe("SettingsView", () => {
  it("starts on Cuenta with the active nav button marked as the current page", () => {
    renderSettings();

    const cuenta = screen.getByRole("button", { name: "Cuenta" });
    expect(cuenta).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("heading", { name: "Cuenta" })).toBeInTheDocument();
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

  it("explains that the session expired when the account reports it", () => {
    renderSettings({ account: { ...account, expired: true } });

    expect(screen.getByText("La sesión caducó. Vuelve a conectar tu cuenta.")).toBeInTheDocument();
  });

  it("reports online music as playable through the fast path", async () => {
    renderSettings({
      info: {
        ...info,
        online: { ...info.online, available: false, playable: true, detail: "InnerTube listo" },
      },
    });

    await user.click(screen.getByRole("button", { name: "Música en línea" }));

    expect(screen.getByText("InnerTube listo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actualizar" })).toBeInTheDocument();
    expect(screen.queryByText("yt-dlp no está disponible")).not.toBeInTheDocument();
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

  it("switches theme tokens and accent mode from Apariencia", async () => {
    renderSettings();

    await user.click(screen.getByRole("button", { name: "Apariencia" }));
    expect(screen.getByRole("heading", { name: "Apariencia" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "STEFANI" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Papel" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Del tema" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "De la portada" })).toHaveAttribute("aria-pressed", "false");

    await user.click(screen.getByRole("button", { name: "Papel" }));
    expect(screen.getByRole("button", { name: "Papel" })).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("papel");
    expect(document.documentElement.style.getPropertyValue("--color-bg")).toBe(THEME_TOKENS.papel["--color-bg"]);

    await user.click(screen.getByRole("button", { name: "De la portada" }));
    expect(screen.getByRole("button", { name: "De la portada" })).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("cover");
  });
});
