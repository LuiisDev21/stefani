import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MobileSettingsView } from "./MobileSettingsView";
import { useApp } from "../../stores/appStore";
import { useThemeStore } from "../../stores/themeStore";

vi.mock("../settings/ThemeGallery", () => ({
  ThemeGallery: ({ variant }: { variant?: string }) => (
    <div data-testid="theme-gallery" data-variant={variant ?? "desktop"} />
  ),
}));
vi.mock("../settings/DownloadSettingsSection", () => ({ DownloadSettingsSection: () => <div>downloads-section</div> }));
vi.mock("../settings/LyricSettingsSection", () => ({ LyricSettingsSection: () => <div>lyrics-section</div> }));
vi.mock("../settings/LyricSourcesSection", () => ({ LyricSourcesSection: () => <div>sources-section</div> }));
vi.mock("../settings/AudioPanel", () => ({ AudioPanel: () => <div data-testid="audio-panel" /> }));

const settings = {
  llm: { provider: "", baseUrl: "", model: "" },
  features: { youtubeMusic: true },
  accent: "en-US",
  windowEffect: "solid",
  windowTransparency: 24,
  hasKey: false,
};

afterEach(() => {
  cleanup();
  useThemeStore.setState({ themeId: "stefani", accentMode: "theme", coverAccent: null });
});

Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), configurable: true });

describe("MobileSettingsView", () => {
  it("shows the native hub and opens Appearance with mobile theme previews", () => {
    useApp.setState({
      settings,
      info: { version: "1.0.76", tagline: "STEFANI" },
      saveSettings: vi.fn(async () => true),
      testLLM: vi.fn(),
      clearKey: vi.fn(),
    } as never);
    render(<MobileSettingsView />);
    expect(screen.getByRole("heading", { name: "Ajustes" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Apariencia/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Apariencia/ }));
    expect(screen.getByRole("heading", { name: "Apariencia" })).toBeInTheDocument();
    expect(screen.getByTestId("theme-gallery")).toHaveAttribute("data-variant", "mobile");
    expect(screen.getByRole("button", { name: "Volver a ajustes" })).toBeInTheDocument();
  });

  it("returns to the hub from a detail screen", () => {
    useApp.setState({ settings, info: { version: "1.0.76" } } as never);
    render(<MobileSettingsView />);
    fireEvent.click(screen.getByRole("button", { name: /^Apariencia/ }));
    fireEvent.click(screen.getByRole("button", { name: "Volver a ajustes" }));
    expect(screen.getByRole("heading", { name: "Ajustes" })).toBeInTheDocument();
  });

  it("opens the mobile audio section with the shared AudioPanel", () => {
    useApp.setState({ settings, info: { version: "1.0.76" }, account: null } as never);
    render(<MobileSettingsView />);
    fireEvent.click(screen.getByRole("button", { name: /^Audio/ }));
    expect(screen.getByRole("heading", { name: "Audio" })).toBeInTheDocument();
    expect(screen.getByTestId("audio-panel")).toBeInTheDocument();
  });

  it("shows optional account copy and blocked issue in the mobile account section", () => {
    const connectAccount = vi.fn();
    useApp.setState({
      settings,
      info: { version: "1.0.76" },
      account: null,
      accountPlaylists: [],
      connectAccount,
      signOutAccount: vi.fn(),
      refreshAccount: vi.fn(),
      importAccountPlaylist: vi.fn(),
    } as never);
    const { rerender } = render(<MobileSettingsView />);
    fireEvent.click(screen.getByRole("button", { name: /^Cuenta/ }));
    expect(screen.getByText(/Opcional\. Conéctala/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Conectar" }));
    expect(connectAccount).toHaveBeenCalled();
    useApp.setState({
      account: {
        connected: false, name: "", email: "", avatar: "", playlists: 0,
        locked: false, connecting: false, expired: false, loginIssue: "blocked",
      },
    } as never);
    rerender(<MobileSettingsView />);
    expect(screen.getByRole("status")).toHaveTextContent("Google no permite iniciar sesión");
  });

  it("shows connected account details and imports a playlist", () => {
    const importAccountPlaylist = vi.fn();
    const signOutAccount = vi.fn();
    useApp.setState({
      settings,
      info: { version: "1.0.76" },
      account: {
        connected: true, name: "Luis", email: "luis@example.com", avatar: "https://example.test/avatar.png",
        playlists: 1, locked: false, connecting: false, expired: false,
      },
      accountPlaylists: [{ id: "pl-1", title: "Mis favoritas", subtitle: "12 canciones", cover: "" }],
      connectAccount: vi.fn(),
      signOutAccount,
      refreshAccount: vi.fn(),
      importAccountPlaylist,
    } as never);
    render(<MobileSettingsView />);
    fireEvent.click(screen.getByRole("button", { name: /^Cuenta/ }));
    expect(screen.getByText("Luis")).toBeInTheDocument();
    expect(screen.getByText(/luis@example\.com · 1 playlists/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Importar" }));
    expect(importAccountPlaylist).toHaveBeenCalledWith("pl-1", "Mis favoritas");
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    expect(signOutAccount).toHaveBeenCalled();
  });

  it("shows connecting, cancelled, expired and not-confirmed account states", () => {
    const refreshAccount = vi.fn();
    useApp.setState({
      settings,
      info: { version: "1.0.76" },
      account: { connected: false, name: "", email: "", avatar: "", playlists: 0, locked: false, connecting: true, expired: false },
      accountPlaylists: [],
      connectAccount: vi.fn(),
      signOutAccount: vi.fn(),
      refreshAccount,
      importAccountPlaylist: vi.fn(),
    } as never);
    const { rerender } = render(<MobileSettingsView />);
    fireEvent.click(screen.getByRole("button", { name: /^Cuenta/ }));
    expect(screen.getByRole("button", { name: "Conectando…" })).toBeDisabled();

    useApp.setState({ account: { connected: false, name: "", email: "", avatar: "", playlists: 0, locked: false, connecting: false, expired: false, loginIssue: "cancelled" } } as never);
    rerender(<MobileSettingsView />);
    expect(screen.getByText("No se completó el inicio de sesión. Puedes intentarlo de nuevo.")).toBeInTheDocument();

    useApp.setState({ account: { connected: false, name: "", email: "", avatar: "", playlists: 0, locked: false, connecting: false, expired: true } } as never);
    rerender(<MobileSettingsView />);
    expect(screen.getByText("La sesión caducó. Vuelve a conectar tu cuenta.")).toBeInTheDocument();

    useApp.setState({ account: { connected: false, name: "", email: "", avatar: "", playlists: 0, locked: false, connecting: false, expired: false, loginIssue: "not_confirmed" } } as never);
    rerender(<MobileSettingsView />);
    fireEvent.click(screen.getByRole("button", { name: "Comprobar de nuevo" }));
    expect(refreshAccount).toHaveBeenCalled();
  });
});
