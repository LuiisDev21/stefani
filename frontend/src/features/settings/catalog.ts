export interface SettingsSection {
  id: string;
  title: string;
  /** Lower-case synonyms the settings search matches against. */
  terms: string[];
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  { id: "cuenta", title: "Cuenta", terms: ["google", "youtube", "perfil", "sesión", "conectar"] },
  {
    id: "proveedor",
    title: "Proveedor de IA",
    terms: ["modelo", "api", "clave", "clave api", "temperatura", "preset", "openai", "deepseek"],
  },
  { id: "musica", title: "Música en línea", terms: ["youtube music", "yt-dlp", "stream", "streaming"] },
  { id: "letras", title: "Letras", terms: ["karaoke", "tamaño", "glow", "animación", "traducción", "desfase"] },
  {
    id: "fuentes-letras",
    title: "Fuentes de letras",
    terms: ["fuentes", "fuente", "lyrics", "lrclib", "lrc", "sincronizada", "syllable", "word", "plain"],
  },
  { id: "apariencia", title: "Apariencia", terms: ["tema", "color", "acento", "fondo", "modo claro", "oscuridad", "efecto", "ventana", "mica", "acrílico", "acrylic", "transparente", "vidrio", "blur"] },
  { id: "acerca", title: "Acerca de", terms: ["versión", "actualización", "info"] },
];

/**
 * Sections matching a search query. An empty query keeps the whole catalog;
 * otherwise the lower-cased query must appear in the title or a synonym.
 */
export function filterSections(query: string): SettingsSection[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return SETTINGS_SECTIONS;
  return SETTINGS_SECTIONS.filter(
    (section) =>
      section.title.toLowerCase().includes(needle) ||
      section.terms.some((term) => term.toLowerCase().includes(needle)),
  );
}
