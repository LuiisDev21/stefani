export interface OutputSettings {
  normalize: boolean;
  mono: boolean;
  balance: number;
  crossfade: boolean;
}

export const DEFAULT_OUTPUT: OutputSettings = { normalize: false, mono: false, balance: 0, crossfade: false };

/** Attenuate only: never turn quiet songs or silence up. */
export function normalizationGain(rms: number): number {
  return Math.max(.355, Math.min(1, .14 / Math.max(rms, .0001)));
}

export function channelLevels(balance: number): [number, number] {
  const b = Math.max(-1, Math.min(1, balance));
  return [b > 0 ? 1-b : 1, b < 0 ? 1+b : 1];
}

export function clampOutput(value: Partial<OutputSettings> | undefined): OutputSettings {
  const raw = Number(value?.balance);
  return {
    normalize: value?.normalize === true, mono: value?.mono === true, crossfade: value?.crossfade === true,
    balance: Number.isFinite(raw) ? Math.max(-100, Math.min(100, raw)) : 0,
  };
}

export class OutputStage {
  readonly input: GainNode;
  readonly output: ChannelMergerNode;
  private readonly meter: AnalyserNode;
  private readonly normal: GainNode;
  private readonly levels: GainNode[];
  private readonly stereo: GainNode;
  private readonly mono: GainNode;
  private readonly buffer = new Float32Array(1024);
  private timer?: number;
  private energy = 0;

  constructor(private readonly ctx: AudioContext) {
    this.input = ctx.createGain();
    this.meter = ctx.createAnalyser();
    this.meter.fftSize = this.buffer.length;
    this.normal = ctx.createGain();
    this.input.connect(this.meter).connect(this.normal);
    this.stereo = ctx.createGain();
    this.mono = ctx.createGain();
    this.mono.channelCount = 1;
    this.mono.channelCountMode = "explicit";
    this.mono.channelInterpretation = "speakers";
    this.mono.gain.value = 0;
    const stereoSplit = ctx.createChannelSplitter(2);
    const mix = ctx.createGain();
    // Explicit two-channel speaker upmix duplicates the mono signal, without
    // collapsing the stereo branch when mono is off.
    mix.channelCount = 2;
    mix.channelCountMode = "explicit";
    this.normal.connect(this.stereo).connect(mix);
    this.normal.connect(this.mono).connect(mix);
    mix.connect(stereoSplit);
    this.output = ctx.createChannelMerger(2);
    this.levels = [ctx.createGain(), ctx.createGain()];
    this.levels.forEach((gain, channel) => {
      stereoSplit.connect(gain, channel);
      gain.connect(this.output, 0, channel);
    });
  }

  apply(settings: OutputSettings) {
    const now = this.ctx.currentTime;
    this.mono.gain.setTargetAtTime(settings.mono ? 1 : 0, now, .016);
    this.stereo.gain.setTargetAtTime(settings.mono ? 0 : 1, now, .016);
    channelLevels(settings.balance / 100).forEach((level, channel) =>
      this.levels[channel].gain.setTargetAtTime(level, now, .02));
    if (!settings.normalize) {
      this.stop();
      this.normal.gain.setTargetAtTime(1, now, .18);
    } else if (this.timer === undefined) {
      this.timer = window.setInterval(() => {
        if (this.ctx.state !== "running" || document.querySelector<HTMLAudioElement>("audio[data-stefani-player]")?.paused !== false) return;
        this.meter.getFloatTimeDomainData(this.buffer);
        let power = 0;
        for (const x of this.buffer) power += x*x;
        const rms = Math.sqrt(power / this.buffer.length);
        if (rms < .01) return;
        this.energy += (rms - this.energy) * (rms > this.energy ? .34 : .075);
        this.normal.gain.setTargetAtTime(normalizationGain(this.energy), this.ctx.currentTime, .24);
      }, 150);
    }
  }

  reset() {
    this.energy = 0;
    this.normal.gain.setTargetAtTime(1, this.ctx.currentTime, .12);
  }

  stop() {
    if (this.timer !== undefined) window.clearInterval(this.timer);
    this.timer = undefined;
    this.energy = 0;
  }
}
