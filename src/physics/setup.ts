/**
 * Garage car setup mapped onto the existing 120 Hz VehicleParams.
 *
 * Ranges, preset offsets, and pressure defaults are **estimated** playable
 * values. They are not homologation or manufacturer setup sheets.
 */

import { clamp } from "../core/units";
import type { TireCompound } from "./tires";
import {
  DEFAULT_TIRE_PRESSURE_KPA,
  isTireCompound,
  PLAYER_TIRE_COMPOUNDS,
  TIRE_PRESSURE_MAX_KPA,
  TIRE_PRESSURE_MIN_KPA,
} from "./tires";
import type { VehicleParams } from "./params";

export const SETUP_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport garage setup mapping",
  note: "Slider ranges and preset offsets scale estimated class defaults; they are not surveyed setup sheets.",
};

export type SetupPresetId = "balanced" | "high_downforce" | "low_drag" | "wet";
export const SETUP_PRESET_IDS: readonly SetupPresetId[] = ["balanced", "high_downforce", "low_drag", "wet"];
export const SETUP_PRESET_LABELS: Record<SetupPresetId, string> = {
  balanced: "Balanced",
  high_downforce: "High Downforce",
  low_drag: "Low Drag",
  wet: "Wet",
};

export interface CarSetup {
  presetId: SetupPresetId | "custom";
  springRateNpm: number;
  rideHeightM: number;
  arbFrontNpm: number;
  arbRearNpm: number;
  downforceFrontScale: number;
  downforceRearScale: number;
  brakeBiasFront01: number;
  brakePressureScale: number;
  finalDrive: number;
  compound: TireCompound;
  tirePressureKpa: number;
}

export interface SetupBounds {
  springRateNpm: { min: number; max: number; step: number };
  rideHeightM: { min: number; max: number; step: number };
  arbFrontNpm: { min: number; max: number; step: number };
  arbRearNpm: { min: number; max: number; step: number };
  downforceFrontScale: { min: number; max: number; step: number };
  downforceRearScale: { min: number; max: number; step: number };
  brakeBiasFront01: { min: number; max: number; step: number };
  brakePressureScale: { min: number; max: number; step: number };
  finalDrive: { min: number; max: number; step: number };
  tirePressureKpa: { min: number; max: number; step: number };
}

export function setupBoundsFor(params: VehicleParams): SetupBounds {
  return {
    springRateNpm: { min: params.springRateNpm * 0.6, max: params.springRateNpm * 1.6, step: params.springRateNpm * 0.02 },
    rideHeightM: {
      min: clamp(params.rideHeightM - 0.025, 0.015, 0.12),
      max: clamp(params.rideHeightM + 0.025, 0.015, 0.12),
      step: 0.001,
    },
    arbFrontNpm: { min: params.arbFrontNpm * 0.5, max: params.arbFrontNpm * 1.8, step: params.arbFrontNpm * 0.02 },
    arbRearNpm: { min: params.arbRearNpm * 0.5, max: params.arbRearNpm * 1.8, step: params.arbRearNpm * 0.02 },
    downforceFrontScale: { min: 0.7, max: 1.4, step: 0.01 },
    downforceRearScale: { min: 0.7, max: 1.4, step: 0.01 },
    brakeBiasFront01: { min: 0.48, max: 0.68, step: 0.005 },
    brakePressureScale: { min: 0.7, max: 1.15, step: 0.01 },
    finalDrive: { min: params.finalDrive * 0.82, max: params.finalDrive * 1.22, step: 0.01 },
    tirePressureKpa: { min: TIRE_PRESSURE_MIN_KPA, max: TIRE_PRESSURE_MAX_KPA, step: 1 },
  };
}

export function defaultCarSetup(params: VehicleParams, compound: TireCompound = "slick"): CarSetup {
  return {
    presetId: "balanced",
    springRateNpm: params.springRateNpm,
    rideHeightM: params.rideHeightM,
    arbFrontNpm: params.arbFrontNpm,
    arbRearNpm: params.arbRearNpm,
    downforceFrontScale: 1,
    downforceRearScale: 1,
    brakeBiasFront01: params.brakeBiasFront01,
    brakePressureScale: 1,
    finalDrive: params.finalDrive,
    compound: PLAYER_TIRE_COMPOUNDS.includes(compound) ? compound : "slick",
    tirePressureKpa: params.tirePressureKpa || DEFAULT_TIRE_PRESSURE_KPA,
  };
}

export function setupForPreset(params: VehicleParams, presetId: SetupPresetId): CarSetup {
  const base = defaultCarSetup(params, presetId === "wet" ? "wet" : "slick");
  if (presetId === "balanced") return { ...base, presetId };
  if (presetId === "high_downforce") {
    return clampCarSetup(params, {
      ...base,
      presetId,
      downforceFrontScale: 1.22,
      downforceRearScale: 1.28,
      springRateNpm: params.springRateNpm * 1.12,
      rideHeightM: params.rideHeightM - 0.006,
      finalDrive: params.finalDrive * 1.06,
    });
  }
  if (presetId === "low_drag") {
    return clampCarSetup(params, {
      ...base,
      presetId,
      downforceFrontScale: 0.78,
      downforceRearScale: 0.74,
      rideHeightM: params.rideHeightM - 0.004,
      finalDrive: params.finalDrive * 0.9,
    });
  }
  return clampCarSetup(params, {
    ...base,
    presetId: "wet",
    compound: "wet",
    rideHeightM: params.rideHeightM + 0.008,
    tirePressureKpa: 168,
    brakePressureScale: 0.92,
    downforceFrontScale: 1.08,
    downforceRearScale: 1.1,
  });
}

function clampField(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return clamp(value, min, max);
}

export function clampCarSetup(params: VehicleParams, setup: Partial<CarSetup> | null | undefined): CarSetup {
  const fallback = defaultCarSetup(params);
  const bounds = setupBoundsFor(params);
  const src = setup ?? {};
  const compound = typeof src.compound === "string" && isTireCompound(src.compound) && PLAYER_TIRE_COMPOUNDS.includes(src.compound)
    ? src.compound
    : fallback.compound;
  const presetId = src.presetId === "custom" || (SETUP_PRESET_IDS as readonly string[]).includes(src.presetId ?? "")
    ? (src.presetId as CarSetup["presetId"])
    : "custom";
  return {
    presetId,
    springRateNpm: clampField(src.springRateNpm ?? fallback.springRateNpm, bounds.springRateNpm.min, bounds.springRateNpm.max, fallback.springRateNpm),
    rideHeightM: clampField(src.rideHeightM ?? fallback.rideHeightM, bounds.rideHeightM.min, bounds.rideHeightM.max, fallback.rideHeightM),
    arbFrontNpm: clampField(src.arbFrontNpm ?? fallback.arbFrontNpm, bounds.arbFrontNpm.min, bounds.arbFrontNpm.max, fallback.arbFrontNpm),
    arbRearNpm: clampField(src.arbRearNpm ?? fallback.arbRearNpm, bounds.arbRearNpm.min, bounds.arbRearNpm.max, fallback.arbRearNpm),
    downforceFrontScale: clampField(src.downforceFrontScale ?? 1, bounds.downforceFrontScale.min, bounds.downforceFrontScale.max, 1),
    downforceRearScale: clampField(src.downforceRearScale ?? 1, bounds.downforceRearScale.min, bounds.downforceRearScale.max, 1),
    brakeBiasFront01: clampField(src.brakeBiasFront01 ?? fallback.brakeBiasFront01, bounds.brakeBiasFront01.min, bounds.brakeBiasFront01.max, fallback.brakeBiasFront01),
    brakePressureScale: clampField(src.brakePressureScale ?? 1, bounds.brakePressureScale.min, bounds.brakePressureScale.max, 1),
    finalDrive: clampField(src.finalDrive ?? fallback.finalDrive, bounds.finalDrive.min, bounds.finalDrive.max, fallback.finalDrive),
    compound,
    tirePressureKpa: clampField(src.tirePressureKpa ?? fallback.tirePressureKpa, bounds.tirePressureKpa.min, bounds.tirePressureKpa.max, fallback.tirePressureKpa),
  };
}

export function applyCarSetup(params: VehicleParams, setup: CarSetup): VehicleParams {
  const clamped = clampCarSetup(params, setup);
  const front = params.downforceClA * params.aeroBalanceFront01 * clamped.downforceFrontScale;
  const rear = params.downforceClA * (1 - params.aeroBalanceFront01) * clamped.downforceRearScale;
  const downforceClA = Math.max(0.05, front + rear);
  const aeroBalanceFront01 = clamp(front / downforceClA, 0.2, 0.8);
  const wingRatio = downforceClA / Math.max(0.05, params.downforceClA);
  return {
    ...params,
    springRateNpm: clamped.springRateNpm,
    rideHeightM: clamped.rideHeightM,
    arbFrontNpm: clamped.arbFrontNpm,
    arbRearNpm: clamped.arbRearNpm,
    downforceClA,
    aeroBalanceFront01,
    dragCdA: params.dragCdA * (0.78 + 0.22 * wingRatio),
    brakeBiasFront01: clamped.brakeBiasFront01,
    brakeForceN: params.brakeForceN * clamped.brakePressureScale,
    finalDrive: clamped.finalDrive,
    tirePressureKpa: clamped.tirePressureKpa,
  };
}

export function setupsEqual(a: CarSetup, b: CarSetup): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
