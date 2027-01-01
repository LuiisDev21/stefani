import { Check } from "lucide-react";
import { useId, type CSSProperties } from "react";
import { DESKTOP_STANDARD_THEME_IDS, DEVELOPER_THEME_IDS, STANDARD_THEME_IDS, THEME_DESCRIPTIONS, THEME_LABELS, themeVars, type ThemeId } from "../../lib/theme";
import { useThemeStore } from "../../stores/themeStore";
import { MobileThemePreview } from "../../components/mobile/MobileThemePreview";
import "./theme-gallery.css";

function ThemeThumbnail({ id, accent }: { id: ThemeId; accent: string | null }) {
  const glow = useId();
  const cover = useId();
  const joanne = id === "joanne";
  const paradise = id === "paradise";
  const playback = id === "artpop" ? "#164bff" : joanne ? "#d4a0ad" : "var(--color-accent)";
  return (
    <svg aria-hidden="true" focusable="false" className="theme-shot" data-theme-preview={id}
      style={themeVars(id, accent) as CSSProperties} viewBox="0 0 256 150">
      <defs>
        <radialGradient id={glow} cx="54%" cy="0%" r="82%">
          <stop stopColor={joanne ? "#b6ccd5" : paradise ? "#4b3b22" : "color-mix(in srgb, var(--color-card) 76%, var(--color-ink))"} />
          <stop offset="1" stopColor="var(--color-bg)" />
        </radialGradient>
        <linearGradient id={cover} x2="1" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="color-mix(in srgb, var(--color-accent) 48%, var(--color-card))" />
          <stop offset="1" stopColor={id === "artpop" ? "#164bff" : paradise ? "#6fa49c" : "var(--color-elevated)"} />
        </linearGradient>
      </defs>
      <rect width="256" height="150" fill="var(--color-bg)" />
      <rect width="256" height="124" fill={`url(#${glow})`} />
      <rect width="256" height="15" fill="var(--color-titlebar-field)" />
      <path d="M8 9q2-5 4 0t4 0t4 0" fill="none" stroke="var(--color-accent)" strokeWidth="1.2" />
      <rect x="66" y="4" width="91" height="7" rx="2.8" fill="var(--color-titlebar-hover)" />
      <path d="M48 15v109M182 15v109" stroke="var(--color-line-soft)" />
      <rect x="5" y="23" width="38" height="13" rx="4" fill={joanne ? "#b6ccd5" : paradise ? "#36483b" : "var(--color-titlebar-hover)"} />
      <path d="M10 29 13 26l3 3v4h-6z" fill="none" stroke="var(--color-ink)" strokeWidth="1" />
      <rect x="20" y="28" width="16" height="2.5" rx="1" fill="var(--color-body)" />
      <path d="M10 44h24m-24 9h19m-19 9h21" stroke="var(--color-muted)" strokeWidth="2" opacity=".55" strokeLinecap="round" />
      <text x="57" y="35" fill="var(--color-ink)" fontSize="10" fontWeight="700">Inicio</text>
      <rect x="57" y="42" width="28" height="6" rx="2" fill="var(--color-titlebar-hover)" />
      <rect x="90" y="42" width="24" height="6" rx="2" fill="var(--color-titlebar-hover)" />
      <rect x="57" y="56" width="38" height="38" rx="4" fill={`url(#${cover})`} />
      <circle cx="82" cy="76" r="11" fill="var(--color-accent)" opacity=".72" />
      <path d="M57 85 71 73l24 17v1a3 3 0 0 1-3 3H60a3 3 0 0 1-3-3z" fill="var(--color-card)" opacity=".74" />
      <rect x="101" y="56" width="33" height="38" rx="4" fill="var(--color-card)" />
      <circle cx="117.5" cy="75" r="10" stroke="var(--color-muted)" strokeWidth="3" opacity=".35" fill="none" />
      <circle cx="117.5" cy="75" r="4" fill="var(--color-accent)" opacity=".78" />
      <rect x="140" y="56" width="33" height="38" rx="4" fill="var(--color-titlebar-hover)" />
      <path d="m145 87 13-23 10 23z" fill="var(--color-accent)" opacity=".44" />
      <path d="M57 101h25m19 0h26m13 0h24" stroke="var(--color-body)" strokeWidth="2" opacity=".62" strokeLinecap="round" />
      <text x="190" y="34" fill="var(--color-ink)" fontSize="8" fontWeight="700">Letra</text>
      <path d="M191 47h43m-43 16h53m-53 7h30m-30 17h48m-48 13h36" stroke="var(--color-muted)" strokeWidth="2" opacity=".55" strokeLinecap="round" />
      <path d="M191 55h49" stroke="var(--color-accent)" strokeWidth="3" strokeLinecap="round" />
      <rect y="124" width="256" height="26" fill="var(--color-surface)" />
      <path d="M0 124h256" stroke="var(--color-line)" />
      <rect x="10" y="130" width="13" height="13" rx="2" fill={`url(#${cover})`} />
      <path d="M27 134h23m-23 5h16" stroke="var(--color-muted)" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M95 143h73" stroke="var(--color-line-strong)" strokeWidth="1.2" />
      <path d="M95 143c3-3 6 3 9 0s6-3 9 0 6 3 9 0" stroke="var(--color-accent)" strokeWidth="1.2" fill="none" />
      <circle cx="122" cy="143" r="1.8" fill="var(--color-accent)" />
      <circle cx="130" cy="132" r="6" fill={playback} />
      <path d="m129 129.5 4 2.5-4 2.5z" fill={id === "artpop" ? "#f5f0ed" : joanne ? "#282426" : "var(--color-on-accent)"} />
      <path d="M231 135h14m-14 4h14" stroke="var(--color-muted)" strokeWidth="1.2" opacity=".7" />
    </svg>
  );
}

export function ThemeGallery({ variant = "desktop" }: { variant?: "desktop" | "mobile" }) {
  const selected = useThemeStore((s) => s.themeId);
  const accentMode = useThemeStore((s) => s.accentMode);
  const coverAccent = useThemeStore((s) => s.coverAccent);
  const accent = accentMode === "cover" ? coverAccent : null;
  const setTheme = useThemeStore((s) => s.setTheme);
  const description = useId();
  const mobile = variant === "mobile";
  const standardIds: readonly ThemeId[] = mobile ? STANDARD_THEME_IDS : DESKTOP_STANDARD_THEME_IDS;
  const renderTheme = (id: ThemeId) => {
    const active = id === selected;
    const detail = description + "-" + id;
    return (
      <button key={id} type="button" className="theme-card" data-theme-card={id} aria-label={THEME_LABELS[id]}
        aria-pressed={active} aria-describedby={detail} onClick={() => setTheme(id)}>
        {mobile
          ? <MobileThemePreview themeId={id} accentMode={accentMode} coverAccent={accent} />
          : <ThemeThumbnail id={id} accent={accent} />}
        <span className="theme-caption">
          <span className="min-w-0">
            <span className="theme-name block text-[13px] font-semibold text-ink">{THEME_LABELS[id]}</span>
            <span id={detail} className="mt-0.5 block text-[11.5px] leading-snug text-muted">{THEME_DESCRIPTIONS[id]}</span>
          </span>
          {active && <span className="theme-applied" aria-hidden="true"><Check size={13} strokeWidth={2.5} /></span>}
        </span>
      </button>
    );
  };
  const developer = description + "-developer";
  return (
    <div>
      <p className="text-[12px] font-semibold text-ink">Tema</p>
      <p id={description} className="mt-1 text-[12.5px] text-muted">Compara el fondo, las letras y el reproductor. Elige una tarjeta para aplicar el tema.</p>
      <div className="theme-gallery mt-3" role="group" aria-label="Tema" aria-describedby={description}>
        {standardIds.map(renderTheme)}
      </div>
      <section className="mt-5 border-t border-line pt-4" aria-labelledby={developer}>
        <h3 id={developer} className="text-[13px] font-semibold text-ink">Selección del desarrollador</h3>
        <div className="theme-gallery mt-3">{DEVELOPER_THEME_IDS.map(renderTheme)}</div>
      </section>
    </div>
  );
}
