import { distSq, dot, leftNormal, normalize, sub, type Vec2 } from "../core/math";
import type { SurfaceKind, TrackLayout, TrackQuery, TrackSample } from "./types";

function wrapS(s: number, lengthM: number): number {
  return ((s % lengthM) + lengthM) % lengthM;
}

export function nearestSampleIndex(track: TrackLayout, point: Vec2): number {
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

export function classifySurface(track: TrackLayout, lateralM: number, kerb: boolean): SurfaceKind {
  const absLat = Math.abs(lateralM);
  if (absLat > track.barrierOffsetM) return "barrier";
  if (absLat <= track.roadHalfWidthM + 0.05) return "asphalt";
  if (kerb && absLat <= track.roadHalfWidthM + track.kerbWidthM + 0.05) return "kerb";
  return "grass";
}

export function queryTrack(track: TrackLayout, point: Vec2): TrackQuery {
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
  const surface = classifySurface(track, lateralM, sample.kerb);
  const nextIndex = track.samples.findIndex((entry) => entry.s > best.s);
  const a = sample;
  const b = track.samples[(nextIndex === -1 ? 0 : nextIndex) % track.samples.length];
  const span = b.s > a.s ? b.s - a.s : track.lengthM - a.s;
  const t = span > 1e-9 ? Math.min(1, Math.max(0, (best.s - a.s) / span)) : 0;
  const elevationM = a.elevationM + (b.elevationM - a.elevationM) * t;
  return {
    s: best.s,
    lateralM,
    surface,
    onRoad: surface === "asphalt" || surface === "kerb",
    headingRad: Math.atan2(best.tangent.y, best.tangent.x),
    nearest: best.nearest,
    tangent: best.tangent,
    normal,
    elevationM,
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
    case "grass":
      return 0.48;
    case "barrier":
      return 0.9;
  }
}

export function isInsideBarrier(track: TrackLayout, point: Vec2, marginM = 0): boolean {
  const q = queryTrack(track, point);
  return Math.abs(q.lateralM) <= track.barrierOffsetM - marginM;
}
