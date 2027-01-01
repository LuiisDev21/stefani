import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { MobileThemePreview } from "./MobileThemePreview";
import { THEME_IDS } from "../../lib/theme";

describe("MobileThemePreview", () => {
  it("renders a live, non-interactive miniature for all nine themes", () => {
    const { container } = render(
      <>
        {THEME_IDS.map((themeId) => (
          <MobileThemePreview key={themeId} themeId={themeId} accentMode="theme" />
        ))}
      </>,
    );
    const previews = container.querySelectorAll(".m-theme-preview");
    expect(previews).toHaveLength(9);
    for (const preview of previews) {
      expect(preview).toHaveAttribute("aria-hidden", "true");
      expect(preview).toHaveAttribute("data-theme-preview-interactive", "false");
    }
    expect(container.querySelector('[data-theme-preview="papel"]')).toBeTruthy();
    expect(container.querySelector('[data-theme-preview="paradise"]')).toBeTruthy();
    expect(container.querySelector('[data-theme-preview="apple"]')).toBeNull();
  });

  it("uses the theme accent unless cover mode supplies a valid accent", () => {
    const { container, rerender } = render(
      <MobileThemePreview themeId="stefani" accentMode="theme" coverAccent="#ff0000" />,
    );
    expect((container.querySelector(".m-theme-preview") as HTMLElement).style.getPropertyValue("--color-accent")).toBe("#ffffff");
    rerender(<MobileThemePreview themeId="stefani" accentMode="cover" coverAccent="#ff0000" />);
    expect((container.querySelector(".m-theme-preview") as HTMLElement).style.getPropertyValue("--color-accent")).toBe("#ff0000");
  });
});
