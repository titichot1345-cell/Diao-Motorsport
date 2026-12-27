import { leftNormal, length, normalize, sub, type Vec2 } from "../core/math";
import type { Checkpoint, TrackBounds, TrackSample } from "./types";

export const KERB_CURVATURE = 0.0075;

export interface CenterlinePoint {
  x: number;
  y: number;
  elevationM: number;
}

export function buildSamples(points: CenterlinePoint[], closed = true): { samples: TrackSample[]; lengthM: number } {
  const n = points.length;
  const samples: TrackSample[] = [];
  let s = 0;
  for (let i = 0; i < n; i += 1) {
    const prev = closed ? points[(i - 1 + n) % n] : points[Math.max(0, i - 1)];
    const curr = points[i];
    const next = closed ? points[(i + 1) % n] : points[Math.min(n - 1, i + 1)];
    const tangent = normalize(sub(next, prev));
    const normal = leftNormal(tangent);
    const d1 = normalize(sub(curr, prev));
    const d2 = normalize(sub(next, curr));
    const cross = d1.x * d2.y - d1.y * d2.x;
    const ds = Math.max(1e-6, length(sub(next, prev)) * 0.5);
    const curvature = !closed && (i === 0 || i === n - 1) ? 0 : Math.atan2(cross, d1.x * d2.x + d1.y * d2.y) / ds;
    samples.push({
      s,
      position: { x: curr.x, y: curr.y },
      tangent,
      normal,
      curvature,
      kerb: Math.abs(curvature) >= KERB_CURVATURE,
      elevationM: curr.elevationM,
    });
    if (closed || i < n - 1) s += length(sub(next, curr));
  }
  return { samples, lengthM: s };
}

export function checkpointAt(
  samples: TrackSample[],
  lengthM: number,
  id: number,
  name: string,
  sTarget: number,
): Checkpoint {
  const s = ((sTarget % lengthM) + lengthM) % lengthM;
  let best = samples[0];
  let bestDs = Infinity;
  for (const sample of samples) {
    const ds = Math.min(Math.abs(sample.s - s), lengthM - Math.abs(sample.s - s));
    if (ds < bestDs) {
      bestDs = ds;
      best = sample;
    }
  }
  return {
    id,
    name,
    s: best.s,
    position: best.position,
    tangent: best.tangent,
    normal: best.normal,
    elevationM: best.elevationM,
  };
}

export function sectorCheckpoints(samples: TrackSample[], lengthM: number): Checkpoint[] {
  return [
    checkpointAt(samples, lengthM, 0, "Start / Finish", 0),
    checkpointAt(samples, lengthM, 1, "Sector 1", lengthM / 3),
    checkpointAt(samples, lengthM, 2, "Sector 2", (2 * lengthM) / 3),
  ];
}

export function computeBounds(samples: TrackSample[]): TrackBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minElevationM = Infinity;
  let maxElevationM = -Infinity;
  for (const sample of samples) {
    minX = Math.min(minX, sample.position.x);
    maxX = Math.max(maxX, sample.position.x);
    minY = Math.min(minY, sample.position.y);
    maxY = Math.max(maxY, sample.position.y);
    minElevationM = Math.min(minElevationM, sample.elevationM);
    maxElevationM = Math.max(maxElevationM, sample.elevationM);
  }
  return { minX, maxX, minY, maxY, minElevationM, maxElevationM };
}

export function startPoseFromSamples(samples: TrackSample[], offsetM = 8): {
  position: Vec2;
  headingRad: number;
  elevationM: number;
} {
  const start = samples[0];
  return {
    position: {
      x: start.position.x + start.tangent.x * offsetM,
      y: start.position.y + start.tangent.y * offsetM,
    },
    headingRad: Math.atan2(start.tangent.y, start.tangent.x),
    elevationM: start.elevationM,
  };
}

export function closedLoopGapM(samples: TrackSample[]): number {
  const first = samples[0].position;
  const last = samples[samples.length - 1].position;
  return length(sub(first, last));
}
