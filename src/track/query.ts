import { distSq, dot, leftNormal, normalize, sub, type Vec2 } from "../core/math";
import type { SurfaceKind, TrackLayout, TrackQuery, TrackSample } from "./types";

function wrapS(s: number, lengthM: number): number {
  return ((s % lengthM) + lengthM) % lengthM;
}

const CELL_M = 24;
const indexCache = new WeakMap<TrackLayout, Map<string, number[]>>();

function cellKey(x: number, y: number): string {
  return `${Math.floor(x / CELL_M)}:${Math.floor(y / CELL_M)}`;
}

function sampleIndex(track: TrackLayout): Map<string, number[]> {
  const cached = indexCache.get(track);
  if (cached) return cached;
  const map = new Map<string, number[]>();
  for (let i = 0; i < track.samples.length; i += 1) {
    const key = cellKey(track.samples[i].position.x, track.samples[i].position.y);
    const bucket = map.get(key);
    if (bucket) bucket.push(i);
    else map.set(key, [i]);
  }
  indexCache.set(track, map);
  return map;
}

export function nearestSampleIndex(track: TrackLayout, point: Vec2): number {
  if (track.samples.length > 400) {
    const map = sampleIndex(track);
    const cx = Math.floor(point.x / CELL_M);
    const cy = Math.floor(point.y / CELL_M);
    let best = 0;
    let bestD = Infinity;
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dy = -2; dy <= 2; dy += 1) {
        const bucket = map.get(`${cx + dx}:${cy + dy}`);
        if (!bucket) continue;
        for (const i of bucket) {
          const d = distSq(track.samples[i].position, point);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
      }
    }
    if (bestD < Infinity) return best;
  }
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.samples.length; i += 1) {
    const d = distSq(track.samples[i].position, point);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function projectOnSegment(point: Vec2, a: TrackSample, b: TrackSample, lengthM: number, last: boolean): {
  s: number;
  nearest: Vec2;
  tangent: ReturnType<typeof normalize>;
  distSq: number;
} {
  const ab = sub(b.position, a.position);
  const ap = sub(point, a.position);
  const abLenSq = ab.x * ab.x + ab.y * ab.y;
  const t = abLenSq > 1e-12 ? Math.min(1, Math.max(0, (ap.x * ab.x + ap.y * ab.y) / abLenSq)) : 0;
  const nearest = { x: a.position.x + ab.x * t, y: a.position.y + ab.y * t };
  const span = last ? lengthM - a.s : Math.max(1e-9, b.s - a.s);
  return {
    s: wrapS(a.s + span * t, lengthM),
    nearest,
    tangent: normalize(ab),
    distSq: distSq(point, nearest),
  };
}

export function classifySurface(track: TrackLayout, lateralM: number, kerb: boolean, halfWidthM = track.roadHalfWidthM): SurfaceKind {
  const absLat = Math.abs(lateralM);
  if (absLat > track.barrierOffsetM) return "barrier";
  if (absLat <= halfWidthM + 0.05) return "asphalt";
  if (kerb && absLat <= halfWidthM + track.kerbWidthM + 0.05) return "kerb";
  if (absLat <= halfWidthM + track.kerbWidthM + 3.2) return "grass";
  if (absLat <= track.barrierOffsetM) return "gravel";
  return "barrier";
}

export function stationIndex(track: TrackLayout, s: number): number {
  let lo = 0;
  let hi = track.samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].s <= s) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function queryOpenTrack(track: TrackLayout, point: Vec2): TrackQuery {
  const samples = track.samples;
  const guess = nearestSampleIndex(track, point);
  let bestIndex = Math.max(0, Math.min(samples.length - 2, guess));
  let bestT = 0;
  let bestD = Infinity;
  for (let i = Math.max(0, guess - 2); i <= Math.min(samples.length - 2, guess + 2); i += 1) {
    const a = samples[i].position;
    const b = samples[i + 1].position;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 1e-12 ? Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lenSq)) : 0;
    const d = distSq(point, { x: a.x + dx * t, y: a.y + dy * t });
    if (d < bestD) {
      bestD = d;
      bestIndex = i;
      bestT = t;
    }
  }
  const a = samples[bestIndex];
  const b = samples[bestIndex + 1];
  const t = bestT;
  const tangent = normalize(sub(b.position, a.position));
  const normal = leftNormal(tangent);
  const nearest = { x: a.position.x + (b.position.x - a.position.x) * t, y: a.position.y + (b.position.y - a.position.y) * t };
  const lateralM = dot(sub(point, nearest), normal);
  const halfWidthM = (a.halfWidthM ?? track.roadHalfWidthM) * (1 - t) + (b.halfWidthM ?? track.roadHalfWidthM) * t;
  const onRoad = Math.abs(lateralM) <= halfWidthM + 0.05;
  const surface = onRoad ? (track.defaultSurface ?? "gravel") : classifySurface(track, lateralM, false, halfWidthM);
  const span = Math.max(1e-9, b.s - a.s);
  const bankSlope = (a.bankSlope ?? 0) + ((b.bankSlope ?? 0) - (a.bankSlope ?? 0)) * t;
  const elevationM = a.elevationM + (b.elevationM - a.elevationM) * t;
  const grade = (b.elevationM - a.elevationM) / span;
  const nx = -tangent.x * grade + normal.x * bankSlope;
  const nz = normal.y * bankSlope + tangent.y * grade;
  const nLen = Math.hypot(nx, 1, nz) || 1;
  return {
    s: a.s + (b.s - a.s) * t,
    lateralM,
    surface,
    onRoad,
    headingRad: Math.atan2(tangent.y, tangent.x),
    nearest,
    tangent,
    normal,
    elevationM: elevationM + lateralM * bankSlope,
    bankSlope,
    normal3: { x: nx / nLen, y: 1 / nLen, z: nz / nLen },
    halfWidthM,
  };
}

export function queryTrack(track: TrackLayout, point: Vec2): TrackQuery {
  if (track.closed === false) return queryOpenTrack(track, point);
  const n = track.samples.length;
  const guess = nearestSampleIndex(track, point);
  let best = projectOnSegment(
    point,
    track.samples[guess],
    track.samples[(guess + 1) % n],
    track.lengthM,
    guess === n - 1,
  );
  const prev = (guess - 1 + n) % n;
  const prevProj = projectOnSegment(
    point,
    track.samples[prev],
    track.samples[guess],
    track.lengthM,
    prev === n - 1,
  );
  if (prevProj.distSq < best.distSq) best = prevProj;

  const next = (guess + 1) % n;
  const nextProj = projectOnSegment(
    point,
    track.samples[next],
    track.samples[(next + 1) % n],
    track.lengthM,
    next === n - 1,
  );
  if (nextProj.distSq < best.distSq) best = nextProj;

  const normal = leftNormal(best.tangent);
  const lateralM = dot(sub(point, best.nearest), normal);
  const sample = track.samples[nearestSampleIndex(track, best.nearest)];
  const halfWidthM = sample.halfWidthM ?? track.roadHalfWidthM;
  const surface = classifySurface(track, lateralM, sample.kerb, halfWidthM);
  const nextIndex = track.samples.findIndex((entry) => entry.s > best.s);
  const a = sample;
  const b = track.samples[(nextIndex === -1 ? 0 : nextIndex) % track.samples.length];
  const span = b.s > a.s ? b.s - a.s : track.lengthM - a.s;
  const t = span > 1e-9 ? Math.min(1, Math.max(0, (best.s - a.s) / span)) : 0;
  const elevationM = a.elevationM + (b.elevationM - a.elevationM) * t;
  const bankSlope = (a.bankSlope ?? 0) + ((b.bankSlope ?? 0) - (a.bankSlope ?? 0)) * t;
  const grade = span > 1e-6 ? (b.elevationM - a.elevationM) / span : 0;
  const nx = -best.tangent.x * grade + normal.x * bankSlope;
  const ny = 1;
  const nz = -(-best.tangent.y * grade + normal.y * bankSlope);
  const nLen = Math.hypot(nx, ny, nz) || 1;
  return {
    s: best.s,
    lateralM,
    surface,
    onRoad: surface === "asphalt" || surface === "kerb" || surface === "concrete",
    headingRad: Math.atan2(best.tangent.y, best.tangent.x),
    nearest: best.nearest,
    tangent: best.tangent,
    normal,
    elevationM: elevationM + lateralM * bankSlope,
    bankSlope,
    normal3: { x: nx / nLen, y: ny / nLen, z: nz / nLen },
    halfWidthM,
  };
}

export function elevationAt(track: TrackLayout, point: Vec2): number {
  return queryTrack(track, point).elevationM;
}

export function surfaceGrip(surface: SurfaceKind): number {
  switch (surface) {
    case "asphalt":
      return 1.38;
    case "kerb":
      return 1.08;
    case "concrete":
      return 1.22;
    case "grass":
      return 0.48;
    case "gravel":
      return 0.62;
    case "dirt":
      return 0.58;
    case "snow":
      return 0.34;
    case "ice":
      return 0.18;
    case "barrier":
      return 0.9;
  }
}

export function isInsideBarrier(track: TrackLayout, point: Vec2, marginM = 0): boolean {
  const q = queryTrack(track, point);
  return Math.abs(q.lateralM) <= track.barrierOffsetM - marginM;
}

export function querySurface3(
  track: TrackLayout,
  xM: number,
  yM: number,
): { heightM: number; normal: { x: number; y: number; z: number }; surface: SurfaceKind; grip: number; bankSlope: number } {
  const q = queryTrack(track, { x: xM, y: yM });
  return {
    heightM: q.elevationM,
    normal: q.normal3,
    surface: q.surface === "barrier" ? "grass" : q.surface,
    grip: surfaceGrip(q.surface === "barrier" ? "grass" : q.surface),
    bankSlope: q.bankSlope,
  };
}
