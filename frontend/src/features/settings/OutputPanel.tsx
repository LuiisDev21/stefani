import { useCallback, useEffect, useState } from "react";
import { audioEngine } from "../../audio/engine";
import { DEFAULT_OUTPUT } from "../../audio/outputStage";
import { Button } from "../../components/ui/Button";
import { Switch } from "../../components/ui/Switch";
import { api } from "../../lib/api";
import { useAudio } from "../../stores/audioStore";

type OutputStatus = Awaited<ReturnType<typeof api.audioOutput>>;
type SinkContext = AudioContext & { setSinkId?: (id: string) => Promise<void>; sinkId?: string };

export function OutputPanel() {
  const settings = useAudio((state) => state.settings.output) ?? DEFAULT_OUTPUT;
  const setOutput = useAudio((state) => state.setOutput);
  const [status, setStatus] = useState<OutputStatus | null>(null);
  const [options, setOptions] = useState<MediaDeviceInfo[]>([]);
  const [sink, setSink] = useState("");
  const [message, setMessage] = useState("");
  const [testing, setTesting] = useState(false);

  const refresh = useCallback(() => {
    void api.audioOutput().then(setStatus).catch(() => setStatus(null));
    const context = audioEngine.getContext() as SinkContext | undefined;
    if (context?.setSinkId && navigator.mediaDevices?.enumerateDevices) {
      setSink(typeof context.sinkId === "string" ? context.sinkId : "");
      void navigator.mediaDevices.enumerateDevices().then((devices) => {
        setOptions(devices.filter(device => device.kind === "audiooutput" && device.deviceId &&
          device.deviceId !== "default" && device.label));
      }).catch(() => setOptions([]));
    }
  }, []);

  useEffect(() => {
    refresh();
    navigator.mediaDevices?.addEventListener?.("devicechange", refresh);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", refresh);
  }, [refresh]);

  async function selectDevice(id: string) {
    try {
      const ctx = audioEngine.getContext() as SinkContext | undefined;
      if (!ctx?.setSinkId) return;
      await ctx.setSinkId(id);
      setSink(id);
      setMessage("");
    } catch {
      setMessage("No se pudo usar esa salida. No se cambió el dispositivo.");
    }
  }

  async function testSound() {
    const ctx = audioEngine.getContext();
    if (!ctx || testing) return;
    setTesting(true);
    setMessage("");
    try {
      await ctx.resume();
      const tone = ctx.createOscillator();
      const level = ctx.createGain();
      const now = ctx.currentTime;
      tone.frequency.value = 523;
      // Quiet and short, without modifying the system or player volume.
      level.gain.setValueAtTime(0, now);
      level.gain.linearRampToValueAtTime(.065, now + .06);
      level.gain.linearRampToValueAtTime(0, now + .65);
      tone.connect(level).connect(ctx.destination);
      tone.onended = () => { tone.disconnect(); level.disconnect(); setTesting(false); };
      tone.start(now);
      tone.stop(now + .66);
      window.setTimeout(refresh, 320);
    } catch {
      setTesting(false);
      setMessage("No se pudo reproducir el tono de prueba.");
    }
  }

  const blocked = !sink && status?.sessionKnown && (status.sessionMuted || status.sessionVolume === 0);

  return (
    <div className="mb-5 space-y-4 rounded-[10px] border border-line bg-elevated p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-ink">Salida de audio</p>
          <p className="text-[12px] text-muted">{status?.device ? "Predeterminada de Windows: " + status.device : "Predeterminada del sistema"}</p>
        </div>
        <Button type="button" size="sm" variant="subtle" onClick={() => void testSound()} disabled={testing}>Probar sonido</Button>
      </div>
      {options.length > 0 && (
        <select aria-label="Dispositivo de salida" value={sink}
          onChange={(event) => void selectDevice(event.target.value)}
          className="max-w-full rounded-md border border-line bg-surface px-2 py-1.5 text-sm text-ink">
          <option value="">Predeterminada del sistema</option>
          {options.map(device => <option key={device.deviceId} value={device.deviceId}>{device.label}</option>)}
        </select>
      )}
      {!blocked && status?.sessionKnown && !sink ? <p className="text-[12px] text-muted">Volumen de Stefani en Windows: {status.sessionVolume} %</p> : null}
      {blocked ? <p role="status" className="text-sm text-danger">Stefani está silenciada o al 0 % en el mezclador de Windows.</p> : null}
      {message ? <p role="status" className="text-sm text-muted">{message}</p> : null}
      <Switch label="Normalizar volumen" description="Atenúa las canciones más fuertes sin subir las silenciosas." checked={settings.normalize}
        onChange={(normalize) => setOutput({ normalize })} />
      <Switch label="Audio mono" description="Mezcla ambos canales para escuchar con un solo auricular." checked={settings.mono}
        onChange={(mono) => setOutput({ mono })} />
      <label className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink">
        Balance <input type="range" min={-100} max={100} step={5} value={settings.balance}
          aria-valuetext={settings.balance === 0 ? "Centro" : (settings.balance < 0 ? "Izquierda " : "Derecha ") + Math.abs(settings.balance) + "%"}
          className="w-36 accent-accent" onChange={(event) => setOutput({ balance: event.currentTarget.valueAsNumber })} />
      </label>
      <Switch label="Fundido entre canciones" description="Mezcla tres segundos al final de pistas locales consecutivas. No se activa al saltar una canción."
        checked={settings.crossfade} onChange={(crossfade) => setOutput({ crossfade })} />
    </div>
  );
}
