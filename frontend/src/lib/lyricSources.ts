/**
 * Catalogue of lyric sources shown in Ajustes > Fuentes de letras.
 *
 * `integrated` marks the sources STEFANI actually queries today; the rest are
 * listed as available so the gap against the planned catalogue is visible.
 * LRCLib is the only remote source wired into the backend; local sidecar
 * `.lrc` files are read before any remote source and mentioned in the note.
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
  { id: "blyrics-syllable", name: "Better Lyrics", format: "syllable", integrated: false },
  { id: "unison-syllable", name: "Unison", format: "syllable", integrated: false },
  { id: "bini-syllable", name: "BiniLyrics", format: "syllable", integrated: false },

  // Palabra (karaoke con tiempos por palabra)
  { id: "unison-word", name: "Unison", format: "word", integrated: false },
  { id: "portato-word", name: "QQ Music (Portato)", format: "word", integrated: false },
  { id: "netease-word", name: "NetEase Cloud Music", format: "word", integrated: false },

  // Línea (letra sincronizada por verso)
  { id: "blyrics-line", name: "Better Lyrics", format: "line", integrated: false },
  { id: "unison-line", name: "Unison", format: "line", integrated: false },
  { id: "bini-line", name: "BiniLyrics", format: "line", integrated: false },
  { id: "lrclib-line", name: "LRCLib", format: "line", integrated: true },
  { id: "legato-line", name: "KuGou (Legato)", format: "line", integrated: false },
  { id: "netease-line", name: "NetEase Cloud Music", format: "line", integrated: false },
  {
    id: "synced-original-line",
    name: "Sincronizada a partir de la original",
    format: "line",
    integrated: false,
  },

  // Plana (texto sin tiempos)
  { id: "unison-plain", name: "Unison", format: "plain", integrated: false },
  { id: "lrclib-plain", name: "LRCLib", format: "plain", integrated: true },
  { id: "netease-plain", name: "NetEase Cloud Music", format: "plain", integrated: false },
  { id: "youtube-music-plain", name: "YouTube Music", format: "plain", integrated: false },
];

export function lyricSourcesByFormat(format: LyricSourceFormat): LyricSourceEntry[] {
  return LYRIC_SOURCES.filter((source) => source.format === format);
}
