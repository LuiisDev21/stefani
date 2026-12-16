import { ChevronDown, ChevronUp } from "lucide-react";
import {
  LYRIC_SCALE_MAX,
  LYRIC_SCALE_MIN,
  LYRIC_SCALE_STEP,
  LYRIC_WEIGHT_MAX,
  LYRIC_WEIGHT_MIN,
  LYRIC_WEIGHT_STEP,
  TRANSLATION_SCALE_MAX,
  TRANSLATION_SCALE_MIN,
  TRANSLATION_SCALE_STEP,
  TRANSLATION_TARGETS,
  updateLyricPrefs,
  useLyricPrefs,
  type TranslationProvider,
  type TranslationTarget,
} from "../../lib/lyricPrefs";
import { useTrackOffset } from "../../lib/useTrackOffset";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Switch } from "../../components/ui/Switch";
import { Button } from "../../components/ui/Button";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";

const TARGET_LABELS: Record<TranslationTarget, string> = {
  es: "Español",
  en: "Inglés",
  fr: "Francés",
  pt: "Portugués",
  it: "Italiano",
  de: "Alemán",
  zh: "Chino",
  ja: "Japonés",
};

const PROVIDER_LABELS: Record<TranslationProvider, string> = {
  unison: "Unison",
  google: "Google Translate",
  chrome: "Google Dictionary",
};

/** Lyric section: size, weight, translation options, karaoke effects, timing and reloading. */
export function LyricSettingsSection() {
  const prefs = useLyricPrefs();
  const current = usePlayer((state) => state.current);
  const loadLyrics = useApp((state) => state.loadLyrics);
  const { offsetMs, change, reset } = useTrackOffset(current?.id);

  const moveProvider = (from: number, delta: -1 | 1) => {
    const to = from + delta;
    if (to < 0 || to >= prefs.providers.length) return;
    const next = [...prefs.providers];
    [next[from], next[to]] = [next[to], next[from]];
    updateLyricPrefs({ providers: next });
  };

  return (
    <section>
      <SectionTitle title="Letras" />
      <div className="mt-4 rounded-[10px] border border-line bg-elevated px-4 py-3">
        <div className="flex items-center justify-between gap-4">
          <p className="text-[13px] text-ink">Tamaño de la letra</p>
          <span className="text-[12px] text-muted tnum" data-testid="lyric-scale-value">
            {prefs.scale}%
          </span>
        </div>
        <input
          type="range"
          min={LYRIC_SCALE_MIN}
          max={LYRIC_SCALE_MAX}
          step={LYRIC_SCALE_STEP}
          aria-label="Tamaño de la letra"
          value={prefs.scale}
          onChange={(event) => updateLyricPrefs({ scale: Number(event.target.value) })}
          className="mt-2 w-full accent-accent"
        />
      </div>

      <div className="mt-3 rounded-[10px] border border-line bg-elevated px-4 py-3">
        <div className="flex items-center justify-between gap-4">
          <p className="text-[13px] text-ink">Grosor de la letra</p>
          <span className="text-[12px] text-muted tnum" data-testid="lyric-weight-value">
            {prefs.weight}
          </span>
        </div>
        <input
          type="range"
          min={LYRIC_WEIGHT_MIN}
          max={LYRIC_WEIGHT_MAX}
          step={LYRIC_WEIGHT_STEP}
          aria-label="Grosor de la letra"
          value={prefs.weight}
          onChange={(event) => updateLyricPrefs({ weight: Number(event.target.value) })}
          className="mt-2 w-full accent-accent"
        />
      </div>

      <div className="mt-3 rounded-[10px] border border-line bg-elevated px-4 py-3">
        <Switch
          checked={prefs.pronunciation}
          onChange={(pronunciation) => updateLyricPrefs({ pronunciation })}
          label="Mostrar pronunciación"
          description="Lectura en español debajo de cada línea."
        />
      </div>

      <div className="mt-3 rounded-[10px] border border-line bg-elevated px-4 py-3">
        <Switch
          checked={prefs.translation}
          onChange={(translation) => updateLyricPrefs({ translation })}
          label="Mostrar traducción"
          description="Traducción de cada línea; se genera sin proveedor de IA."
        />
        <div className="mt-3 border-t border-line pt-3">
          <label htmlFor="lyric-translation-target" className="block text-[13px] text-ink">
            Idioma de la traducción
          </label>
          <select
            id="lyric-translation-target"
            aria-label="Idioma de la traducción"
            value={prefs.target}
            onChange={(event) =>
              updateLyricPrefs({ target: event.target.value as TranslationTarget })
            }
            className="mt-1.5 w-full rounded-[8px] border border-line bg-surface px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus-visible:border-line-strong"
          >
            {TRANSLATION_TARGETS.map((target) => (
              <option key={target} value={target}>
                {TARGET_LABELS[target]}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-3 border-t border-line pt-3">
          <div className="flex items-center justify-between gap-4">
            <p className="text-[13px] text-ink">Tamaño de la traducción</p>
            <span
              className="text-[12px] text-muted tnum"
              data-testid="lyric-translation-scale-value"
            >
              {prefs.translationScale}%
            </span>
          </div>
          <input
            type="range"
            min={TRANSLATION_SCALE_MIN}
            max={TRANSLATION_SCALE_MAX}
            step={TRANSLATION_SCALE_STEP}
            aria-label="Tamaño de la traducción"
            value={prefs.translationScale}
            onChange={(event) =>
              updateLyricPrefs({ translationScale: Number(event.target.value) })
            }
            className="mt-2 w-full accent-accent"
          />
        </div>
        <div className="mt-3 border-t border-line pt-3">
          <p className="text-[13px] text-ink">Proveedores de traducción</p>
          <p className="mt-0.5 text-[11.5px] text-muted">
            Se usa el primero que responda. El orden se guarda en este equipo.
          </p>
          <ol className="mt-2 space-y-1" aria-label="Orden de proveedores de traducción">
            {prefs.providers.map((provider, index) => (
              <li
                key={provider}
                data-testid="lyric-provider"
                className="flex items-center justify-between gap-2 rounded-full border border-line px-3 py-1"
              >
                <span className="text-[12px] text-body">{PROVIDER_LABELS[provider]}</span>
                <span className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Subir ${PROVIDER_LABELS[provider]}`}
                    disabled={index === 0}
                    onClick={() => moveProvider(index, -1)}
                    className="flex h-6 w-6 items-center justify-center rounded-full text-muted transition-colors hover:text-ink disabled:opacity-30 disabled:hover:text-muted"
                  >
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Bajar ${PROVIDER_LABELS[provider]}`}
                    disabled={index === prefs.providers.length - 1}
                    onClick={() => moveProvider(index, 1)}
                    className="flex h-6 w-6 items-center justify-center rounded-full text-muted transition-colors hover:text-ink disabled:opacity-30 disabled:hover:text-muted"
                  >
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="mt-3 rounded-[10px] border border-line bg-elevated px-4 py-3">
        <Switch
          checked={prefs.glow}
          onChange={(glow) => updateLyricPrefs({ glow })}
          label="Brillo de la letra"
          description="Ilumina la palabra que se está cantando."
        />
      </div>

      <div className="mt-3 rounded-[10px] border border-line bg-elevated px-4 py-3">
        <Switch
          checked={prefs.animate}
          onChange={(animate) => updateLyricPrefs({ animate })}
          label="Animación de karaoke"
          description="Barre el color palabra por palabra y escala la línea activa."
        />
      </div>

      <div className="mt-3 rounded-[10px] border border-line bg-elevated px-4 py-3">
        <p className="text-[13px] text-ink">Desfase de la letra</p>
        {current ? (
          <>
            <p className="mt-0.5 truncate text-[11.5px] text-muted">
              Solo para {current.title}. Ajusta cuándo aparecen las líneas.
            </p>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                aria-label="Atrasar la letra 100 milisegundos"
                className="h-7 w-7 rounded-[6px] border border-line text-[14px] leading-none text-muted transition-colors hover:text-ink"
                onClick={() => change(offsetMs - 100)}
              >
                −
              </button>
              <span className="w-16 text-center text-[12px] text-ink tnum" data-testid="lyric-offset-value">
                {offsetMs} ms
              </span>
              <button
                type="button"
                aria-label="Adelantar la letra 100 milisegundos"
                className="h-7 w-7 rounded-[6px] border border-line text-[14px] leading-none text-muted transition-colors hover:text-ink"
                onClick={() => change(offsetMs + 100)}
              >
                +
              </button>
              {offsetMs !== 0 ? (
                <button
                  type="button"
                  aria-label="Restablecer desfase"
                  className="text-[11px] text-faint hover:text-ink"
                  onClick={() => reset()}
                >
                  Restablecer
                </button>
              ) : null}
            </div>
          </>
        ) : (
          <p className="mt-0.5 text-[11.5px] text-muted">Reproduce una canción para ajustar su desfase.</p>
        )}
      </div>

      <div className="mt-3 rounded-[10px] border border-line bg-elevated px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] text-ink">Letra de la canción</p>
            <p className="mt-0.5 text-[11.5px] text-muted">Vuelve a buscar la letra del tema que está sonando.</p>
          </div>
          <Button
            size="sm"
            variant="subtle"
            disabled={!current}
            onClick={() => current && void loadLyrics(current.id, true)}
          >
            Buscar de nuevo
          </Button>
        </div>
      </div>

      <p className="mt-3 text-[11.5px] text-faint">
        Los cambios se aplican al instante y se guardan en este equipo. La traducción automática, sin
        proveedor de IA, envía las líneas a los proveedores en el orden elegido.
      </p>
    </section>
  );
}
