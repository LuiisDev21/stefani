import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ThemeGallery } from "./ThemeGallery";
import { useThemeStore } from "../../stores/themeStore";

afterEach(() => {
  cleanup();
  useThemeStore.setState({ themeId: "stefani", accentMode: "theme", coverAccent: null });
});

describe("ThemeGallery", () => {
  it("renders nine live mobile previews in mobile variant", () => {
    const { container } = render(<ThemeGallery variant="mobile" />);
    expect(container.querySelectorAll(".m-theme-preview")).toHaveLength(9);
    expect(screen.getAllByRole("button")).toHaveLength(9);
    expect(container.querySelectorAll("svg.theme-shot")).toHaveLength(0);
  });

  it("keeps the desktop thumbnail in the default variant", () => {
    const { container } = render(<ThemeGallery />);
    expect(container.querySelectorAll("svg.theme-shot")).toHaveLength(9);
    expect(container.querySelectorAll(".m-theme-preview")).toHaveLength(0);
  });

  it("reflects the active cover accent only in cover mode", () => {
    useThemeStore.setState({ themeId: "stefani", accentMode: "cover", coverAccent: "#00ff88" });
    const { container } = render(<ThemeGallery variant="mobile" />);
    const preview = container.querySelector('[data-theme-preview="stefani"]') as HTMLElement;
    expect(preview.style.getPropertyValue("--color-accent")).toBe("#00ff88");
  });
});
