import { leftNormal, length, normalize, sub, type Vec2 } from "../core/math";
import { buildSamples, computeBounds, sectorCheckpoints, startPoseFromSamples } from "./geometry";
import type { TrackLayout } from "./types";
import { stationIndex } from "./query";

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

let cached: TrackLayout | null = null;

export function createPrototypeCircuit(): TrackLayout {
  if (cached) return cached;
  const points = sampleClosedSpline(CONTROL_POINTS, SAMPLE_SPACING_M).map((point) => ({
    x: point.x,
    y: point.y,
    elevationM: 0,
  }));
  const { samples, lengthM } = buildSamples(points);
  cached = {
    id: "diao-park",
    name: "Diao Park — synthetic prototype circuit",
    country: "Fictional",
    provenance: "synthetic-estimated",
    accurate: false,
    accuracyNote: "Original synthetic closed circuit. Not a survey of any real venue.",
    source: "Phase 1 prototype spline",
    license: "Original Diao-Motorsport prototype geometry",
    attribution: "Original synthetic circuit for Diao-Motorsport",
    officialLengthM: null,
    generatedLengthM: lengthM,
    lengthM,
    widthM: ROAD_HALF_WIDTH_M * 2,
    widthNote: "Design width for the synthetic prototype circuit",
    roadHalfWidthM: ROAD_HALF_WIDTH_M,
    kerbWidthM: KERB_WIDTH_M,
    runoffWidthM: RUNOFF_WIDTH_M,
    barrierOffsetM: BARRIER_OFFSET_M,
    samples,
    checkpoints: sectorCheckpoints(samples, lengthM),
    startPose: startPoseFromSamples(samples),
    bounds: computeBounds(samples),
    elevationStatus: "Flat prototype plane",
    geometryStatus: "Synthetic",
  };
  return cached;
}

export function poseAtStation(
  track: TrackLayout,
  sM: number,
  lateralM = 0,
): { position: Vec2; headingRad: number; elevationM: number } {
  if (track.closed === false) {
    const s = Math.min(track.lengthM, Math.max(0, sM));
    const i = Math.min(track.samples.length - 2, stationIndex(track, s));
    const a = track.samples[i];
    const b = track.samples[i + 1];
    const t = Math.min(1, Math.max(0, (s - a.s) / Math.max(1e-9, b.s - a.s)));
    const tangent = normalize(sub(b.position, a.position));
    const normal = leftNormal(tangent);
    return {
      position: {
        x: a.position.x + (b.position.x - a.position.x) * t + normal.x * lateralM,
        y: a.position.y + (b.position.y - a.position.y) * t + normal.y * lateralM,
      },
      headingRad: Math.atan2(tangent.y, tangent.x),
      elevationM: a.elevationM + (b.elevationM - a.elevationM) * t,
    };
  }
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
  const elevationM = a.elevationM + (b.elevationM - a.elevationM) * t;
  return { position, headingRad: Math.atan2(tangent.y, tangent.x), elevationM };
}
