export type SettingsArea = "day-to-day" | "services" | "app";

export interface SettingsSection {
  id: string;
  title: string;
  area: SettingsArea;
  terms: string[];
}

export const SETTINGS_AREAS: { id: SettingsArea; title: string }[] = [
  { id: "day-to-day", title: "Reproductor" },
  { id: "services", title: "Conexiones" },
  { id: "app", title: "Aplicación" },
];

export const SETTINGS_SECTIONS: SettingsSection[] = [
  { id: "apariencia", title: "Apariencia", area: "day-to-day", terms: ["tema", "color", "acento", "portada", "latido", "ritmo", "inmersivo", "fondo", "modo claro", "oscuro", "ventana", "mica", "acrílico", "transparente"] },
  { id: "musica", title: "Audio", area: "day-to-day", terms: ["música en línea", "youtube", "yt-dlp", "streaming", "ecualizador", "eq", "sonido espacial", "graves", "volumen"] },
  { id: "descargas", title: "Descargas", area: "day-to-day", terms: ["offline", "sin conexión", "carpeta", "almacenamiento", "espacio", "descargar"] },
  { id: "letras", title: "Letras", area: "day-to-day", terms: ["karaoke", "tamaño", "brillo", "glow", "animación", "traducción", "desfase", "pronunciación", "inglés", "británico", "estadounidense"] },
  { id: "cuenta", title: "Cuenta", area: "services", terms: ["google", "youtube", "perfil", "sesión", "conectar", "playlist"] },
  { id: "fuentes-letras", title: "Fuentes de letras", area: "services", terms: ["lyrics", "lrclib", "lrc", "sincronizada", "sílaba", "palabra", "proveedor"] },
  { id: "proveedor", title: "Proveedor de IA", area: "services", terms: ["modelo", "api", "clave", "temperatura", "preset", "openai", "deepseek", "cerebras", "timeout", "reintentos", "json"] },
  { id: "acerca", title: "Acerca de", area: "app", terms: ["versión", "actualización", "info", "copia de seguridad", "importar", "exportar", "respaldo"] },
];

function fold(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

export function filterSections(query: string): SettingsSection[] {
  const words = fold(query).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return SETTINGS_SECTIONS;
  return SETTINGS_SECTIONS.filter((section) => {
    const terms = fold([section.title, ...section.terms].join(" "));
    return words.every((word) => terms.includes(word));
  });
}
