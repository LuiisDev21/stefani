import {
  LYRIC_SCALE_MAX,
  LYRIC_SCALE_MIN,
  LYRIC_SCALE_STEP,
  updateLyricPrefs,
  useLyricPrefs,
} from "../../lib/lyricPrefs";
import { useTrackOffset } from "../../lib/useTrackOffset";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Switch } from "../../components/ui/Switch";
import { Button } from "../../components/ui/Button";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";

/** Lyric section: size, karaoke effects, glosses, timing and reloading. */
export function LyricSettingsSection() {
  const prefs = useLyricPrefs();
  const current = usePlayer((state) => state.current);
  const loadLyrics = useApp((state) => state.loadLyrics);
  const { offsetMs, change, reset } = useTrackOffset(current?.id);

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
        proveedor de IA, envía las líneas a Unison y Google Translate.
      </p>
    </section>
  );
}
