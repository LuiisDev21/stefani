import type { Track } from "../../lib/types";

export const PLAYLIST_ORDERS = [
  ["manual", "Manual"], ["newest", "Recientes primero"], ["oldest", "Antiguas primero"],
  ["title", "Título"], ["artist", "Artista"], ["album", "Álbum"],
] as const;
export type PlaylistOrder = (typeof PLAYLIST_ORDERS)[number][0];
const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

export function sortPlaylist(tracks: Track[], order: PlaylistOrder) {
  const rows = tracks.map((track, index) => ({ track, index }));
  if (order === "manual") return rows;
  return rows.sort((a, b) => {
    if (order === "newest" || order === "oldest") {
      const left = a.track.playlistAddedAt ?? 0;
      const right = b.track.playlistAddedAt ?? 0;
      if (!left || !right) return Number(!left) - Number(!right) || a.index - b.index;
      return (order === "newest" ? right-left : left-right) || a.index - b.index;
    }
    const left = a.track[order].trim();
    const right = b.track[order].trim();
    return Number(!left) - Number(!right) || collator.compare(left, right) || a.index - b.index;
  });
}
