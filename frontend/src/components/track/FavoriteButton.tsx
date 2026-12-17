import { useEffect, useRef } from "react";
import { Heart } from "lucide-react";
import { cn } from "../../lib/cn";
import type { Track } from "../../lib/types";
import { useApp } from "../../stores/appStore";
import { IconButton } from "../ui/IconButton";

export function FavoriteButton({ track, className }: { track: Track; className?: string }) {
  const favorite = useApp((state) => state.favoriteById[track.id] ?? track.favorite);
  const busy = useApp((state) => state.favoritePending[track.id] === true);
  const toggle = useApp((state) => state.toggleFavorite);
  const icon = useRef<SVGSVGElement>(null);
  const last = useRef(favorite);
  useEffect(() => {
    if (last.current === favorite) return;
    last.current = favorite;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const animation = icon.current?.animate?.([
      { transform: "scale(.85)" },
      { transform: favorite ? "scale(1.22)" : "scale(.95)", offset: .56 },
      { transform: "none" },
    ], { duration: favorite ? 245 : 165, easing: "ease-out" });
    return () => animation?.cancel();
  }, [favorite]);
  return (
    <IconButton label={favorite ? "Quitar de favoritos" : "Guardar en favoritos"} size="sm"
      aria-pressed={favorite} aria-disabled={busy || undefined}
      onClick={() => { if (!busy) void toggle(track); }}
      className={cn("favorite-button", className)} data-favorite={favorite ? "on" : "off"}>
      <Heart ref={icon} aria-hidden="true" className="favorite-icon" />
    </IconButton>
  );
}
