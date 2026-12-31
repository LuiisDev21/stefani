import type { CSSProperties } from "react";
import { House, Library, ListMusic, Search, Settings } from "lucide-react";
import { THEME_LABELS, themeVars, type AccentMode, type ThemeId } from "../../lib/theme";
import { MobileListRow } from "./MobileListRow";
import { MobileProgress } from "./MobileProgress";
import { MobileSurface } from "./MobileSurface";

export interface MobileThemePreviewProps {
  themeId: ThemeId;
  accentMode: AccentMode;
  coverAccent?: string | null;
}

/**
 * Non-interactive mobile miniature built with the real mobile primitives and
 * the theme's tokens. It is intentionally aria-hidden: the surrounding theme
 * card owns the accessible label and selection state.
 */
export function MobileThemePreview({ themeId, accentMode, coverAccent = null }: MobileThemePreviewProps) {
  const accent = accentMode === "cover" ? coverAccent : null;
  return (
    <div
      className="m-theme-preview"
      data-theme-preview={themeId}
      data-theme-preview-mode={accentMode}
      data-theme-preview-interactive="false"
      aria-hidden="true"
      style={themeVars(themeId, accent) as CSSProperties}
    >
      <div className="m-theme-preview-frame">
        <div className="m-theme-preview-head">
          <span className="m-theme-preview-title">{THEME_LABELS[themeId]}</span>
          <span className="m-theme-preview-dots" />
        </div>
        <MobileSurface variant="card" className="m-theme-preview-hero">
          <span className="m-theme-preview-art" />
          <span className="m-theme-preview-copy">
            <span className="m-theme-preview-kicker">Sonando ahora</span>
            <span className="m-theme-preview-track" />
            <span className="m-theme-preview-artist" />
          </span>
        </MobileSurface>
        <MobileListRow
          className="m-theme-preview-row"
          title="Biblioteca"
          subtitle="Tu música, sin conexión"
          leading={<span className="m-theme-preview-art m-theme-preview-art-sm" />}
        />
        <div className="m-theme-preview-mini">
          <span className="m-theme-preview-art m-theme-preview-art-xs" />
          <span className="m-theme-preview-mini-text">
            <span className="m-theme-preview-mini-line" />
            <MobileProgress value={42} label="Progreso de vista previa" className="m-theme-preview-progress" />
          </span>
        </div>
        <div className="m-theme-preview-tabs">
          <House size={12} aria-hidden="true" />
          <Search size={12} aria-hidden="true" />
          <Library size={12} aria-hidden="true" />
          <ListMusic size={12} aria-hidden="true" />
          <Settings size={12} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
