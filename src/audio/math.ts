/**
 * Procedural audio math. Safe to run in Node without an AudioContext.
 * Frequencies and filter curves are **estimated** class tones, not sampled audio.
 */

import type { UiClassGroup } from "../physics/params";

export interface EngineTone {
  fundamentalHz: number;
  harmonic2: number;
  harmonic3: number;
  filterHz: number;
  gain: number;
}

export interface ClassToneProfile {
  cylinders: number;
  idleHz: number;
  redlineHz: number;
  brightness: number;
}

export const CLASS_TONE: Record<UiClassGroup, ClassToneProfile> = {
  hypercar: { cylinders: 8, idleHz: 62, redlineHz: 310, brightness: 0.72 },
  lmp2: { cylinders: 8, idleHz: 58, redlineHz: 290, brightness: 0.66 },
  lmgt3: { cylinders: 6, idleHz: 54, redlineHz: 250, brightness: 0.58 },
  formula: { cylinders: 4, idleHz: 70, redlineHz: 360, brightness: 0.84 },
  gt500: { cylinders: 6, idleHz: 56, redlineHz: 270, brightness: 0.64 },
  gt300: { cylinders: 6, idleHz: 52, redlineHz: 250, brightness: 0.58 },
  rally1: { cylinders: 4, idleHz: 50, redlineHz: 240, brightness: 0.55 },
  rally2: { cylinders: 4, idleHz: 48, redlineHz: 230, brightness: 0.52 },
  rally3: { cylinders: 4, idleHz: 46, redlineHz: 220, brightness: 0.5 },
  rally4: { cylinders: 4, idleHz: 44, redlineHz: 210, brightness: 0.48 },
  rally5: { cylinders: 3, idleHz: 42, redlineHz: 200, brightness: 0.46 },
  stockcup: { cylinders: 8, idleHz: 50, redlineHz: 240, brightness: 0.54 },
  stock2: { cylinders: 8, idleHz: 48, redlineHz: 220, brightness: 0.5 },
  truck: { cylinders: 8, idleHz: 44, redlineHz: 200, brightness: 0.46 },
};

export function rpmToEngineTone(
  rpm: number,
  idleRpm: number,
  redlineRpm: number,
  throttle: number,
  uiClass: UiClassGroup,
): EngineTone {
  const profile = CLASS_TONE[uiClass];
  const span = Math.max(1, redlineRpm - idleRpm);
  const t = Math.min(1, Math.max(0, (rpm - idleRpm) / span));
  const fundamentalHz = profile.idleHz + (profile.redlineHz - profile.idleHz) * t;
  const load = Math.min(1, Math.max(0, throttle));
  return {
    fundamentalHz,
    harmonic2: fundamentalHz * 2,
    harmonic3: fundamentalHz * 3,
    filterHz: 420 + t * 2400 * profile.brightness + load * 380,
    gain: 0.04 + load * 0.11 + t * 0.05,
  };
}

export function tireScrubGain(slipRatio: number, slipAngleRad: number): number {
  return Math.min(0.22, Math.abs(slipRatio) * 0.18 + Math.abs(slipAngleRad) * 0.35);
}

export function limiterBeepHz(active: boolean, timeS: number): number {
  if (!active) return 0;
  return Math.floor(timeS * 6) % 2 === 0 ? 880 : 0;
}

export function startLightToneHz(lightsLit: number, lightsOut: boolean): number {
  if (lightsOut) return 660;
  if (lightsLit <= 0) return 0;
  return 420 + lightsLit * 40;
}

export function mixGain(master: number, channel: number, muted: boolean): number {
  if (muted) return 0;
  return Math.min(1, Math.max(0, master)) * Math.min(1, Math.max(0, channel));
}
