import buriram from "../data/tracks/buriram.json";
import catalunya from "../data/tracks/catalunya.json";
import clayridge from "../data/tracks/clayridge.json";
import fuji from "../data/tracks/fuji.json";
import lagunaSeca from "../data/tracks/laguna-seca.json";
import leMans from "../data/tracks/le-mans.json";
import portimao from "../data/tracks/portimao.json";
import spa from "../data/tracks/spa.json";
import { buildSamples, computeBounds, sectorCheckpoints, startPoseFromSamples } from "./geometry";
import {
  FORMULA_PACK_TRACKS,
  getFormulaPackTrack,
  loadPackJson,
  loadPackTrack,
} from "./pack";
import {
  EXPANSION_TRACKS,
  getExpansionTrack,
  loadExpansionJson,
} from "./expansion02";
import type { TrackLayout, TrackProvenance } from "./types";
import { wecToDiaoSi } from "./wecCoords";

export { preloadPackTrack, preloadAllPackTracks } from "./pack";
export { EXPANSION_TRACK_IDS, RALLY_STAGE_CATALOG, preloadAllExpansionTracks, preloadExpansionTrack } from "./expansion02";

const BASE_TRACK_IDS = [
  "clayridge",
  "laguna-seca",
  "spa",
  "le-mans",
  "fuji",
  "portimao",
  "catalunya",
  "buriram",
] as const;

export const FORMULA_PACK_TRACK_IDS = FORMULA_PACK_TRACKS.map((track) => track.id);
export const EXPANSION_PACK_TRACK_IDS = EXPANSION_TRACKS.map((track) => track.id);

export const TRACK_IDS = [...BASE_TRACK_IDS, ...FORMULA_PACK_TRACK_IDS, ...EXPANSION_PACK_TRACK_IDS] as const;

export type TrackId = (typeof TRACK_IDS)[number];

export const DEFAULT_TRACK_ID: TrackId = "clayridge";

export interface CatalogTrackFile {
  id: string;
  name: string;
  country: string;
  description: string;
  source: string;
  license?: string;
  attribution?: string;
  accuracy: string;
  officialLength: number | null;
  generatedLength: number;
  width: number;
  widthStatus: string;
  direction: string;
  startStatus: string;
  geometryStatus: string;
  elevationStatus: string;
  bankingStatus: string;
  pitLaneStatus: string;
  points: number[][];
}

export interface TrackSummary {
  id: TrackId;
  name: string;
  country: string;
  lengthM: number;
  officialLengthM: number | null;
  widthM: number;
  provenance: TrackProvenance;
  accuracyNote: string;
  geometryStatus: string;
  license: string;
  attribution: string;
}

const CATALOG_FILES: Record<string, CatalogTrackFile> = {
  clayridge: clayridge as CatalogTrackFile,
  "laguna-seca": lagunaSeca as CatalogTrackFile,
  spa: spa as CatalogTrackFile,
  "le-mans": leMans as CatalogTrackFile,
  fuji: fuji as CatalogTrackFile,
  portimao: portimao as CatalogTrackFile,
  catalunya: catalunya as CatalogTrackFile,
  buriram: buriram as CatalogTrackFile,
};

const KERB_WIDTH_M = 1.25;
const RUNOFF_WIDTH_M = 9.5;
const cache = new Map<TrackId, TrackLayout>();

export function isTrackId(id: string): id is TrackId {
  return (TRACK_IDS as readonly string[]).includes(id);
}

function provenanceFor(file: CatalogTrackFile): TrackProvenance {
  if (file.id === "clayridge") return "fictional-design";
  if (file.id === "buriram") return "estimated-original";
  return "estimated-osm-dem";
}

export function isPackVisualTrack(id: string): boolean {
  return Boolean(getFormulaPackTrack(id) || getExpansionTrack(id));
}

function isWecPortedTrack(id: string): boolean {
  return id !== "buriram";
}

function centerlineFromFile(file: CatalogTrackFile) {
  const points = file.points.map((point) => {
    const elevationM = point[2] ?? 0;
    if (!isWecPortedTrack(file.id)) {
      return { x: point[0], y: point[1], elevationM };
    }
    const converted = wecToDiaoSi(point[0], point[1]);
    return { x: converted.xM, y: converted.yM, elevationM };
  });
  if (points.length >= 2) {
    const first = points[0];
    const last = points[points.length - 1];
    const gap = Math.hypot(first.x - last.x, first.y - last.y);
    if (gap < 0.05) points.pop();
  }
  return points;
}

function packSummary(id: string): CatalogTrackFile {
  const meta = getFormulaPackTrack(id) ?? getExpansionTrack(id);
  if (!meta) throw new Error(`Unknown pack track ${id}`);
  return {
    id: meta.id,
    name: meta.name,
    country: meta.country,
    description: `Estimated ${meta.status} pack layout`,
    source: meta.centerlineSource,
    license: "kind" in meta && meta.kind === "rally" ? "Original procedural geometry; itinerary references" : "ODbL 1.0 / MIT / LGPL-3.0",
    attribution: meta.attribution,
    accuracy: "Estimated GIS pack, not a survey",
    officialLength: meta.referenceLengthM,
    generatedLength: meta.generatedLengthM,
    width: (meta.widthMinM + meta.widthMaxM) / 2,
    widthStatus: meta.widthSource,
    direction: "cw",
    startStatus: "approximate",
    geometryStatus: "pack",
    elevationStatus: meta.elevationSource,
    bankingStatus: "illustrative",
    pitLaneStatus: "illustrative",
    points: [],
  };
}

export function loadCatalogTrack(id: TrackId): TrackLayout {
  const cached = cache.get(id);
  if (cached) return cached;
  const pack = getFormulaPackTrack(id);
  if (pack) {
    const layout = loadPackTrack(loadPackJson(pack), pack.visualGlb, pack.collisionGlb, {
      id: pack.id,
      name: pack.name,
      country: pack.country,
    });
    cache.set(id, layout);
    return layout;
  }
  const expansion = getExpansionTrack(id);
  if (expansion) {
    const layout = loadPackTrack(loadExpansionJson(expansion), expansion.visualGlb, expansion.collisionGlb, {
      id: expansion.id,
      name: expansion.name,
      country: expansion.country,
    });
    layout.closed = expansion.closed;
    layout.layoutType = expansion.layoutType;
    cache.set(id, layout);
    return layout;
  }
  const file = CATALOG_FILES[id];
  const points = centerlineFromFile(file);
  if (points.length < 8) {
    throw new Error(`Track ${id} does not contain a usable centreline`);
  }
  const { samples, lengthM } = buildSamples(points);
  const roadHalfWidthM = file.width / 2;
  const layout: TrackLayout = {
    id: file.id,
    name: file.name,
    country: file.country,
    provenance: provenanceFor(file),
    accurate: false,
    accuracyNote: file.accuracy,
    source: file.source,
    license: file.license ?? "Unknown",
    attribution: file.attribution ?? file.license ?? file.source,
    officialLengthM: file.officialLength,
    generatedLengthM: file.generatedLength,
    lengthM,
    widthM: file.width,
    widthNote: file.widthStatus,
    roadHalfWidthM,
    kerbWidthM: KERB_WIDTH_M,
    runoffWidthM: RUNOFF_WIDTH_M,
    barrierOffsetM: roadHalfWidthM + KERB_WIDTH_M + RUNOFF_WIDTH_M,
    samples,
    checkpoints: sectorCheckpoints(samples, lengthM),
    startPose: startPoseFromSamples(samples),
    bounds: computeBounds(samples),
    elevationStatus: file.elevationStatus,
    geometryStatus: file.geometryStatus,
  };
  cache.set(id, layout);
  return layout;
}

export function loadTrack(id: string = DEFAULT_TRACK_ID): TrackLayout {
  if (!isTrackId(id)) {
    throw new Error(`Unknown track id: ${id}`);
  }
  return loadCatalogTrack(id);
}

export function listTracks(): TrackSummary[] {
  return TRACK_IDS.map((id) => {
    const pack = getFormulaPackTrack(id) ?? getExpansionTrack(id);
    const file = pack ? packSummary(id) : CATALOG_FILES[id];
    return {
      id,
      name: file.name,
      country: file.country,
      lengthM: file.officialLength ?? file.generatedLength,
      officialLengthM: file.officialLength,
      widthM: file.width,
      provenance: pack ? ("kind" in pack && pack.kind === "rally" ? "synthetic-estimated" : "estimated-osm-dem") : provenanceFor(file),
      accuracyNote: file.accuracy,
      geometryStatus: file.geometryStatus,
      license: file.license ?? "Unknown",
      attribution: file.attribution ?? file.license ?? file.source,
    };
  });
}

export function getCatalogFile(id: TrackId): CatalogTrackFile {
  return getFormulaPackTrack(id) || getExpansionTrack(id) ? packSummary(id) : CATALOG_FILES[id];
}
