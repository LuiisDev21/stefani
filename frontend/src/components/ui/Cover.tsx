import { useEffect, useState } from "react";
import { cn } from "../../lib/cn";

interface CoverProps {
  title: string;
  artist?: string;
  src?: string;
  mosaic?: string[];
  size?: number;
  className?: string;
  rounded?: string;
  /** Draws the hairline frame. Artists use a bare circular portrait instead. */
  bordered?: boolean;
  /** Kept for call sites: the system has no drop shadows, so it no longer draws one. */
  shadow?: boolean;
}

/**
 * Artwork. Real artwork is used when the provider supplies it. Without it, the
 * cover becomes a typographic sleeve instead of a fake album: the title set in
 * the display face on the card surface, with the artist underneath. At row
 * sizes the same idea reduces to the initials, so the list keeps its rhythm.
 */
export function Cover({
  title,
  artist,
  src,
  mosaic,
  size = 40,
  className,
  rounded = "rounded-[8px]",
  bordered = true,
}: CoverProps) {
  const large = size >= 120;
  // Some YouTube thumbnails 404; fall back to the typographic sleeve instead
  // of leaving a broken image icon.
  const [broken, setBroken] = useState(false);
  const tiles = mosaic?.slice(0, 4) ?? [];
  const source = src || tiles[0];
  useEffect(() => setBroken(false), [source]);
  const image = Boolean(source) && !broken;

  return (
    <div
      aria-hidden="true"
      className={cn(
        "shrink-0 overflow-hidden bg-card",
        bordered && "border border-line",
        large && "sleeve-cover-container",
        rounded,
        className,
      )}
      style={{ width: size, height: size }}
    >
      {tiles.length > 1 ? (
        <div className="stage-collage h-full w-full" data-count={tiles.length}>
          {tiles.map((tile) => (
            <div key={tile} className="stage-collage-tile">
              <img src={tile} alt="" loading="lazy" decoding="async" onError={(event) => { event.currentTarget.hidden = true; }} />
            </div>
          ))}
        </div>
      ) : image ? (
        <img
          src={source}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
          className="h-full w-full object-cover"
        />
      ) : large ? (
        <div className="sleeve-fallback flex h-full min-h-0 w-full flex-col justify-between">
          <span className="text-[10px] tracking-[0.02em] text-ash">STEFANI</span>
          <span className="sleeve-fallback-title line-clamp-2 min-w-0 font-display font-semibold leading-[1.08] tracking-[-0.025em] text-ink">
            {title}
          </span>
          <span className="truncate text-[11px] text-muted">{artist || "Sin artista"}</span>
        </div>
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <span
            className="font-semibold leading-none tracking-[-0.02em] text-ash"
            style={{ fontSize: Math.max(9, size / 3.4) }}
          >
            {initials(title)}
          </span>
        </div>
      )}
    </div>
  );
}

function initials(title: string): string {
  const words = title.trim().split(/\s+/).slice(0, 2);
  return words.map((word) => word[0]?.toUpperCase() ?? "").join("");
}
