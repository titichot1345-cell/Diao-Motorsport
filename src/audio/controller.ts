/**
 * Zero-dependency Web Audio controller.
 * Creates oscillators only after a user gesture. Safe to construct in Node.
 */

import type { UiClassGroup } from "../physics/params";
import {
  limiterBeepHz,
  mixGain,
  rpmToEngineTone,
  startLightToneHz,
  tireScrubGain,
} from "./math";

export interface AudioVolumes {
  master: number;
  engine: number;
  sfx: number;
  muted: boolean;
}

export const DEFAULT_AUDIO_VOLUMES: AudioVolumes = {
  master: 0.8,
  engine: 0.75,
  sfx: 0.7,
  muted: false,
};

export interface AudioDriveInput {
  rpm: number;
  idleRpm: number;
  redlineRpm: number;
  throttle: number;
  uiClass: UiClassGroup;
  slipRatio: number;
  slipAngleRad: number;
  rain01: number;
  speedMS: number;
  limiterOn: boolean;
  timeS: number;
  lightsLit: number;
  lightsOut: boolean;
  onKerb: boolean;
}

type AudioContextCtor = new () => AudioContext;

function audioContextCtor(): AudioContextCtor | null {
  const host = globalThis as typeof globalThis & {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return host.AudioContext ?? host.webkitAudioContext ?? null;
}

export class AudioController {
  volumes: AudioVolumes = { ...DEFAULT_AUDIO_VOLUMES };
  unlocked = false;
  available = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private oscC: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private noiseGain: GainNode | null = null;
  private beepGain: GainNode | null = null;
  private beepOsc: OscillatorNode | null = null;
  private lastGear = 1;

  constructor() {
    this.available = audioContextCtor() != null;
  }

  async unlock(): Promise<boolean> {
    const Ctor = audioContextCtor();
    if (!Ctor) return false;
    if (!this.ctx) this.build(new Ctor());
    if (this.ctx && this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    this.unlocked = this.ctx?.state === "running";
    this.applyVolumes();
    return this.unlocked;
  }

  setVolumes(volumes: Partial<AudioVolumes>): void {
    this.volumes = { ...this.volumes, ...volumes };
    this.applyVolumes();
  }

  update(input: AudioDriveInput, gear: number): void {
    if (!this.unlocked || !this.ctx || !this.oscA || !this.oscB || !this.oscC || !this.filter || !this.engineGain) {
      return;
    }
    const tone = rpmToEngineTone(input.rpm, input.idleRpm, input.redlineRpm, input.throttle, input.uiClass);
    const now = this.ctx.currentTime;
    this.oscA.frequency.setTargetAtTime(tone.fundamentalHz, now, 0.03);
    this.oscB.frequency.setTargetAtTime(tone.harmonic2, now, 0.03);
    this.oscC.frequency.setTargetAtTime(tone.harmonic3, now, 0.03);
    this.filter.frequency.setTargetAtTime(tone.filterHz, now, 0.04);
    const shiftDip = gear !== this.lastGear ? 0.55 : 1;
    this.lastGear = gear;
    this.engineGain.gain.setTargetAtTime(tone.gain * shiftDip, now, 0.04);

    if (this.noiseGain) {
      const scrub = tireScrubGain(input.slipRatio, input.slipAngleRad);
      const rain = input.rain01 * 0.08;
      const wind = Math.min(0.07, input.speedMS * 0.0011);
      const kerb = input.onKerb ? 0.06 : 0;
      this.noiseGain.gain.setTargetAtTime(scrub + rain + wind + kerb, now, 0.05);
    }
    if (this.beepOsc && this.beepGain) {
      const beep = limiterBeepHz(input.limiterOn, input.timeS) || startLightToneHz(input.lightsLit, input.lightsOut);
      this.beepOsc.frequency.setTargetAtTime(Math.max(1, beep || 440), now, 0.01);
      this.beepGain.gain.setTargetAtTime(beep > 0 ? 0.05 : 0, now, 0.01);
    }
  }

  teardown(): void {
    try {
      this.oscA?.stop();
      this.oscB?.stop();
      this.oscC?.stop();
      this.beepOsc?.stop();
    } catch {
      // Oscillators may already be stopped.
    }
    void this.ctx?.close();
    this.ctx = null;
    this.unlocked = false;
    this.oscA = this.oscB = this.oscC = this.beepOsc = null;
    this.master = this.engineGain = this.sfxGain = this.noiseGain = this.beepGain = null;
    this.filter = null;
  }

  private applyVolumes(): void {
    if (!this.master || !this.engineGain || !this.sfxGain) return;
    this.master.gain.value = mixGain(this.volumes.master, 1, this.volumes.muted);
    this.engineGain.gain.value = mixGain(1, this.volumes.engine, false);
    this.sfxGain.gain.value = mixGain(1, this.volumes.sfx, false);
  }

  private build(ctx: AudioContext): void {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.engineGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.oscA = ctx.createOscillator();
    this.oscB = ctx.createOscillator();
    this.oscC = ctx.createOscillator();
    this.oscA.type = "sawtooth";
    this.oscB.type = "square";
    this.oscC.type = "triangle";
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeShaperCurve();
    this.oscA.connect(this.filter);
    this.oscB.connect(this.filter);
    this.oscC.connect(this.filter);
    this.filter.connect(shaper);
    shaper.connect(this.engineGain);
    this.engineGain.connect(this.master);

    const noise = ctx.createBufferSource();
    noise.buffer = makeNoiseBuffer(ctx);
    noise.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.value = 1400;
    this.noiseGain = ctx.createGain();
    this.noiseGain.gain.value = 0;
    noise.connect(noiseFilter);
    noiseFilter.connect(this.noiseGain);
    this.noiseGain.connect(this.sfxGain);
    this.sfxGain.connect(this.master);
    this.master.connect(ctx.destination);

    this.beepOsc = ctx.createOscillator();
    this.beepOsc.type = "square";
    this.beepGain = ctx.createGain();
    this.beepGain.gain.value = 0;
    this.beepOsc.connect(this.beepGain);
    this.beepGain.connect(this.sfxGain);

    this.oscA.start();
    this.oscB.start();
    this.oscC.start();
    noise.start();
    this.beepOsc.start();
    this.applyVolumes();
  }
}

function makeShaperCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(256 * 4));
  for (let i = 0; i < curve.length; i += 1) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 1.6);
  }
  return curve;
}

function makeNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}
