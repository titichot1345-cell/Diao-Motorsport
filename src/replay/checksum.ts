/**
 * Deterministic replay checksum over final pose, lap time, and distance.
 */

import type { VehicleState } from "../physics/types";

export interface ReplayParitySample {
  xM: number;
  yM: number;
  headingRad: number;
  speedMs: number;
  lapTimeS: number;
  distanceM: number;
}

export function parityFromState(state: VehicleState, lapTimeS: number, distanceM: number): ReplayParitySample {
  return {
    xM: state.xM,
    yM: state.yM,
    headingRad: state.headingRad,
    speedMs: Math.hypot(state.uMs, state.vMs),
    lapTimeS,
    distanceM,
  };
}

function mix(hash: number, value: number): number {
  const q = Math.round(value * 1e6);
  hash ^= q + 0x9e3779b9 + (hash << 6) + (hash >> 2);
  return hash >>> 0;
}

export function checksumParity(sample: ReplayParitySample): string {
  let hash = 2166136261;
  hash = mix(hash, sample.xM);
  hash = mix(hash, sample.yM);
  hash = mix(hash, sample.headingRad);
  hash = mix(hash, sample.speedMs);
  hash = mix(hash, sample.lapTimeS);
  hash = mix(hash, sample.distanceM);
  return hash.toString(16).padStart(8, "0");
}

export function parityWithinTolerance(
  a: ReplayParitySample,
  b: ReplayParitySample,
  tolerance: { poseM?: number; headingRad?: number; timeS?: number; distanceM?: number } = {},
): boolean {
  const poseM = tolerance.poseM ?? 1e-6;
  const headingRad = tolerance.headingRad ?? 1e-6;
  const timeS = tolerance.timeS ?? 1e-9;
  const distanceM = tolerance.distanceM ?? 1e-6;
  return (
    Math.abs(a.xM - b.xM) <= poseM &&
    Math.abs(a.yM - b.yM) <= poseM &&
    Math.abs(a.headingRad - b.headingRad) <= headingRad &&
    Math.abs(a.speedMs - b.speedMs) <= poseM &&
    Math.abs(a.lapTimeS - b.lapTimeS) <= timeS &&
    Math.abs(a.distanceM - b.distanceM) <= distanceM
  );
}
