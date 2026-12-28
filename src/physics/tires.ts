/**
 * Original 4-corner tire thermal / wear / wet-grip model.
 *
 * All numeric windows, heat rates, and compound peaks are **estimated**
 * playable values. They are not measured tire data and are not copied from
 * any commercial simulator.
 */

import { clamp, lerp } from "../core/units.ts";

export const TIRE_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport Phase 3 tire model",
  note: "Compound temperature windows, wear rates, and wet/dry grip curves are estimated.",
};

export type TireCompound = "slick" | "intermediate" | "soft" | "medium" | "hard" | "wet";
export const TIRE_COMPOUNDS: readonly TireCompound[] = ["slick", "intermediate", "soft", "medium", "hard", "wet"];
export const PLAYER_TIRE_COMPOUNDS: readonly TireCompound[] = ["slick", "intermediate", "wet"];
export const TIRE_COMPOUND_LABELS: Record<TireCompound, string> = {
  slick: "Slick",
  intermediate: "Intermediate",
  soft: "Soft slick",
  medium: "Medium slick",
  hard: "Hard slick",
  wet: "Wet",
};
export const WHEEL_IDS = ["fl", "fr", "rl", "rr"] as const;
export type WheelId = (typeof WHEEL_IDS)[number];

export interface CompoundSpec {
  id: TireCompound;
  /** Peak friction scale on a dry surface at the optimal window. Estimated. */
  peakMuDry: number;
  /** Peak friction scale on a wet surface at the optimal window. Estimated. */
  peakMuWet: number;
  optTempMinC: number;
  optTempMaxC: number;
  heatFromSlip: number;
  coolRate: number;
  wearRate: number;
  /** Extra heating when a wet tire runs on a dry track. Estimated. */
  dryOverheatBias: number;
}

export interface TireCornerState {
  compound: TireCompound;
  tempC: number;
  wearPct: number;
  gripMul: number;
}

export type TireSetState = Record<WheelId, TireCornerState>;

export interface TireStepInput {
  slipEnergyJ: number;
  speedMs: number;
  ambientTempC: number;
  waterDepthMm: number;
  dtS: number;
}

export function isSlickFamily(compound: TireCompound): boolean {
  return compound === "slick" || compound === "soft" || compound === "medium" || compound === "hard";
}

/** Estimated compound table. Soft is fastest and least durable; wet prefers standing water. */
export const COMPOUND_SPECS: Record<TireCompound, CompoundSpec> = {
  slick: {
    id: "slick",
    peakMuDry: 1.04,
    peakMuWet: 0.46,
    optTempMinC: 78,
    optTempMaxC: 102,
    heatFromSlip: 0.00076,
    coolRate: 0.078,
    wearRate: 0.000012,
    dryOverheatBias: 1,
  },
  intermediate: {
    id: "intermediate",
    peakMuDry: 0.9,
    peakMuWet: 0.92,
    optTempMinC: 62,
    optTempMaxC: 86,
    heatFromSlip: 0.00078,
    coolRate: 0.084,
    wearRate: 0.000015,
    dryOverheatBias: 1.45,
  },
  soft: {
    id: "soft",
    peakMuDry: 1.08,
    peakMuWet: 0.62,
    optTempMinC: 82,
    optTempMaxC: 104,
    heatFromSlip: 0.00092,
    coolRate: 0.085,
    wearRate: 0.000018,
    dryOverheatBias: 1,
  },
  medium: {
    id: "medium",
    peakMuDry: 1.0,
    peakMuWet: 0.58,
    optTempMinC: 78,
    optTempMaxC: 100,
    heatFromSlip: 0.00074,
    coolRate: 0.078,
    wearRate: 0.000012,
    dryOverheatBias: 1,
  },
  hard: {
    id: "hard",
    peakMuDry: 0.93,
    peakMuWet: 0.54,
    optTempMinC: 74,
    optTempMaxC: 98,
    heatFromSlip: 0.00058,
    coolRate: 0.072,
    wearRate: 0.000008,
    dryOverheatBias: 1,
  },
  wet: {
    id: "wet",
    peakMuDry: 0.8,
    peakMuWet: 1.12,
    optTempMinC: 52,
    optTempMaxC: 74,
    heatFromSlip: 0.0007,
    coolRate: 0.09,
    wearRate: 0.000014,
    dryOverheatBias: 2.35,
  },
};

export function isTireCompound(value: string): value is TireCompound {
  return (TIRE_COMPOUNDS as readonly string[]).includes(value);
}

export function compoundSpec(compound: TireCompound): CompoundSpec {
  return COMPOUND_SPECS[compound];
}

export function waterDepthToWetness01(waterDepthMm: number): number {
  return clamp(waterDepthMm / 4.2, 0, 1);
}

export function temperatureGripFactor(tempC: number, spec: CompoundSpec): number {
  if (tempC >= spec.optTempMinC && tempC <= spec.optTempMaxC) return 1;
  if (tempC < spec.optTempMinC) {
    const span = Math.max(8, spec.optTempMinC - 18);
    return clamp(0.62 + 0.38 * ((tempC - (spec.optTempMinC - span)) / span), 0.55, 1);
  }
  const over = tempC - spec.optTempMaxC;
  return clamp(1 - over * 0.018, 0.48, 1);
}

export function wearGripFactor(wearPct: number): number {
  return clamp(1 - 0.38 * (clamp(wearPct, 0, 100) / 100), 0.55, 1);
}

export function compoundSurfaceMu(compound: TireCompound, waterDepthMm: number): number {
  const spec = COMPOUND_SPECS[compound];
  const wet = waterDepthToWetness01(waterDepthMm);
  if (compound === "wet") {
    return lerp(spec.peakMuDry, spec.peakMuWet, wet);
  }
  if (compound === "intermediate") {
    const dampPeak = lerp(spec.peakMuDry, spec.peakMuWet, Math.min(1, wet / 0.45));
    const soaked = lerp(dampPeak, spec.peakMuWet * 0.78, Math.max(0, (wet - 0.55) / 0.45));
    return soaked;
  }
  // Slicks lose grip sharply once standing water appears. Estimated curve.
  const slickWet = spec.peakMuWet * (1 - 0.28 * wet);
  const dryHold = spec.peakMuDry * (1 - wet * wet * 0.94);
  return lerp(dryHold, slickWet, wet);
}

/** Rolling-resistance multiplier from wetness and compound. Estimated. */
export function compoundRollingMul(compound: TireCompound, waterDepthMm: number): number {
  const wet = waterDepthToWetness01(waterDepthMm);
  if (compound === "wet") return 1.12 + wet * 0.06 + (1 - wet) * 0.1;
  if (compound === "intermediate") return 1.04 + wet * 0.2;
  return 1 + wet * 0.42;
}

/**
 * Relative braking-distance scale. 1 is a dry slick-family stop.
 * Higher values mean a longer stop. Estimated from compound μ.
 */
export function compoundBrakeDistanceMul(compound: TireCompound, waterDepthMm: number): number {
  const mu = Math.max(0.18, compoundSurfaceMu(compound, waterDepthMm));
  const drySlick = Math.max(0.18, compoundSurfaceMu("slick", 0));
  return drySlick / mu;
}

/** Surface-grip cut from standing water, reduced when the compound is meant for the wet. */
export function compoundWetSurfaceGripMul(compound: TireCompound, waterDepthMm: number): number {
  const wet = waterDepthToWetness01(waterDepthMm);
  if (compound === "wet") return 1 - wet * 0.06;
  if (compound === "intermediate") return 1 - wet * 0.14;
  return 1 - wet * 0.28;
}

/** Estimated default cold pressure used when a car preset omits the field. */
export const DEFAULT_TIRE_PRESSURE_KPA = 180;
export const TIRE_PRESSURE_MIN_KPA = 140;
export const TIRE_PRESSURE_MAX_KPA = 230;

/**
 * Estimated grip scale from cold pressure.
 * Peak is near 180 kPa; under- and over-inflation both lose μ.
 */
export function tirePressureGripMul(pressureKpa: number): number {
  const p = clamp(Number.isFinite(pressureKpa) ? pressureKpa : DEFAULT_TIRE_PRESSURE_KPA, TIRE_PRESSURE_MIN_KPA, TIRE_PRESSURE_MAX_KPA);
  const delta = (p - DEFAULT_TIRE_PRESSURE_KPA) / 50;
  return clamp(1 - delta * delta * 0.12, 0.86, 1);
}

export function tireGripMultiplier(corner: Pick<TireCornerState, "compound" | "tempC" | "wearPct">, waterDepthMm: number): number {
  const spec = COMPOUND_SPECS[corner.compound];
  const surfaceMu = compoundSurfaceMu(corner.compound, waterDepthMm);
  const mediumDry = COMPOUND_SPECS.medium.peakMuDry;
  return (surfaceMu / mediumDry) * temperatureGripFactor(corner.tempC, spec) * wearGripFactor(corner.wearPct);
}

export function createTireCorner(compound: TireCompound, waterDepthMm = 0, tempC?: number): TireCornerState {
  const spec = COMPOUND_SPECS[compound];
  const startTemp = tempC ?? (spec.optTempMinC + spec.optTempMaxC) * 0.5;
  const corner: TireCornerState = {
    compound,
    tempC: startTemp,
    wearPct: 0,
    gripMul: 1,
  };
  corner.gripMul = tireGripMultiplier(corner, waterDepthMm);
  return corner;
}

export function createTireSet(compound: TireCompound = "slick", waterDepthMm = 0): TireSetState {
  return {
    fl: createTireCorner(compound, waterDepthMm),
    fr: createTireCorner(compound, waterDepthMm),
    rl: createTireCorner(compound, waterDepthMm),
    rr: createTireCorner(compound, waterDepthMm),
  };
}

export function cloneTireSet(tires: TireSetState): TireSetState {
  return {
    fl: { ...tires.fl },
    fr: { ...tires.fr },
    rl: { ...tires.rl },
    rr: { ...tires.rr },
  };
}

export function averageTireGrip(tires: TireSetState): number {
  return (tires.fl.gripMul + tires.fr.gripMul + tires.rl.gripMul + tires.rr.gripMul) / 4;
}

export function axleTireGrip(tires: TireSetState, axle: "front" | "rear"): number {
  return axle === "front" ? (tires.fl.gripMul + tires.fr.gripMul) / 2 : (tires.rl.gripMul + tires.rr.gripMul) / 2;
}

export function stepTireCorner(corner: TireCornerState, input: TireStepInput): TireCornerState {
  const spec = COMPOUND_SPECS[corner.compound];
  const wet = waterDepthToWetness01(input.waterDepthMm);
  const dryRun = corner.compound === "wet" || corner.compound === "intermediate" ? 1 - wet : 0;
  const wetHeat =
    corner.compound === "wet"
      ? 0.55 + 0.45 * dryRun + dryRun
      : corner.compound === "intermediate"
        ? 1 + dryRun * 0.55
        : 1;
  const heatGain = spec.heatFromSlip * Math.max(0, input.slipEnergyJ) * spec.dryOverheatBias * wetHeat;
  const airflow = 1 + 0.035 * Math.max(0, input.speedMs);
  const cool = spec.coolRate * airflow * (corner.tempC - input.ambientTempC);
  const nextTemp = clamp(corner.tempC + (heatGain - cool) * input.dtS, input.ambientTempC - 2, 165);
  const overheat = Math.max(0, nextTemp - spec.optTempMaxC) / 40;
  const dryWear = corner.compound === "wet" || corner.compound === "intermediate" ? 1 + dryRun * 0.85 : 1;
  const wearGain = spec.wearRate * Math.max(0, input.slipEnergyJ) * (1 + overheat * 1.6) * dryWear * input.dtS * 120;
  const nextWear = clamp(corner.wearPct + Math.max(0, wearGain), 0, 100);
  const next: TireCornerState = {
    compound: corner.compound,
    tempC: nextTemp,
    wearPct: nextWear,
    gripMul: 1,
  };
  next.gripMul = tireGripMultiplier(next, input.waterDepthMm);
  return next;
}

export function stepTireSet(
  tires: TireSetState,
  corners: Record<WheelId, Omit<TireStepInput, "dtS" | "ambientTempC" | "waterDepthMm">>,
  shared: { ambientTempC: number; waterDepthMm: number; dtS: number },
): TireSetState {
  const next = {} as TireSetState;
  for (const id of WHEEL_IDS) {
    next[id] = stepTireCorner(tires[id], { ...corners[id], ...shared });
  }
  return next;
}
