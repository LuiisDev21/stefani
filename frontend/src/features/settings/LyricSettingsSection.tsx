import {
  LYRIC_SCALE_MAX,
  LYRIC_SCALE_MIN,
  LYRIC_SCALE_STEP,
  updateLyricPrefs,
  useLyricPrefs,
} from "../../lib/lyricPrefs";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { Switch } from "../../components/ui/Switch";

/** Lyric section: text size, karaoke glow and karaoke motion. */
export function LyricSettingsSection() {
  const prefs = useLyricPrefs();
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

      <p className="mt-3 text-[11.5px] text-faint">
        Los cambios se aplican al instante y se guardan en este equipo. La traducción automática, sin
        proveedor de IA, envía las líneas a Unison y Google Translate.
      </p>
    </section>
  );
}
