/**
 * Load attached Nürburgring pack tracks into the Diao planar SI frame.
 * GLB: X-east, Y-up, Z-south. Diao: x = glb_x, y = -glb_z, elevation = glb_y.
 * Geometry is estimated / smoothed GIS, not a survey.
 */

import { buildSamples, computeBounds, startPoseFromSamples } from "./geometry";
import type { TrackLayout, TrackSample } from "./types";

export interface PackTrackFile {
  metadata: {
    id: string;
    slug: string;
    reference_length_m: number;
    mesh_centerline_length_3d_m: number;
    width_min_m: number;
    width_max_m: number;
    attribution: string;
    coordinates: string;
    banking: string;
    elevation_source: string;
    centerline_source: string;
    width_source: string;
  };
  closed: boolean;
  centerline: number[][];
  station_m: number[];
  width_m: number[];
  bank_slope: number[];
  pit_centerlines: number[][][];
}

export const PACK_TRACK_IDS = ["nurburgring-gp", "nordschleife"] as const;
export type PackTrackId = (typeof PACK_TRACK_IDS)[number];

export function isPackTrackId(id: string): id is PackTrackId {
  return (PACK_TRACK_IDS as readonly string[]).includes(id);
}

function glbToDiao(point: number[]): { x: number; y: number; elevationM: number } {
  return { x: point[0], y: -point[2], elevationM: point[1] ?? 0 };
}

export function loadPackTrack(file: PackTrackFile, visualGlbUrl: string, collisionGlbUrl: string): TrackLayout {
  const points = file.centerline.map((point) => glbToDiao(point));
  if (points.length >= 2) {
    const first = points[0];
    const last = points[points.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 0.05) points.pop();
  }
  const { samples, lengthM } = buildSamples(points);
  const widthCount = Math.min(file.width_m.length, samples.length);
  let widthSum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const src = Math.min(file.centerline.length - 1, Math.round((i / Math.max(1, samples.length - 1)) * (file.centerline.length - 1)));
    const width = file.width_m[Math.min(src, file.width_m.length - 1)] ?? 10;
    const bank = file.bank_slope[Math.min(src, file.bank_slope.length - 1)] ?? 0;
    samples[i] = {
      ...samples[i],
      halfWidthM: width * 0.5,
      bankSlope: bank,
      elevationM: points[Math.min(i, points.length - 1)]?.elevationM ?? samples[i].elevationM,
    };
    widthSum += width;
  }
  const meanWidth = widthCount > 0 ? widthSum / samples.length : 10;
  const roadHalfWidthM = meanWidth / 2;
  const kerbWidthM = 1.15;
  const runoffWidthM = 8.5;
  const meta = file.metadata;
  const name = meta.slug === "nordschleife" ? "Nürburgring Nordschleife" : "Nürburgring GP";
  return {
    id: meta.slug,
    name,
    country: "Germany",
    provenance: "estimated-osm-dem",
    accurate: false,
    accuracyNote:
      "Estimated GIS centreline scaled to the published lap length. Banking, pit lane, and sectors are illustrative, not surveyed.",
    source: meta.centerline_source,
    license: "ODbL 1.0 / MIT / LGPL-3.0",
    attribution: meta.attribution,
    officialLengthM: meta.reference_length_m,
    generatedLengthM: meta.mesh_centerline_length_3d_m,
    lengthM,
    widthM: meanWidth,
    widthNote: meta.width_source,
    roadHalfWidthM,
    kerbWidthM,
    runoffWidthM,
    barrierOffsetM: roadHalfWidthM + kerbWidthM + runoffWidthM,
    samples: samples as TrackSample[],
    checkpoints: [
      checkpointAt(samples, 0, 0, "Start / Finish"),
      checkpointAt(samples, lengthM / 3, 1, "Sector 2"),
      checkpointAt(samples, (2 * lengthM) / 3, 2, "Sector 3"),
    ],
    startPose: startPoseFromSamples(samples),
    bounds: computeBounds(samples),
    elevationStatus: meta.elevation_source,
    geometryStatus: "Estimated pack GLB + track.json; not a survey",
    visualGlbUrl,
    collisionGlbUrl,
    packCoordinates: "glb-y-up-x-east-z-south",
  };
}

function checkpointAt(samples: TrackSample[], s: number, id: number, name: string) {
  let best = samples[0];
  let bestD = Infinity;
  for (const sample of samples) {
    const d = Math.abs(sample.s - s);
    if (d < bestD) {
      bestD = d;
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
