import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
    expect(container.querySelector('[data-theme-card="apple"]')).toBeNull();
  });

  it("keeps the desktop thumbnail in the default variant and adds Apple in the normal section", () => {
    const { container } = render(<ThemeGallery />);
    expect(container.querySelectorAll("svg.theme-shot")).toHaveLength(10);
    expect(container.querySelectorAll(".m-theme-preview")).toHaveLength(0);
    const standard = container.querySelector('[role="group"][aria-label="Tema"]');
    const apple = container.querySelector('[data-theme-card="apple"]') as HTMLElement;
    expect(apple).toBeTruthy();
    expect(apple.closest('[role="group"]')).toBe(standard);
    expect(apple).toHaveAttribute("aria-label", "Apple");
  });

  it("applies Apple from its desktop card and renders it with its own tokens", () => {
    const { container } = render(<ThemeGallery />);
    const apple = container.querySelector('[data-theme-card="apple"]') as HTMLElement;
    fireEvent.click(apple);
    expect(useThemeStore.getState().themeId).toBe("apple");
    expect(apple).toHaveAttribute("aria-pressed", "true");
    const preview = apple.querySelector("svg.theme-shot") as SVGElement;
    expect(preview.style.getPropertyValue("--color-bg")).toBe("#0f0f10");
    expect(preview.style.getPropertyValue("--color-accent")).toBe("#ffffff");
  });

  it("reflects the active cover accent only in cover mode", () => {
    useThemeStore.setState({ themeId: "stefani", accentMode: "cover", coverAccent: "#00ff88" });
    const { container } = render(<ThemeGallery variant="mobile" />);
    const preview = container.querySelector('[data-theme-preview="stefani"]') as HTMLElement;
    expect(preview.style.getPropertyValue("--color-accent")).toBe("#00ff88");
  });
});
