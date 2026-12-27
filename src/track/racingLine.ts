/**
 * Curvature-and-width-aware racing line. Original geometric construction,
 * not an imported optimal lap from another product.
 */

import type { TrackLayout } from "./types";

export type RacingLinePhase = "accel" | "coast" | "brake";

export interface RacingLinePoint {
  s: number;
  xM: number;
  yM: number;
  elevationM: number;
  lateralM: number;
  speedMs: number;
  phase: RacingLinePhase;
}

export interface RacingLine {
  trackId: string;
  points: RacingLinePoint[];
}

const cache = new Map<string, RacingLine>();

export function generateRacingLine(track: TrackLayout): RacingLine {
  const cached = cache.get(track.id);
  if (cached) return cached;
  const n = track.samples.length;
  const open = track.closed === false;
  const prevIndex = (i: number) => open ? Math.max(0, i - 1) : (i - 1 + n) % n;
  const nextIndex = (i: number) => open ? Math.min(n - 1, i + 1) : (i + 1) % n;
  const laterals = new Array<number>(n);
  for (let i = 0; i < n; i += 1) {
    const sample = track.samples[i];
    const half = (sample.halfWidthM ?? track.roadHalfWidthM) - 1.15;
    const kappa = sample.curvature;
    const inside = Math.sign(kappa || 0);
    const mag = Math.min(1, Math.abs(kappa) * 42);
    laterals[i] = -inside * half * mag;
  }
  for (let pass = 0; pass < 8; pass += 1) {
    const next = laterals.slice();
    for (let i = 0; i < n; i += 1) {
      const a = laterals[prevIndex(i)];
      const b = laterals[i];
      const c = laterals[nextIndex(i)];
      next[i] = a * 0.25 + b * 0.5 + c * 0.25;
    }
    for (let i = 0; i < n; i += 1) laterals[i] = next[i];
  }

  const speeds = laterals.map((_, i) => {
    const sample = track.samples[i];
    const kappa = Math.max(1e-4, Math.abs(sample.curvature));
    return Math.min(92, Math.sqrt(22 / kappa));
  });
  for (let i = n - 1; i >= 0; i -= 1) {
    if (open && i === 0) continue;
    const prev = prevIndex(i);
    const ds = Math.max(0.5, (track.samples[i].s - track.samples[prev].s + track.lengthM) % track.lengthM);
    const brakeLimit = Math.sqrt(speeds[i] * speeds[i] + 2 * 14 * ds);
    speeds[prev] = Math.min(speeds[prev], brakeLimit);
  }

  const points: RacingLinePoint[] = track.samples.map((sample, i) => {
    const lat = laterals[i];
    const nextSpeed = speeds[nextIndex(i)];
    const phase: RacingLinePhase = nextSpeed < speeds[i] - 0.6 ? "brake" : nextSpeed > speeds[i] + 0.4 ? "accel" : "coast";
    return {
      s: sample.s,
      xM: sample.position.x + sample.normal.x * lat,
      yM: sample.position.y + sample.normal.y * lat,
      elevationM: sample.elevationM + 0.04,
      lateralM: lat,
      speedMs: speeds[i],
      phase,
    };
  });
  const line = { trackId: track.id, points };
  cache.set(track.id, line);
  return line;
}

export function racingLineColor(phase: RacingLinePhase): number {
  if (phase === "accel") return 0x35d07f;
  if (phase === "brake") return 0xff3b3b;
  return 0xffd23f;
}

export function clearRacingLineCache(): void {
  cache.clear();
}
