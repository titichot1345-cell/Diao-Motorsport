/**
 * Load Diao-Formula-Circuits-2026 pack tracks into the Diao planar SI frame.
 * GLB: X-east, Y-up, Z-south. Diao: x = glb_x, y = -glb_z, elevation = glb_y.
 * Geometry is estimated / smoothed GIS, not a survey.
 */

import formulaPack from "../data/tracks/formula-pack-catalog.json";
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

export interface FormulaPackTrackMeta {
  packId: string;
  id: string;
  slug: string;
  name: string;
  country: string;
  folder: string;
  visualGlb: string;
  collisionGlb: string;
  jsonFile: string;
  referenceLengthM: number;
  generatedLengthM: number;
  widthMinM: number;
  widthMaxM: number;
  attribution: string;
  centerlineSource: string;
  widthSource: string;
  elevationSource: string;
  status: string;
}

export const FORMULA_PACK_TRACKS: readonly FormulaPackTrackMeta[] = formulaPack.tracks as FormulaPackTrackMeta[];
export const PACK_TRACK_IDS = FORMULA_PACK_TRACKS.map((track) => track.id);
export type PackTrackId = (typeof PACK_TRACK_IDS)[number];

const PACK_LOADERS = import.meta.glob("../data/tracks/pack/*.json", { import: "default" }) as Record<
  string,
  () => Promise<PackTrackFile>
>;
const PACK_JSON_CACHE = new Map<string, PackTrackFile>();

export function isPackTrackId(id: string): id is PackTrackId {
  return PACK_TRACK_IDS.includes(id);
}

export function getFormulaPackTrack(id: string): FormulaPackTrackMeta | undefined {
  return FORMULA_PACK_TRACKS.find((track) => track.id === id);
}

function glbToDiao(point: number[]): { x: number; y: number; elevationM: number } {
  return { x: point[0], y: -point[2], elevationM: point[1] ?? 0 };
}

export function loadPackJson(meta: FormulaPackTrackMeta): PackTrackFile {
  const cached = PACK_JSON_CACHE.get(meta.jsonFile);
  if (!cached) throw new Error(`Pack track JSON ${meta.id} is not preloaded`);
  return cached;
}

export async function preloadPackTrack(id: string): Promise<void> {
  const { preloadExpansionTrack, getExpansionTrack } = await import("./expansion02");
  if (getExpansionTrack(id)) {
    await preloadExpansionTrack(id);
    return;
  }
  const meta = getFormulaPackTrack(id);
  if (!meta || PACK_JSON_CACHE.has(meta.jsonFile)) return;
  const key = Object.keys(PACK_LOADERS).find((path) => path.endsWith(`/${meta.jsonFile}`));
  if (!key) throw new Error(`Missing pack track JSON for ${meta.id}`);
  PACK_JSON_CACHE.set(meta.jsonFile, await PACK_LOADERS[key]());
}

export async function preloadAllPackTracks(): Promise<void> {
  const { preloadAllExpansionTracks } = await import("./expansion02");
  await Promise.all(FORMULA_PACK_TRACKS.map((track) => preloadPackTrack(track.id)));
  await preloadAllExpansionTracks();
}

export function loadPackTrack(
  file: PackTrackFile,
  visualGlbUrl: string,
  collisionGlbUrl: string,
  display?: { id?: string; name?: string; country?: string },
): TrackLayout {
  const points = file.centerline.map((point) => glbToDiao(point));
  const open = file.closed === false;
  if (!open && points.length >= 2) {
    const first = points[0];
    const last = points[points.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 0.05) points.pop();
  }
  const { samples, lengthM } = buildSamples(points, !open);
  let widthSum = 0;
  let maxWidth = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const src = Math.min(
      file.centerline.length - 1,
      Math.round((i / Math.max(1, samples.length - 1)) * (file.centerline.length - 1)),
    );
    const width = file.width_m[Math.min(src, file.width_m.length - 1)] ?? 10;
    const bank = file.bank_slope[Math.min(src, file.bank_slope.length - 1)] ?? 0;
    samples[i] = {
      ...samples[i],
      halfWidthM: width * 0.5,
      bankSlope: bank,
      elevationM: points[Math.min(i, points.length - 1)]?.elevationM ?? samples[i].elevationM,
    ...(open ? { kerb: false } : {}),
    };
    widthSum += width;
    maxWidth = Math.max(maxWidth, width);
  }
  const meanWidth = samples.length > 0 ? widthSum / samples.length : 10;
  const roadHalfWidthM = meanWidth / 2;
  const kerbWidthM = 1.15;
  const runoffWidthM = 8.5;
  const meta = file.metadata;
  const layout: TrackLayout = {
    id: display?.id ?? meta.slug,
    name: display?.name ?? meta.slug,
    country: display?.country ?? "Unknown",
    provenance: "estimated-osm-dem",
    accurate: false,
    accuracyNote:
      "Estimated GIS centreline scaled to the published lap length. Banking, pit lane, and sectors are illustrative, not surveyed.",
    source: meta.centerline_source,
    license: "ODbL 1.0 / MIT / LGPL-3.0",
    attribution: meta.attribution ?? "Original procedural rally stage; event itinerary reference only",
    officialLengthM: meta.reference_length_m,
    generatedLengthM: meta.mesh_centerline_length_3d_m,
    lengthM,
    widthM: meanWidth,
    widthNote: meta.width_source,
    roadHalfWidthM,
    kerbWidthM,
    runoffWidthM,
    barrierOffsetM: Math.max(roadHalfWidthM, maxWidth / 2) + kerbWidthM + runoffWidthM,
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
    closed: file.closed !== false,
    layoutType: (file.metadata as { layout_type?: string }).layout_type ?? "circuit",
  };
  if (open) {
    const surface = (meta as { surface?: string }).surface;
    layout.surfaceProfile = surface === "mixed" ? "mixed" : "uniform";
    layout.defaultSurface =
      surface === "asphalt" ? "asphalt" : surface === "snow" ? "snow" : surface === "dirt" ? "dirt" : "gravel";
    layout.provenance = "synthetic-estimated";
    layout.accuracyNote = "Original procedural rally stage based on the published stage length; not actual GPS or a surveyed road.";
    layout.license = "Original procedural geometry; itinerary references";
    layout.checkpoints = [
      checkpointAt(samples, 0, 0, "Start"),
      checkpointAt(samples, lengthM / 3, 1, "Sector 2"),
      checkpointAt(samples, (2 * lengthM) / 3, 2, "Sector 3"),
      checkpointAt(samples, lengthM, 3, "Finish"),
    ];
  }
  return layout;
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
