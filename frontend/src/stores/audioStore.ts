import { DEFAULT_OUTPUT, type OutputSettings } from "../audio/outputStage";
/**
 * The player's sound: the equaliser and the spatial engine, kept in one place
 * so the panel in Settings only describes intent and this store decides what
 * that means for the engine and for disk.
 *
 * Every change is applied to the audio graph immediately and written to disk
 * behind a debounce; dragging a slider must not queue forty writes.
 */

import { create } from "zustand";
import { audioEngine } from "../audio/engine";
import {
  AudioSettings,
  CUSTOM_PRESET,
  EQ_BANDS,
  PRESETS,
  SpatialMode,
  SpatialSettings,
  clampAudioSettings,
  defaultAudioSettings,
  presetMatchesBands,
} from "../audio/settings";
import { api } from "../lib/api";
import { isAndroidPlatform } from "../lib/platform";
import { ensureAudioElement, setAudioProcessing } from "./playerStore";

const SAVE_DELAY = 400;

interface AudioState {
  settings: AudioSettings;
  loaded: boolean;
  /** True when this machine cannot run Web Audio at all. */
  unsupported: string | null;
  /** True when Android confirmed the loopback and the Web Audio graph is attached. */
  processingEnabled: boolean;
  hrtf: boolean;

  load: () => Promise<void>;
  setEqEnabled: (enabled: boolean) => void;
  setPreset: (presetId: string) => void;
  setBand: (index: number, gain: number) => void;
  setPreamp: (preamp: number) => void;
  resetEq: () => void;
  setOutput: (settings: Partial<OutputSettings>) => void;

  setSpatialEnabled: (enabled: boolean) => void;
  setSpatialMode: (mode: SpatialMode) => void;
  setSpatial: <K extends keyof SpatialSettings>(key: K, value: SpatialSettings[K]) => void;
  resetSpatial: () => void;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let pending: AudioSettings | null = null;
let lastSaved = "";

function flush(): void {
  if (!pending) return;
  const payload = JSON.stringify(pending);
  pending = null;
  if (payload === lastSaved) return;
  lastSaved = payload;
  void api.saveAudioSettings(payload).catch(() => {
    // A failed write is retried by the next change; the sound never waits.
    lastSaved = "";
  });
}

function persist(settings: AudioSettings): void {
  pending = settings;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = undefined;
    flush();
  }, SAVE_DELAY);
}

// Hiding the window is the last moment to write: a close right after a slider
// move must not cost the user that move.
if (typeof document !== "undefined") {
  const onHide = () => {
    if (document.hidden) {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = undefined;
      flush();
    }
  };
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = undefined;
    flush();
  });
}

function apply(settings: AudioSettings): void {
  audioEngine.apply(settings);
}

export const useAudio = create<AudioState>((set, get) => {
  const commit = (next: AudioSettings) => {
    set({ settings: next });
    apply(next);
    persist(next);
  };

  return {
    settings: defaultAudioSettings(),
    loaded: false,
    unsupported: null,
    processingEnabled: false,
    hrtf: false,

    load: async () => {
      // The element and the graph are built here, once, before the panel is
      // ever opened. On Android the loopback probe decides whether Web Audio
      // can be attached safely; a failed probe keeps native playback.
      let status: { supported: boolean; hrtf: boolean; reason?: string } = {
        supported: false,
        hrtf: false,
        reason: "sin Web Audio",
      };
      if (!isAndroidPlatform()) {
        setAudioProcessing(true);
        status = audioEngine.attach(ensureAudioElement());
        setAudioProcessing(status.supported);
      } else {
        setAudioProcessing(false);
        let reason = "Android no pudo abrir el procesamiento de audio local.";
        try {
          const caps = await api.audioCapabilities();
          if (caps?.processed && caps.probeUrl && typeof fetch === "function") {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 2500);
            try {
              const response = await fetch(caps.probeUrl, {
                mode: "cors",
                cache: "no-store",
                signal: controller.signal,
              });
              if (response.ok) {
                setAudioProcessing(true);
                status = audioEngine.attach(ensureAudioElement());
                if (status.supported) {
                  reason = "";
                } else {
                  setAudioProcessing(false);
                  reason = status.reason ?? "este dispositivo no pudo iniciar el procesamiento de audio";
                }
              } else {
                reason = "el servidor de audio local no respondió";
              }
            } finally {
              clearTimeout(timeout);
            }
          } else if (!caps?.processed && caps?.reason) {
            reason = caps.reason;
          }
        } catch {
          setAudioProcessing(false);
        }
        if (!status.supported) status = { supported: false, hrtf: false, reason };
      }
      set({
        processingEnabled: status.supported,
        unsupported: status.supported ? null : status.reason ?? "sin Web Audio",
        hrtf: status.hrtf,
      });
      let settings = defaultAudioSettings();
      try {
        const stored = await api.audioSettings();
        if (stored?.json) settings = clampAudioSettings(JSON.parse(stored.json));
      } catch {
        // Corrupt or missing: defaults are the safe answer.
      }
      lastSaved = JSON.stringify(settings);
      set({ settings, loaded: true });
      apply(settings);
    },

    setOutput: (patch) => {
      const settings = get().settings;
      commit({ ...settings, output: { ...(settings.output ?? DEFAULT_OUTPUT), ...patch } });
    },

    setEqEnabled: (enabled) => {
      const { eq } = get().settings;
      commit({ ...get().settings, eq: { ...eq, enabled } });
    },

    setPreset: (presetId) => {
      const preset = PRESETS.find((item) => item.id === presetId);
      const { eq } = get().settings;
      if (!preset) return;
      commit({
        ...get().settings,
        eq: { ...eq, enabled: true, preset: preset.id, bands: [...preset.bands], preamp: preset.preamp },
      });
    },

    setBand: (index, gain) => {
      if (index < 0 || index >= EQ_BANDS) return;
      const { eq } = get().settings;
      const bands = [...eq.bands];
      bands[index] = gain;
      const stillPreset = PRESETS.find((preset) => preset.id === eq.preset);
      const preset = stillPreset && presetMatchesBands(stillPreset, bands) ? stillPreset.id : CUSTOM_PRESET;
      commit({ ...get().settings, eq: { ...eq, bands, preset } });
    },

    setPreamp: (preamp) => {
      const { eq } = get().settings;
      commit({ ...get().settings, eq: { ...eq, preamp } });
    },

    resetEq: () => {
      const flat = PRESETS[0];
      commit({
        ...get().settings,
        eq: { enabled: true, preset: flat.id, bands: [...flat.bands], preamp: flat.preamp },
      });
    },

    setSpatialEnabled: (enabled) => {
      const { spatial } = get().settings;
      const mode = enabled && spatial.mode === "off" ? "orbit" : spatial.mode;
      commit({ ...get().settings, spatial: { ...spatial, enabled, mode } });
    },

    setSpatialMode: (mode) => {
      const { spatial } = get().settings;
      commit({
        ...get().settings,
        spatial: { ...spatial, mode, enabled: mode !== "off" },
      });
    },

    setSpatial: (key, value) => {
      const { spatial } = get().settings;
      commit({ ...get().settings, spatial: { ...spatial, [key]: value } });
    },

    resetSpatial: () => {
      const base = defaultAudioSettings().spatial;
      const { spatial } = get().settings;
      commit({ ...get().settings, spatial: { ...base, enabled: spatial.enabled, mode: spatial.mode } });
    },
  };
});
