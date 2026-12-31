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
});
