import { useId, useState } from "react";
import { Play, UserRound } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { Cover } from "../ui/Cover";
import { SectionTitle } from "../ui/SectionTitle";
import type { Shelf, ShelfItem } from "../../lib/types";

const SONG_PREVIEW = 8;

export function ShelfRow({ shelf }: { shelf: Shelf }) {
  const play = useApp((state) => state.playShelfItem);
  const openCollection = useApp((state) => state.openCollection);
  const [expanded, setExpanded] = useState(false);
  const gridId = useId();
  // A list ID takes precedence, just as it does in playShelfItem.
  const songs = shelf.items.filter((item) => item.videoId && !item.listId);
  const collections = shelf.items.filter((item) => item.listId || (!item.videoId && item.artistId));
  if (!songs.length && !collections.length) return null;
  const visibleSongs = expanded ? songs : songs.slice(0, SONG_PREVIEW);
  const open = (item: ShelfItem) => {
    if (item.listId || item.videoId) void play(item);
    else if (item.artistId) void openCollection(item.artistId);
  };

  return (
    <section className="mt-8 min-w-0" aria-label={shelf.title}>
      <SectionTitle title={shelf.title} action={songs.length > SONG_PREVIEW ? (
        <button
          type="button"
          className="rounded-md px-2 py-1 text-[13px] text-muted hover:text-ink"
          aria-expanded={expanded}
          aria-controls={gridId}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Ver menos" : "Ver todas"}
        </button>
      ) : undefined} />
      {visibleSongs.length > 0 ? (
        <ul id={gridId} data-shelf-layout="songs" className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] gap-x-4 gap-y-1">
          {visibleSongs.map((item, index) => (
            <li key={item.videoId + ":" + index} className="group flex min-w-0 items-center rounded-lg hover:bg-surface focus-within:bg-surface">
              <button
                type="button"
                aria-label={"Reproducir " + item.title}
                onClick={() => open(item)}
                className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left"
              >
                <Cover title={item.title} src={item.cover} size={38} rounded="rounded-md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink">{item.title}</span>
                  <span className="block truncate text-[12px] text-muted">{item.subtitle || item.artist}</span>
                </span>
                <Play aria-hidden="true" className="shelf-play-affordance h-3.5 w-3.5 shrink-0 text-muted opacity-0 group-hover:opacity-100 group-focus-within:opacity-100" />
              </button>
              {item.artistId ? (
                <button
                  type="button"
                  aria-label={"Abrir artista " + (item.artist || item.subtitle)}
                  title={"Abrir artista " + (item.artist || item.subtitle)}
                  className="mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:text-ink"
                  onClick={() => void openCollection(item.artistId)}
                >
                  <UserRound aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {collections.length > 0 ? (
        <ul data-shelf-layout="collections" className={"-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2 " + (songs.length ? "mt-5" : "")}>
          {collections.map((item, index) => (
            <li key={(item.listId || item.artistId) + ":" + index} className="group w-[152px] shrink-0 snap-start">
              <button
                type="button"
                onClick={() => open(item)}
                className="block w-full rounded-[10px] text-left"
                aria-label={"Abrir " + item.title}
              >
                <Cover title={item.title} src={item.cover} size={152} bordered={false} className="home-shelf-art" rounded="rounded-[10px]" />
                <span className="mt-2 block line-clamp-2 text-[13px] font-medium leading-[1.35] text-body group-hover:text-ink">
                  {item.title}
                </span>
              </button>
              {item.artistId && item.listId && item.subtitle ? (
                <button
                  type="button"
                  aria-label={"Abrir artista " + (item.artist || item.subtitle)}
                  onClick={() => void openCollection(item.artistId)}
                  className="mt-0.5 block max-w-full truncate rounded-sm text-left text-[12px] text-muted hover:text-ink hover:underline"
                >
                  {item.subtitle}
                </button>
              ) : <p className="mt-0.5 truncate text-[12px] text-muted">{item.subtitle}</p>}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
