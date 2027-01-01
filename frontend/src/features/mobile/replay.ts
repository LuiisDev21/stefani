import type { Shelf, ShelfItem, Track } from "../../lib/types";

const REPLAY_TITLE = /escuchar de nuevo|escuchado|replay/i;

export function isReplayShelf(shelf: Shelf): boolean {
  return REPLAY_TITLE.test(shelf.title);
}

export function localReplayItems(tracks: Track[]): ShelfItem[] {
  const seen = new Set<string>();
  const items: ShelfItem[] = [];
  for (const track of tracks) {
    const id = track.providerId || track.id;
    const key = `${track.provider}:${id}`;
    if (!track.providerId || seen.has(key)) continue;
    seen.add(key);
    const youtube = track.provider === "ytmusic";
    items.push({
      title: track.title,
      subtitle: track.artist,
      artist: track.artist,
      cover: track.artworkUrl,
      videoId: youtube ? track.providerId : "",
      listId: "",
      artistId: "",
      artworkCard: false,
      provider: track.provider,
      trackId: track.id,
    });
  }
  return items;
}

/**
 * Local history tracks that are not already represented by an account replay
 * shelf. Keeps the original Track objects so local/demo files keep their
 * provider and id instead of being routed through the YouTube Music resolver.
 */
export function localTracksMissingFromReplay(shelf: Shelf | undefined, recent: Track[]): Track[] {
  const seenVideos = new Set<string>();
  for (const item of shelf?.items ?? []) {
    if (item.videoId) seenVideos.add(item.videoId);
  }
  const seenTracks = new Set<string>();
  const out: Track[] = [];
  for (const track of recent) {
    const id = track.providerId || track.id;
    const key = `${track.provider}:${id}`;
    if (!id || seenTracks.has(key)) continue;
    if (track.provider === "ytmusic" && seenVideos.has(track.providerId)) continue;
    seenTracks.add(key);
    out.push(track);
  }
  return out;
}

/**
 * Merges the account "Escuchar de nuevo" shelf with the local playback history.
 * Account order wins; local tracks missing from the account shelf are appended.
 */
export function mergeReplayShelf(shelf: Shelf | undefined, recent: Track[]): Shelf | null {
  if (!shelf) return null;
  const seen = new Set<string>();
  const items: ShelfItem[] = [];
  for (const item of [...shelf.items, ...localReplayItems(recent)]) {
    const key = item.videoId || item.listId || item.artistId || item.trackId;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  if (!items.length) return null;
  return { title: shelf.title || "Escuchar de nuevo", items };
}
