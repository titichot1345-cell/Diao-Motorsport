/**
 * Original RealRoad-inspired track evolution: rubber and standing water.
 *
 * Rubber build, wash-off, drying-line, and grip multipliers are **estimated**.
 * Behaviour is inspired by public RealRoad descriptions only; no proprietary
 * grid solver is used.
 */

import { clamp, lerp } from "../core/units.ts";
import { startingWaterMm, type EnvironmentState, type WeatherPreset } from "./environment.ts";

export const REALROAD_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport Phase 3 RealRoad model",
  note: "Rubber 0-1 and water depth mm evolution rates are estimated.",
};

export interface RealRoadBin {
  rubber01: number;
  waterDepthMm: number;
}

export interface RealRoadState {
  lengthM: number;
  binCount: number;
  rubber01: number;
  waterDepthMm: number;
  gripMul: number;
  bins: RealRoadBin[];
}

export interface RealRoadSample {
  rubber01: number;
  waterDepthMm: number;
  gripMul: number;
}

function wrapIndex(index: number, count: number): number {
  return ((index % count) + count) % count;
}

export function realroadGripMultiplier(rubber01: number, waterDepthMm: number): number {
  const rubber = lerp(0.9, 1.08, clamp(rubber01, 0, 1));
  const wet = clamp(waterDepthMm / 4.5, 0, 1);
  const waterGrip = 1 - wet * 0.42;
  return clamp(rubber * waterGrip, 0.42, 1.12);
}

export function createRealRoadState(lengthM: number, weather: WeatherPreset | string = "clear", rubber01 = 0.42): RealRoadState {
  const binCount = Math.max(8, Math.round(Math.max(80, lengthM) / 25));
  const water = startingWaterMm(weather);
  const bins: RealRoadBin[] = Array.from({ length: binCount }, () => ({
    rubber01: clamp(rubber01, 0, 1),
    waterDepthMm: water,
  }));
  return summarize({
    lengthM: Math.max(1, lengthM),
    binCount,
    rubber01,
    waterDepthMm: water,
    gripMul: 1,
    bins,
  });
}

function summarize(state: RealRoadState): RealRoadState {
  let rubber = 0;
  let water = 0;
  for (const bin of state.bins) {
    rubber += bin.rubber01;
    water += bin.waterDepthMm;
  }
  const rubber01 = rubber / state.bins.length;
  const waterDepthMm = water / state.bins.length;
  return {
    ...state,
    rubber01,
    waterDepthMm,
    gripMul: realroadGripMultiplier(rubber01, waterDepthMm),
  };
}

export function sampleRealRoad(state: RealRoadState, sM: number): RealRoadSample {
  const t = ((sM % state.lengthM) + state.lengthM) % state.lengthM;
  const index = Math.min(state.binCount - 1, Math.floor((t / state.lengthM) * state.binCount));
  const bin = state.bins[index];
  return {
    rubber01: bin.rubber01,
    waterDepthMm: bin.waterDepthMm,
    gripMul: realroadGripMultiplier(bin.rubber01, bin.waterDepthMm),
  };
}

export function stepRealRoad(
  state: RealRoadState,
  env: EnvironmentState,
  dtS: number,
  carSM: number,
  carOnRoad: boolean,
): RealRoadState {
  const dt = Math.max(0, dtS);
  const rain = env.rainIntensity01;
  const bins = state.bins.map((bin) => ({ ...bin }));
  const targetWater = Math.max(env.waterHintMm, startingWaterMm(env.weather) * rain);

  for (let i = 0; i < bins.length; i += 1) {
    const bin = bins[i];
    if (rain > 0.04) {
      bin.waterDepthMm = clamp(bin.waterDepthMm + rain * 0.55 * dt, 0, 8);
      bin.rubber01 = clamp(bin.rubber01 - rain * 0.035 * dt, 0, 1);
    } else {
      bin.waterDepthMm = clamp(bin.waterDepthMm - 0.045 * dt, 0, 8);
      bin.rubber01 = clamp(bin.rubber01 + 0.004 * dt, 0, 1);
    }
    bin.waterDepthMm = lerp(bin.waterDepthMm, targetWater, Math.min(1, dt * 0.08));
  }

  if (carOnRoad) {
    const t = ((carSM % state.lengthM) + state.lengthM) % state.lengthM;
    const center = Math.floor((t / state.lengthM) * state.binCount);
    for (let offset = -1; offset <= 1; offset += 1) {
      const bin = bins[wrapIndex(center + offset, bins.length)];
      const local = offset === 0 ? 1 : 0.45;
      bin.rubber01 = clamp(bin.rubber01 + 0.028 * local * dt, 0, 1);
      if (rain < 0.2) {
        bin.waterDepthMm = clamp(bin.waterDepthMm - 0.22 * local * dt, 0, 8);
      } else {
        bin.waterDepthMm = clamp(bin.waterDepthMm - 0.08 * local * dt, 0, 8);
      }
    }
  }

  return summarize({ ...state, bins });
}
