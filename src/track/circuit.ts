import { leftNormal, length, normalize, sub, type Vec2 } from "../core/math";
import type { Checkpoint, TrackLayout, TrackSample } from "./types";

/**
 * Original synthetic closed circuit for the Phase 1 prototype.
 * This is not a survey of any real venue and must not be labelled accurate.
 */
const CONTROL_POINTS: Vec2[] = [
  { x: 0, y: 0 },
  { x: 140, y: 0 },
  { x: 280, y: 2 },
  { x: 390, y: 28 },
  { x: 455, y: 110 },
  { x: 448, y: 210 },
  { x: 370, y: 290 },
  { x: 250, y: 330 },
  { x: 120, y: 318 },
  { x: 20, y: 250 },
  { x: -55, y: 150 },
  { x: -70, y: 70 },
  { x: -40, y: 0 },
];

export const ROAD_HALF_WIDTH_M = 6;
export const KERB_WIDTH_M = 1.25;
export const RUNOFF_WIDTH_M = 9.5;
export const BARRIER_OFFSET_M = ROAD_HALF_WIDTH_M + KERB_WIDTH_M + RUNOFF_WIDTH_M;
const SAMPLE_SPACING_M = 2;
const KERB_CURVATURE = 0.0075;

function catmullRom(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function sampleClosedSpline(points: Vec2[], spacingM: number): Vec2[] {
  const n = points.length;
  const dense: Vec2[] = [];
  const stepsPerSeg = 24;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < stepsPerSeg; s += 1) {
      dense.push(catmullRom(p0, p1, p2, p3, s / stepsPerSeg));
    }
  }

  const resampled: Vec2[] = [dense[0]];
  let carry = 0;
  for (let i = 1; i <= dense.length; i += 1) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    const seg = length(sub(b, a));
    let dist = spacingM - carry;
    while (dist <= seg) {
      const t = dist / seg;
      resampled.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      dist += spacingM;
    }
    carry = seg - (dist - spacingM);
  }
  if (length(sub(resampled[0], resampled[resampled.length - 1])) < spacingM * 0.4) {
    resampled.pop();
  }
  return resampled;
}

function buildSamples(points: Vec2[]): { samples: TrackSample[]; lengthM: number } {
  const n = points.length;
  const samples: TrackSample[] = [];
  let s = 0;
  for (let i = 0; i < n; i += 1) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];
    const tangent = normalize(sub(next, prev));
    const normal = leftNormal(tangent);
    const d1 = normalize(sub(curr, prev));
    const d2 = normalize(sub(next, curr));
    const cross = d1.x * d2.y - d1.y * d2.x;
    const ds = Math.max(1e-6, length(sub(next, prev)) * 0.5);
    const curvature = Math.atan2(cross, d1.x * d2.x + d1.y * d2.y) / ds;
    samples.push({
      s,
      position: curr,
      tangent,
      normal,
      curvature,
      kerb: Math.abs(curvature) >= KERB_CURVATURE,
    });
    s += length(sub(next, curr));
  }
  return { samples, lengthM: s };
}

function checkpointAt(samples: TrackSample[], lengthM: number, id: number, name: string, sTarget: number): Checkpoint {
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
  };
}

let cached: TrackLayout | null = null;

export function createPrototypeCircuit(): TrackLayout {
  if (cached) return cached;
  const points = sampleClosedSpline(CONTROL_POINTS, SAMPLE_SPACING_M);
  const { samples, lengthM } = buildSamples(points);
  const start = samples[0];
  cached = {
    name: "Diao Park — synthetic prototype circuit",
    provenance: "synthetic-estimated",
    accurate: false,
    lengthM,
    roadHalfWidthM: ROAD_HALF_WIDTH_M,
    kerbWidthM: KERB_WIDTH_M,
    runoffWidthM: RUNOFF_WIDTH_M,
    barrierOffsetM: BARRIER_OFFSET_M,
    samples,
    checkpoints: [
      checkpointAt(samples, lengthM, 0, "Start / Finish", 0),
      checkpointAt(samples, lengthM, 1, "Sector 1", lengthM / 3),
      checkpointAt(samples, lengthM, 2, "Sector 2", (2 * lengthM) / 3),
    ],
    startPose: {
      position: {
        x: start.position.x + start.tangent.x * 8,
        y: start.position.y + start.tangent.y * 8,
      },
      headingRad: Math.atan2(start.tangent.y, start.tangent.x),
    },
  };
  return cached;
}

export function poseAtStation(track: TrackLayout, sM: number, lateralM = 0): { position: Vec2; headingRad: number } {
  const s = ((sM % track.lengthM) + track.lengthM) % track.lengthM;
  const samples = track.samples;
  let i = 0;
  while (i < samples.length - 1 && samples[i + 1].s < s) i += 1;
  const a = samples[i];
  const b = samples[(i + 1) % samples.length];
  const span = i === samples.length - 1 ? track.lengthM - a.s : b.s - a.s;
  const t = span > 1e-9 ? (s - a.s) / span : 0;
  const tangent = normalize({
    x: a.tangent.x + (b.tangent.x - a.tangent.x) * t,
    y: a.tangent.y + (b.tangent.y - a.tangent.y) * t,
  });
  const normal = leftNormal(tangent);
  const position = {
    x: a.position.x + (b.position.x - a.position.x) * t + normal.x * lateralM,
    y: a.position.y + (b.position.y - a.position.y) * t + normal.y * lateralM,
  };
  return { position, headingRad: Math.atan2(tangent.y, tangent.x) };
}
