import type { TrackLayout, TrackSample } from "../track/types";

/**
 * Visual offsets above the physics surface, in metres.
 * They stop z-fighting. They are not extra elevation data.
 */
export const ROAD_SURFACE_OFFSET_M = 0.02;
export const EDGE_RAISE_M = 0.008;
export const BARRIER_RAIL_BASE_M = 0.32;
export const BARRIER_RAIL_TOP_M = 0.78;
export const BARRIER_POST_HEIGHT_M = 0.86;
export const START_FINISH_OFFSET_M = 0.032;
export const ROAD_TILE_M = 8;

export function sampleHalfWidthM(track: TrackLayout, sample: TrackSample): number {
  const half = sample.halfWidthM ?? track.roadHalfWidthM;
  return Number.isFinite(half) && half > 0.4 ? half : track.roadHalfWidthM;
}

/** Physics surface height: centreline elevation plus lateral metres times bankSlope (rise/run). */
export function crossSectionHeightM(sample: TrackSample, lateralM: number, yOffset = 0): number {
  return sample.elevationM + lateralM * (sample.bankSlope ?? 0) + yOffset;
}

/** Same height with bank slope applied only inside the barrier. Past it, the lip stays at the barrier edge. */
export function corridorHeightM(sample: TrackSample, lateralM: number, barrierM: number, yOffset = 0): number {
  const clamped = Math.max(-barrierM, Math.min(barrierM, lateralM));
  return crossSectionHeightM(sample, clamped, yOffset);
}

/** Banking angle from the dimensionless bank slope. Positive raises the left edge. */
export function bankingAngleRad(bankSlope: number): number {
  return Math.atan(bankSlope);
}

export function segmentSpanM(a: TrackSample, b: TrackSample, lengthM: number, closed: boolean): number {
  if (b.s > a.s + 1e-6) return b.s - a.s;
  if (closed) return Math.max(1e-6, lengthM - a.s + b.s);
  return Math.max(1e-6, Math.abs(b.s - a.s));
}

/** Rise/run along the centreline chord. Matches queryTrack's grade denominator (horizontal station span). */
export function segmentGrade(a: TrackSample, b: TrackSample, lengthM: number, closed: boolean): number {
  const span = segmentSpanM(a, b, lengthM, closed);
  return (b.elevationM - a.elevationM) / span;
}

export interface WorldPoint {
  x: number;
  y: number;
  z: number;
}

/** Track (x, y, height) → Three.js (x, height, −y). Lateral is metres along the sample left normal. */
export function crossSectionPoint(sample: TrackSample, lateralM: number, yOffset = 0): WorldPoint {
  const x = sample.position.x + sample.normal.x * lateralM;
  const trackY = sample.position.y + sample.normal.y * lateralM;
  return { x, y: crossSectionHeightM(sample, lateralM, yOffset), z: -trackY };
}

/** Station where |grade| and |bankSlope| are most visible. Uses stored samples only. */
export function steepestStationIndex(track: TrackLayout): number {
  const n = track.samples.length;
  if (n === 0) return 0;
  const closed = track.closed !== false;
  const last = closed ? n : Math.max(1, n - 1);
  let best = 0;
  let score = -Infinity;
  for (let i = 0; i < last; i += 1) {
    const a = track.samples[i];
    const b = track.samples[(i + 1) % n];
    const grade = Math.abs(segmentGrade(a, b, track.lengthM, closed));
    const bank = Math.abs(a.bankSlope ?? 0);
    const value = grade * 4 + bank;
    if (value > score) {
      score = value;
      best = i;
    }
  }
  return best;
}
