/**
 * Hybrid Web Audio controller: licensed real engine loops plus procedural layers.
 * Creates nodes only after a user gesture. Safe to construct in Node.
 */

import type { UiClassGroup } from "../physics/params";
import type { SurfaceKind } from "../track/types";
import {
  CLASS_SYNTH,
  kerbRumbleGain,
  limiterBeepHz,
  mixGain,
  rpmToEngineTone,
  shiftThumpGain,
  startLightToneHz,
  surfaceScrub,
  windRushGain,
} from "./math";
import {
  defaultFetch,
  engineLayerMode,
  engineSampleClassFor,
  loadEngineSamplePack,
  mixEngineSamples,
  type EngineLayerMode,
  type EngineSampleClass,
  type LoadedEnginePack,
} from "./samples";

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
  carId?: string;
  sampleClass?: EngineSampleClass;
  slipRatio: number;
  slipAngleRad: number;
  rain01: number;
  speedMS: number;
  limiterOn: boolean;
  timeS: number;
  lightsLit: number;
  lightsOut: boolean;
  onKerb: boolean;
  surface?: SurfaceKind;
  ersDeployW?: number;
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
  engineLayer: EngineLayerMode = "procedural";
  sampleClass: EngineSampleClass | null = null;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private proceduralGain: GainNode | null = null;
  private sampleGain: GainNode | null = null;
  private sampleFilter: BiquadFilterNode | null = null;
  private loopGain: GainNode | null = null;
  private idleGain: GainNode | null = null;
  private loopSource: AudioBufferSourceNode | null = null;
  private idleSource: AudioBufferSourceNode | null = null;
  private loadedPack: LoadedEnginePack | null = null;
  private loadingClass: EngineSampleClass | null = null;
  private sampleFailedClass: EngineSampleClass | null = null;
  private sampleGeneration = 0;
  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private oscC: OscillatorNode | null = null;
  private oscD: OscillatorNode | null = null;
  private harmB: GainNode | null = null;
  private harmC: GainNode | null = null;
  private harmD: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private hybridOsc: OscillatorNode | null = null;
  private hybridGain: GainNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private kerbGain: GainNode | null = null;
  private crackleGain: GainNode | null = null;
  private wasteGain: GainNode | null = null;
  private thumpOsc: OscillatorNode | null = null;
  private thumpGain: GainNode | null = null;
  private beepGain: GainNode | null = null;
  private beepOsc: OscillatorNode | null = null;
  private lastGear = 1;
  private lastThrottle = 0;
  private shiftCutLeftS = 0;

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
    const sampleClass = engineSampleClassFor({
      uiClass: input.uiClass,
      carId: input.carId,
      sampleClass: input.sampleClass,
    });
    this.sampleClass = sampleClass;
    if (
      !this.unlocked ||
      !this.ctx ||
      !this.oscA ||
      !this.oscB ||
      !this.oscC ||
      !this.oscD ||
      !this.filter ||
      !this.engineGain
    ) {
      this.engineLayer = "procedural";
      return;
    }
    const profile = CLASS_SYNTH[input.uiClass];
    const tone = rpmToEngineTone(input.rpm, input.idleRpm, input.redlineRpm, input.throttle, input.uiClass, {
      ersDeployW: input.ersDeployW ?? 0,
      previousThrottle: this.lastThrottle,
    });
    const now = this.ctx.currentTime;
    this.ensureSamples(sampleClass);
    this.oscA.frequency.setTargetAtTime(tone.fundamentalHz, now, 0.03);
    this.oscB.frequency.setTargetAtTime(tone.harmonic2, now, 0.03);
    this.oscC.frequency.setTargetAtTime(tone.harmonic3, now, 0.03);
    this.oscD.frequency.setTargetAtTime(tone.harmonic4, now, 0.03);
    this.harmB?.gain.setTargetAtTime(profile.harmonic2Gain, now, 0.04);
    this.harmC?.gain.setTargetAtTime(profile.harmonic3Gain, now, 0.04);
    this.harmD?.gain.setTargetAtTime(profile.harmonic4Gain, now, 0.04);
    this.filter.frequency.setTargetAtTime(tone.filterHz * (0.72 + profile.lowEnd * 0.2), now, 0.04);
    this.filter.Q.setTargetAtTime(0.7 + profile.brightness * 0.8, now, 0.05);

    const shifted = gear !== this.lastGear;
    if (shifted) this.shiftCutLeftS = tone.shiftCutS;
    this.lastGear = gear;
    const shiftDip = this.shiftCutLeftS > 0 ? 0.42 : 1;
    this.shiftCutLeftS = Math.max(0, this.shiftCutLeftS - 1 / 60);
    this.engineGain.gain.setTargetAtTime(tone.gain * shiftDip, now, 0.035);
    this.applyEngineLayer(input, shiftDip, now);

    if (this.hybridOsc && this.hybridGain) {
      this.hybridOsc.frequency.setTargetAtTime(Math.max(40, tone.hybridHz), now, 0.04);
      this.hybridGain.gain.setTargetAtTime(tone.hybridGain, now, 0.05);
    }
    if (this.turboOsc && this.turboGain) {
      this.turboOsc.frequency.setTargetAtTime(Math.max(40, tone.turboHz), now, 0.05);
      this.turboGain.gain.setTargetAtTime(tone.turboGain, now, 0.06);
    }

    const surface = input.surface ?? (input.onKerb ? "kerb" : "asphalt");
    const scrub = surfaceScrub(input.slipRatio, input.slipAngleRad, surface, input.rain01, input.speedMS);
    if (this.tireGain && this.tireFilter) {
      this.tireFilter.frequency.setTargetAtTime(scrub.filterHz, now, 0.05);
      this.tireFilter.Q.setTargetAtTime(scrub.q, now, 0.05);
      this.tireGain.gain.setTargetAtTime(scrub.gain, now, 0.05);
    }
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(windRushGain(input.speedMS), now, 0.08);
    }
    if (this.kerbGain) {
      this.kerbGain.gain.setTargetAtTime(kerbRumbleGain(input.onKerb, input.speedMS), now, 0.04);
    }
    if (this.crackleGain) {
      const pulse = tone.crackleGain > 0 && Math.floor(input.timeS * 28) % 3 === 0 ? 1 : 0.25;
      this.crackleGain.gain.setTargetAtTime(tone.crackleGain * pulse, now, 0.02);
    }
    if (this.wasteGain) {
      const flutter = tone.wastegateGain > 0 ? 0.45 + 0.55 * Math.abs(Math.sin(input.timeS * 42)) : 0;
      this.wasteGain.gain.setTargetAtTime(tone.wastegateGain * flutter, now, 0.02);
    }
    if (this.thumpGain && this.thumpOsc) {
      const thump = shiftThumpGain(shifted, tone.family);
      this.thumpOsc.frequency.setTargetAtTime(tone.family === "stock" ? 58 : 92, now, 0.01);
      this.thumpGain.gain.setTargetAtTime(thump, now, 0.01);
      if (!shifted) this.thumpGain.gain.setTargetAtTime(0, now, 0.05);
    }
    if (this.beepOsc && this.beepGain) {
      const beep = limiterBeepHz(input.limiterOn, input.timeS) || startLightToneHz(input.lightsLit, input.lightsOut);
      this.beepOsc.frequency.setTargetAtTime(Math.max(1, beep || 440), now, 0.01);
      this.beepGain.gain.setTargetAtTime(beep > 0 ? 0.05 : 0, now, 0.01);
    }
    this.lastThrottle = input.throttle;
  }

  teardown(): void {
    try {
      this.oscA?.stop();
      this.oscB?.stop();
      this.oscC?.stop();
      this.oscD?.stop();
      this.hybridOsc?.stop();
      this.turboOsc?.stop();
      this.thumpOsc?.stop();
      this.beepOsc?.stop();
      this.stopSampleVoices();
    } catch {
      // Oscillators may already be stopped.
    }
    void this.ctx?.close();
    this.ctx = null;
    this.unlocked = false;
    this.engineLayer = "procedural";
    this.sampleClass = null;
    this.oscA = this.oscB = this.oscC = this.oscD = this.hybridOsc = this.turboOsc = this.thumpOsc = this.beepOsc = null;
    this.master = this.engineGain = this.sfxGain = this.tireGain = this.windGain = this.kerbGain = null;
    this.crackleGain = this.wasteGain = this.hybridGain = this.turboGain = this.thumpGain = this.beepGain = null;
    this.harmB = this.harmC = this.harmD = null;
    this.filter = this.tireFilter = this.sampleFilter = null;
    this.proceduralGain = this.sampleGain = this.loopGain = this.idleGain = null;
    this.loopSource = this.idleSource = null;
    this.loadedPack = null;
    this.loadingClass = null;
    this.sampleFailedClass = null;
    this.sampleGeneration += 1;
    this.lastThrottle = 0;
    this.shiftCutLeftS = 0;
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
    this.oscD = ctx.createOscillator();
    this.oscA.type = "sawtooth";
    this.oscB.type = "square";
    this.oscC.type = "triangle";
    this.oscD.type = "sawtooth";
    this.harmB = ctx.createGain();
    this.harmC = ctx.createGain();
    this.harmD = ctx.createGain();
    this.harmB.gain.value = 0.6;
    this.harmC.gain.value = 0.35;
    this.harmD.gain.value = 0.18;
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeShaperCurve();
    this.oscA.connect(this.filter);
    this.oscB.connect(this.harmB);
    this.harmB.connect(this.filter);
    this.oscC.connect(this.harmC);
    this.harmC.connect(this.filter);
    this.oscD.connect(this.harmD);
    this.harmD.connect(this.filter);
    this.filter.connect(shaper);
    this.proceduralGain = ctx.createGain();
    this.proceduralGain.gain.value = 1;
    shaper.connect(this.proceduralGain);
    this.proceduralGain.connect(this.engineGain);

    this.sampleFilter = ctx.createBiquadFilter();
    this.sampleFilter.type = "lowpass";
    this.sampleFilter.frequency.value = 1200;
    this.sampleFilter.Q.value = 0.9;
    this.loopGain = ctx.createGain();
    this.idleGain = ctx.createGain();
    this.sampleGain = ctx.createGain();
    this.loopGain.gain.value = 1;
    this.idleGain.gain.value = 0;
    this.sampleGain.gain.value = 0;
    this.loopGain.connect(this.sampleFilter);
    this.idleGain.connect(this.sampleFilter);
    this.sampleFilter.connect(this.sampleGain);
    this.sampleGain.connect(this.engineGain);
    this.engineGain.connect(this.master);

    this.hybridOsc = ctx.createOscillator();
    this.hybridOsc.type = "sine";
    this.hybridGain = ctx.createGain();
    this.hybridGain.gain.value = 0;
    this.hybridOsc.connect(this.hybridGain);
    this.hybridGain.connect(this.engineGain);

    this.turboOsc = ctx.createOscillator();
    this.turboOsc.type = "sine";
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.engineGain);

    const noiseBuffer = makeNoiseBuffer(ctx);
    this.tireFilter = ctx.createBiquadFilter();
    this.tireFilter.type = "bandpass";
    this.tireFilter.frequency.value = 1400;
    this.tireGain = ctx.createGain();
    this.tireGain.gain.value = 0;
    connectNoise(ctx, noiseBuffer, this.tireFilter, this.tireGain, this.sfxGain);

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "highpass";
    windFilter.frequency.value = 1800;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    connectNoise(ctx, noiseBuffer, windFilter, this.windGain, this.sfxGain);

    const kerbFilter = ctx.createBiquadFilter();
    kerbFilter.type = "lowpass";
    kerbFilter.frequency.value = 220;
    this.kerbGain = ctx.createGain();
    this.kerbGain.gain.value = 0;
    connectNoise(ctx, noiseBuffer, kerbFilter, this.kerbGain, this.sfxGain);

    const crackleFilter = ctx.createBiquadFilter();
    crackleFilter.type = "bandpass";
    crackleFilter.frequency.value = 2400;
    crackleFilter.Q.value = 1.4;
    this.crackleGain = ctx.createGain();
    this.crackleGain.gain.value = 0;
    connectNoise(ctx, noiseBuffer, crackleFilter, this.crackleGain, this.sfxGain);

    const wasteFilter = ctx.createBiquadFilter();
    wasteFilter.type = "highpass";
    wasteFilter.frequency.value = 2800;
    this.wasteGain = ctx.createGain();
    this.wasteGain.gain.value = 0;
    connectNoise(ctx, noiseBuffer, wasteFilter, this.wasteGain, this.sfxGain);

    this.thumpOsc = ctx.createOscillator();
    this.thumpOsc.type = "sine";
    this.thumpGain = ctx.createGain();
    this.thumpGain.gain.value = 0;
    this.thumpOsc.connect(this.thumpGain);
    this.thumpGain.connect(this.sfxGain);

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
    this.oscD.start();
    this.hybridOsc.start();
    this.turboOsc.start();
    this.thumpOsc.start();
    this.beepOsc.start();
    this.applyVolumes();
  }

  private applyEngineLayer(input: AudioDriveInput, shiftDip: number, now: number): void {
    const samplesReady = this.loadedPack != null && this.loadedPack.sampleClass === this.sampleClass;
    this.engineLayer = engineLayerMode(samplesReady);
    if (!this.proceduralGain || !this.sampleGain || !this.sampleFilter || !this.loopGain || !this.idleGain) {
      return;
    }
    if (!samplesReady || !this.loadedPack) {
      this.proceduralGain.gain.setTargetAtTime(1, now, 0.05);
      this.sampleGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }
    const mix = mixEngineSamples(
      input.rpm,
      input.idleRpm,
      input.redlineRpm,
      input.throttle,
      this.loadedPack.idle != null,
      shiftDip,
    );
    this.proceduralGain.gain.setTargetAtTime(0, now, 0.06);
    this.sampleGain.gain.setTargetAtTime(mix.gain, now, 0.04);
    this.loopGain.gain.setTargetAtTime(mix.loopWeight, now, 0.05);
    this.idleGain.gain.setTargetAtTime(mix.idleWeight, now, 0.05);
    this.sampleFilter.type = mix.filterType;
    this.sampleFilter.frequency.setTargetAtTime(mix.filterHz, now, 0.04);
    this.sampleFilter.Q.setTargetAtTime(mix.filterQ, now, 0.05);
    this.loopSource?.playbackRate.setTargetAtTime(mix.playbackRate, now, 0.04);
    this.idleSource?.playbackRate.setTargetAtTime(0.92 + mix.normalizedRpm * 0.28, now, 0.05);
  }

  private ensureSamples(sampleClass: EngineSampleClass): void {
    if (!this.ctx || !this.unlocked) return;
    if (this.loadedPack?.sampleClass === sampleClass) return;
    if (this.loadingClass === sampleClass) return;
    if (this.sampleFailedClass === sampleClass) return;
    if (this.loadedPack && this.loadedPack.sampleClass !== sampleClass) {
      this.stopSampleVoices();
      this.loadedPack = null;
      this.engineLayer = "procedural";
    }
    const fetchFn = defaultFetch();
    if (!fetchFn) {
      this.sampleFailedClass = sampleClass;
      this.engineLayer = "procedural";
      return;
    }
    const generation = ++this.sampleGeneration;
    this.loadingClass = sampleClass;
    const ctx = this.ctx;
    void loadEngineSamplePack(sampleClass, fetchFn, (data) => ctx.decodeAudioData(data.slice(0))).then((pack) => {
      if (generation !== this.sampleGeneration || this.ctx !== ctx) return;
      this.loadingClass = null;
      if (!pack) {
        this.sampleFailedClass = sampleClass;
        this.engineLayer = "procedural";
        this.stopSampleVoices();
        this.loadedPack = null;
        return;
      }
      this.sampleFailedClass = null;
      this.loadedPack = pack;
      this.startSampleVoices(pack);
    });
  }

  private startSampleVoices(pack: LoadedEnginePack): void {
    if (!this.ctx || !this.loopGain || !this.idleGain) return;
    this.stopSampleVoices();
    this.loopSource = this.ctx.createBufferSource();
    this.loopSource.buffer = pack.loop.buffer;
    this.loopSource.loop = true;
    this.loopSource.connect(this.loopGain);
    this.loopSource.start();
    if (pack.idle) {
      this.idleSource = this.ctx.createBufferSource();
      this.idleSource.buffer = pack.idle.buffer;
      this.idleSource.loop = true;
      this.idleSource.connect(this.idleGain);
      this.idleSource.start();
    }
  }

  private stopSampleVoices(): void {
    try {
      this.loopSource?.stop();
      this.idleSource?.stop();
    } catch {
      // Buffer sources may already be stopped.
    }
    this.loopSource?.disconnect();
    this.idleSource?.disconnect();
    this.loopSource = null;
    this.idleSource = null;
  }
}

function connectNoise(
  ctx: AudioContext,
  buffer: AudioBuffer,
  filter: BiquadFilterNode,
  gain: GainNode,
  dest: GainNode,
): void {
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  noise.start();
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
