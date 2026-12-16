/**
 * Catalogue of lyric sources shown in Ajustes > Fuentes de letras.
 *
 * `integrated` marks the sources STEFANI can query today (through the public
 * stream, Unison, NetEase and LRCLIB); the other entries stay listed as
 * available for when they are wired. Local sidecar `.lrc` files are always
 * read before any remote source and are mentioned in the section note.
 */
export type LyricSourceFormat = "syllable" | "word" | "line" | "plain";

export interface LyricSourceEntry {
  id: string;
  name: string;
  format: LyricSourceFormat;
  integrated: boolean;
}

export const LYRIC_FORMAT_ORDER: LyricSourceFormat[] = ["syllable", "word", "line", "plain"];

export const LYRIC_FORMAT_LABELS: Record<LyricSourceFormat, string> = {
  syllable: "Sílaba",
  word: "Palabra",
  line: "Línea",
  plain: "Plana",
};

export const LYRIC_SOURCES: LyricSourceEntry[] = [
  // Sílaba (cada sílaba con su tiempo)
  { id: "blyrics-syllable", name: "Better Lyrics", format: "syllable", integrated: true },
  { id: "unison-syllable", name: "Unison", format: "syllable", integrated: true },
  { id: "bini-syllable", name: "BiniLyrics", format: "syllable", integrated: true },

  // Palabra (karaoke con tiempos por palabra)
  { id: "unison-word", name: "Unison", format: "word", integrated: true },
  { id: "portato-word", name: "QQ Music (Portato)", format: "word", integrated: true },
  { id: "netease-word", name: "NetEase Cloud Music", format: "word", integrated: true },

  // Línea (letra sincronizada por verso)
  { id: "blyrics-line", name: "Better Lyrics", format: "line", integrated: true },
  { id: "unison-line", name: "Unison", format: "line", integrated: true },
  { id: "bini-line", name: "BiniLyrics", format: "line", integrated: true },
  { id: "lrclib-line", name: "LRCLib", format: "line", integrated: true },
  { id: "legato-line", name: "KuGou (Legato)", format: "line", integrated: true },
  { id: "netease-line", name: "NetEase Cloud Music", format: "line", integrated: true },
  {
    id: "synced-original-line",
    name: "Sincronizada a partir de la original",
    format: "line",
    integrated: false,
  },

  // Plana (texto sin tiempos)
  { id: "unison-plain", name: "Unison", format: "plain", integrated: true },
  { id: "lrclib-plain", name: "LRCLib", format: "plain", integrated: true },
  { id: "netease-plain", name: "NetEase Cloud Music", format: "plain", integrated: true },
  { id: "youtube-music-plain", name: "YouTube Music", format: "plain", integrated: false },
];

export function lyricSourcesByFormat(format: LyricSourceFormat): LyricSourceEntry[] {
  return LYRIC_SOURCES.filter((source) => source.format === format);
}

export function lyricSourceById(id: string): LyricSourceEntry | undefined {
  return LYRIC_SOURCES.find((source) => source.id === id);
}
