import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "../../lib/cn";
import {
  LYRIC_FORMAT_LABELS,
  LYRIC_FORMAT_ORDER,
  lyricSourceById,
  type LyricSourceFormat,
} from "../../lib/lyricSources";
import { useLyricSourcePrefs } from "../../lib/lyricSourcePrefs";
import { SectionTitle } from "../../components/ui/SectionTitle";

/**
 * Lyric sources catalogue grouped by format. Integrated sources can be turned
 * on/off and reordered (within their format); available ones stay listed but
 * disabled until they are wired into the backend. The backend receives the
 * enabled list in this order.
 */
export function LyricSourcesSection() {
  const { prefs, isEnabled, toggle, move } = useLyricSourcePrefs();

  return (
    <section>
      <SectionTitle title="Fuentes de letras" />
      <p className="text-[12px] leading-[1.55] text-muted">
        Se prueban en este orden. Las fuentes integradas se pueden activar, desactivar y ordenar;
        las disponibles todavía no se consultan.
      </p>

      <div className="mt-4 rounded-[12px] border border-line bg-elevated p-4 sm:p-5">
        <p className="text-[11.5px] leading-[1.5] text-muted">
          Antes que cualquier fuente remota se leen las letras locales{" "}
          <span className="text-body">.lrc</span> que estén junto al archivo de audio.
        </p>

        <div className="mt-4 space-y-5">
          {LYRIC_FORMAT_ORDER.map((format: LyricSourceFormat) => {
            const ids = prefs.order.filter((id) => lyricSourceById(id)?.format === format);
            return (
              <div key={format}>
                <h3 className="text-[11px] font-medium lowercase tracking-[0.08em] text-faint">
                  {LYRIC_FORMAT_LABELS[format]}
                </h3>
                <ul
                  className="mt-1.5 divide-y divide-line/60"
                  aria-label={`Fuentes de letras: ${LYRIC_FORMAT_LABELS[format]}`}
                >
                  {ids.map((id, index) => {
                    const source = lyricSourceById(id);
                    if (!source) return null;
                    const enabled = isEnabled(id);
                    const disabledStyle = !source.integrated;
                    return (
                      <li
                        key={source.id}
                        data-testid="lyric-source"
                        data-source-id={source.id}
                        data-integrated={source.integrated ? "true" : "false"}
                        className={cn(
                          "flex items-center gap-2.5 py-2",
                          disabledStyle && "opacity-55",
                        )}
                      >
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`${source.name} (${LYRIC_FORMAT_LABELS[format].toLowerCase()})`}
                          title={
                            source.integrated
                              ? enabled
                                ? "Activada"
                                : "Desactivada"
                              : "Disponible; todavía no integrada"
                          }
                          disabled={!source.integrated}
                          onClick={() => toggle(id)}
                          className={cn(
                            "relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border transition-colors",
                            !source.integrated && "cursor-default opacity-55",
                            enabled ? "border-accent bg-accent/85" : "border-line bg-surface",
                          )}
                        >
                          <span
                            className={cn(
                              "h-3 w-3 rounded-full transition-transform",
                              enabled ? "translate-x-[15px] bg-bg" : "translate-x-[2px] bg-muted",
                            )}
                          />
                        </button>

                        <span className="min-w-0 flex-1 truncate">
                          <span
                            className={cn(
                              "block truncate text-[12.5px] font-semibold leading-tight",
                              source.integrated ? "text-ink" : "text-muted",
                            )}
                          >
                            {source.name}
                          </span>
                        </span>

                        <span
                          data-source-status=""
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[10.5px] leading-[1.4]",
                            source.integrated
                              ? "border border-accent/40 text-ink"
                              : "border border-line text-faint",
                          )}
                        >
                          {source.integrated ? "Integrada" : "Disponible"}
                        </span>

                        <span className="hidden shrink-0 text-[11px] lowercase text-faint sm:inline">
                          {LYRIC_FORMAT_LABELS[format].toLowerCase()}
                        </span>

                        <span className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            aria-label={`Subir ${source.name} (${LYRIC_FORMAT_LABELS[format].toLowerCase()})`}
                            disabled={!source.integrated || index === 0}
                            onClick={() => move(id, -1)}
                            className="flex h-6 w-6 items-center justify-center rounded-full text-muted transition-colors hover:text-ink disabled:cursor-default disabled:text-faint disabled:opacity-40 disabled:hover:text-faint"
                          >
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Bajar ${source.name} (${LYRIC_FORMAT_LABELS[format].toLowerCase()})`}
                            disabled={!source.integrated || index === ids.length - 1}
                            onClick={() => move(id, 1)}
                            className="flex h-6 w-6 items-center justify-center rounded-full text-muted transition-colors hover:text-ink disabled:cursor-default disabled:text-faint disabled:opacity-40 disabled:hover:text-faint"
                          >
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
