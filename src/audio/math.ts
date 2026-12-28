/**
 * Procedural audio math. Safe to run in Node without an AudioContext.
 * Frequencies and filter curves are **estimated** class tones used as fallback
 * and as supporting layers under licensed real engine loops.
 */

import type { UiClassGroup } from "../physics/params";
import type { SurfaceKind } from "../track/types";

export type EngineFamily = "formula" | "hypercar" | "lmgt3" | "supergt" | "rally" | "stock";

export type SurfaceScrubKind = "squeal" | "crunch" | "hush" | "hiss" | "rumble";

export interface EngineTone {
  fundamentalHz: number;
  harmonic2: number;
  harmonic3: number;
  harmonic4: number;
  filterHz: number;
  gain: number;
  family: EngineFamily;
  hybridHz: number;
  hybridGain: number;
  turboHz: number;
  turboGain: number;
  crackleGain: number;
  wastegateGain: number;
  shiftCutS: number;
  lowEnd: number;
}

export interface ClassToneProfile {
  cylinders: number;
  idleHz: number;
  redlineHz: number;
  brightness: number;
}

export interface ClassSynthProfile extends ClassToneProfile {
  family: EngineFamily;
  harmonic2Gain: number;
  harmonic3Gain: number;
  harmonic4Gain: number;
  hybridWhine: boolean;
  turbo: boolean;
  crackleOnLift: boolean;
  wastegateFlutter: boolean;
  shiftCutS: number;
  lowEnd: number;
}

export interface EngineToneExtras {
  ersDeployW?: number;
  previousThrottle?: number;
}

export interface SurfaceScrub {
  kind: SurfaceScrubKind;
  filterHz: number;
  q: number;
  gain: number;
}

export interface WheelSlipSample {
  slipRatio: number;
  slipAngleRad: number;
}

const FAMILY_BY_CLASS: Record<UiClassGroup, EngineFamily> = {
  formula: "formula",
  hypercar: "hypercar",
  lmp2: "hypercar",
  lmgt3: "lmgt3",
  gt500: "supergt",
  gt300: "supergt",
  rally1: "rally",
  rally2: "rally",
  rally3: "rally",
  rally4: "rally",
  rally5: "rally",
  stockcup: "stock",
  stock2: "stock",
  truck: "stock",
};

export const CLASS_SYNTH: Record<UiClassGroup, ClassSynthProfile> = {
  hypercar: {
    family: "hypercar",
    cylinders: 8,
    idleHz: 62,
    redlineHz: 310,
    brightness: 0.72,
    harmonic2Gain: 0.62,
    harmonic3Gain: 0.38,
    harmonic4Gain: 0.22,
    hybridWhine: true,
    turbo: false,
    crackleOnLift: false,
    wastegateFlutter: false,
    shiftCutS: 0.055,
    lowEnd: 0.58,
  },
  lmp2: {
    family: "hypercar",
    cylinders: 8,
    idleHz: 58,
    redlineHz: 290,
    brightness: 0.66,
    harmonic2Gain: 0.58,
    harmonic3Gain: 0.34,
    harmonic4Gain: 0.18,
    hybridWhine: false,
    turbo: false,
    crackleOnLift: false,
    wastegateFlutter: false,
    shiftCutS: 0.06,
    lowEnd: 0.56,
  },
  lmgt3: {
    family: "lmgt3",
    cylinders: 6,
    idleHz: 54,
    redlineHz: 250,
    brightness: 0.58,
    harmonic2Gain: 0.7,
    harmonic3Gain: 0.42,
    harmonic4Gain: 0.16,
    hybridWhine: false,
    turbo: false,
    crackleOnLift: true,
    wastegateFlutter: false,
    shiftCutS: 0.07,
    lowEnd: 0.62,
  },
  formula: {
    family: "formula",
    cylinders: 4,
    idleHz: 70,
    redlineHz: 360,
    brightness: 0.84,
    harmonic2Gain: 0.78,
    harmonic3Gain: 0.64,
    harmonic4Gain: 0.52,
    hybridWhine: true,
    turbo: false,
    crackleOnLift: false,
    wastegateFlutter: false,
    shiftCutS: 0.028,
    lowEnd: 0.28,
  },
  gt500: {
    family: "supergt",
    cylinders: 6,
    idleHz: 56,
    redlineHz: 270,
    brightness: 0.64,
    harmonic2Gain: 0.68,
    harmonic3Gain: 0.4,
    harmonic4Gain: 0.18,
    hybridWhine: false,
    turbo: false,
    crackleOnLift: true,
    wastegateFlutter: false,
    shiftCutS: 0.065,
    lowEnd: 0.6,
  },
  gt300: {
    family: "supergt",
    cylinders: 6,
    idleHz: 52,
    redlineHz: 250,
    brightness: 0.58,
    harmonic2Gain: 0.66,
    harmonic3Gain: 0.38,
    harmonic4Gain: 0.15,
    hybridWhine: false,
    turbo: false,
    crackleOnLift: true,
    wastegateFlutter: false,
    shiftCutS: 0.07,
    lowEnd: 0.61,
  },
  rally1: {
    family: "rally",
    cylinders: 4,
    idleHz: 50,
    redlineHz: 240,
    brightness: 0.55,
    harmonic2Gain: 0.54,
    harmonic3Gain: 0.3,
    harmonic4Gain: 0.12,
    hybridWhine: true,
    turbo: true,
    crackleOnLift: false,
    wastegateFlutter: true,
    shiftCutS: 0.075,
    lowEnd: 0.5,
  },
  rally2: {
    family: "rally",
    cylinders: 4,
    idleHz: 48,
    redlineHz: 230,
    brightness: 0.52,
    harmonic2Gain: 0.52,
    harmonic3Gain: 0.28,
    harmonic4Gain: 0.11,
    hybridWhine: false,
    turbo: true,
    crackleOnLift: false,
    wastegateFlutter: true,
    shiftCutS: 0.08,
    lowEnd: 0.5,
  },
  rally3: {
    family: "rally",
    cylinders: 4,
    idleHz: 46,
    redlineHz: 220,
    brightness: 0.5,
    harmonic2Gain: 0.5,
    harmonic3Gain: 0.26,
    harmonic4Gain: 0.1,
    hybridWhine: false,
    turbo: true,
    crackleOnLift: false,
    wastegateFlutter: true,
    shiftCutS: 0.082,
    lowEnd: 0.49,
  },
  rally4: {
    family: "rally",
    cylinders: 4,
    idleHz: 44,
    redlineHz: 210,
    brightness: 0.48,
    harmonic2Gain: 0.48,
    harmonic3Gain: 0.24,
    harmonic4Gain: 0.09,
    hybridWhine: false,
    turbo: true,
    crackleOnLift: false,
    wastegateFlutter: true,
    shiftCutS: 0.085,
    lowEnd: 0.48,
  },
  rally5: {
    family: "rally",
    cylinders: 3,
    idleHz: 42,
    redlineHz: 200,
    brightness: 0.46,
    harmonic2Gain: 0.46,
    harmonic3Gain: 0.22,
    harmonic4Gain: 0.08,
    hybridWhine: false,
    turbo: true,
    crackleOnLift: false,
    wastegateFlutter: true,
    shiftCutS: 0.088,
    lowEnd: 0.47,
  },
  stockcup: {
    family: "stock",
    cylinders: 8,
    idleHz: 50,
    redlineHz: 240,
    brightness: 0.54,
    harmonic2Gain: 0.74,
    harmonic3Gain: 0.28,
    harmonic4Gain: 0.08,
    hybridWhine: false,
    turbo: false,
    crackleOnLift: false,
    wastegateFlutter: false,
    shiftCutS: 0.09,
    lowEnd: 0.86,
  },
  stock2: {
    family: "stock",
    cylinders: 8,
    idleHz: 48,
    redlineHz: 220,
    brightness: 0.5,
    harmonic2Gain: 0.72,
    harmonic3Gain: 0.26,
    harmonic4Gain: 0.07,
    hybridWhine: false,
    turbo: false,
    crackleOnLift: false,
    wastegateFlutter: false,
    shiftCutS: 0.095,
    lowEnd: 0.88,
  },
  truck: {
    family: "stock",
    cylinders: 8,
    idleHz: 44,
    redlineHz: 200,
    brightness: 0.46,
    harmonic2Gain: 0.7,
    harmonic3Gain: 0.24,
    harmonic4Gain: 0.06,
    hybridWhine: false,
    turbo: false,
    crackleOnLift: false,
    wastegateFlutter: false,
    shiftCutS: 0.1,
    lowEnd: 0.92,
  },
};

export const CLASS_TONE: Record<UiClassGroup, ClassToneProfile> = {
  hypercar: toneOf("hypercar"),
  lmp2: toneOf("lmp2"),
  lmgt3: toneOf("lmgt3"),
  formula: toneOf("formula"),
  gt500: toneOf("gt500"),
  gt300: toneOf("gt300"),
  rally1: toneOf("rally1"),
  rally2: toneOf("rally2"),
  rally3: toneOf("rally3"),
  rally4: toneOf("rally4"),
  rally5: toneOf("rally5"),
  stockcup: toneOf("stockcup"),
  stock2: toneOf("stock2"),
  truck: toneOf("truck"),
};

function toneOf(uiClass: UiClassGroup): ClassToneProfile {
  const profile = CLASS_SYNTH[uiClass];
  return {
    cylinders: profile.cylinders,
    idleHz: profile.idleHz,
    redlineHz: profile.redlineHz,
    brightness: profile.brightness,
  };
}

export function engineFamilyFor(uiClass: UiClassGroup): EngineFamily {
  return FAMILY_BY_CLASS[uiClass];
}

export function liftAmount(throttle: number, previousThrottle: number): number {
  return Math.min(1, Math.max(0, previousThrottle - throttle));
}

export function rpmToEngineTone(
  rpm: number,
  idleRpm: number,
  redlineRpm: number,
  throttle: number,
  uiClass: UiClassGroup,
  extras: EngineToneExtras = {},
): EngineTone {
  const profile = CLASS_SYNTH[uiClass];
  const span = Math.max(1, redlineRpm - idleRpm);
  const t = Math.min(1, Math.max(0, (rpm - idleRpm) / span));
  const fundamentalHz = profile.idleHz + (profile.redlineHz - profile.idleHz) * t;
  const load = Math.min(1, Math.max(0, throttle));
  const previous = extras.previousThrottle ?? load;
  const lift = liftAmount(load, previous);
  const ersW = Math.max(0, extras.ersDeployW ?? 0);
  const hybridGain = profile.hybridWhine ? Math.min(0.09, ersW / 220000 * 0.07 + (uiClass === "formula" ? t * 0.012 : 0)) : 0;
  const turboGain = profile.turbo ? 0.012 + t * 0.05 * (0.35 + load * 0.65) : 0;
  return {
    fundamentalHz,
    harmonic2: fundamentalHz * 2,
    harmonic3: fundamentalHz * 3,
    harmonic4: fundamentalHz * 4,
    filterHz: 420 + t * 2400 * profile.brightness + load * 380,
    gain: 0.04 + load * 0.11 + t * 0.05 + profile.lowEnd * 0.02,
    family: profile.family,
    hybridHz: 920 + t * 1680 + Math.min(1, ersW / 200000) * 420,
    hybridGain,
    turboHz: 1400 + t * 2600 + load * 400,
    turboGain,
    crackleGain: profile.crackleOnLift ? lift * (0.04 + t * 0.05) : 0,
    wastegateGain: profile.wastegateFlutter ? lift * (0.035 + t * 0.04) : 0,
    shiftCutS: profile.shiftCutS,
    lowEnd: profile.lowEnd,
  };
}

export function tireScrubGain(slipRatio: number, slipAngleRad: number): number {
  return Math.min(0.22, Math.abs(slipRatio) * 0.18 + Math.abs(slipAngleRad) * 0.35);
}

export function surfaceScrub(
  slipRatio: number,
  slipAngleRad: number,
  surface: SurfaceKind,
  wet01: number,
  speedMS: number,
): SurfaceScrub {
  const slip = tireScrubGain(slipRatio, slipAngleRad);
  const speed = Math.max(0, speedMS);
  const wet = Math.min(1, Math.max(0, wet01));
  if (slip <= 0.004 || speed < 1.2) {
    return { kind: wet > 0.2 ? "hiss" : "squeal", filterHz: 1400, q: 1.1, gain: 0 };
  }
  if (wet > 0.22 && (surface === "asphalt" || surface === "concrete" || surface === "kerb")) {
    return {
      kind: "hiss",
      filterHz: 2100 + speed * 8,
      q: 0.7,
      gain: Math.min(0.2, slip * 0.72 + wet * 0.04),
    };
  }
  switch (surface) {
    case "gravel":
    case "dirt":
    case "grass":
      return {
        kind: "crunch",
        filterHz: 620 + speed * 6,
        q: 0.55,
        gain: Math.min(0.2, slip * 0.9 + 0.01),
      };
    case "snow":
      return {
        kind: "hush",
        filterHz: 480 + speed * 4,
        q: 0.45,
        gain: Math.min(0.12, slip * 0.48),
      };
    case "ice":
      return {
        kind: "hiss",
        filterHz: 2600,
        q: 0.85,
        gain: Math.min(0.1, slip * 0.4),
      };
    case "kerb":
      return {
        kind: "rumble",
        filterHz: 180 + speed * 3,
        q: 0.8,
        gain: Math.min(0.18, slip * 0.55 + 0.03),
      };
    default:
      return {
        kind: "squeal",
        filterHz: 1450 + Math.abs(slipAngleRad) * 900 + speed * 4,
        q: 2.4,
        gain: Math.min(0.22, slip),
      };
  }
}

export function windRushGain(speedMS: number): number {
  const speed = Math.max(0, speedMS);
  if (speed < 8) return 0;
  return Math.min(0.09, (speed - 8) * 0.00155);
}

export function kerbRumbleGain(onKerb: boolean, speedMS: number): number {
  if (!onKerb) return 0;
  return Math.min(0.11, 0.025 + Math.max(0, speedMS) * 0.0018);
}

export function shiftThumpGain(shifted: boolean, family: EngineFamily): number {
  if (!shifted) return 0;
  if (family === "stock") return 0.09;
  if (family === "formula") return 0.045;
  if (family === "rally") return 0.06;
  return 0.07;
}

export function peakDriveSlip(wheels: readonly WheelSlipSample[]): WheelSlipSample {
  let slipRatio = 0;
  let slipAngleRad = 0;
  for (const wheel of wheels) {
    if (Math.abs(wheel.slipRatio) > Math.abs(slipRatio)) slipRatio = wheel.slipRatio;
    if (Math.abs(wheel.slipAngleRad) > Math.abs(slipAngleRad)) slipAngleRad = wheel.slipAngleRad;
  }
  return { slipRatio, slipAngleRad };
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
