import buriram from "../data/tracks/buriram.json";
import catalunya from "../data/tracks/catalunya.json";
import clayridge from "../data/tracks/clayridge.json";
import fuji from "../data/tracks/fuji.json";
import lagunaSeca from "../data/tracks/laguna-seca.json";
import leMans from "../data/tracks/le-mans.json";
import portimao from "../data/tracks/portimao.json";
import spa from "../data/tracks/spa.json";
import nurburgringGp from "../data/tracks/nurburgring-gp.pack.json";
import nordschleife from "../data/tracks/nordschleife.pack.json";
import { buildSamples, computeBounds, sectorCheckpoints, startPoseFromSamples } from "./geometry";
import { loadPackTrack, type PackTrackFile } from "./pack";
import type { TrackLayout, TrackProvenance } from "./types";
import { wecToDiaoSi } from "./wecCoords";

export const TRACK_IDS = [
  "clayridge",
  "laguna-seca",
  "spa",
  "le-mans",
  "fuji",
  "portimao",
  "catalunya",
  "buriram",
  "nurburgring-gp",
  "nordschleife",
] as const;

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

const CATALOG_FILES: Record<TrackId, CatalogTrackFile> = {
  clayridge: clayridge as CatalogTrackFile,
  "laguna-seca": lagunaSeca as CatalogTrackFile,
  spa: spa as CatalogTrackFile,
  "le-mans": leMans as CatalogTrackFile,
  fuji: fuji as CatalogTrackFile,
  portimao: portimao as CatalogTrackFile,
  catalunya: catalunya as CatalogTrackFile,
  buriram: buriram as CatalogTrackFile,
  "nurburgring-gp": {
    id: "nurburgring-gp",
    name: "Nürburgring GP",
    country: "Germany",
    description: "Estimated Nürburgring GP pack layout",
    source: "Bacinger / OpenTrackData / TUMFTM pack",
    license: "ODbL 1.0 / MIT / LGPL-3.0",
    attribution:
      "© OpenStreetMap contributors (ODbL 1.0); OpenTrackData; AWS Terrain Tiles; Bacinger f1-circuits (MIT); TUMFTM (LGPL-3.0 when used)",
    accuracy: "Estimated GIS pack, not a survey",
    officialLength: 5148,
    generatedLength: 5148,
    width: 12,
    widthStatus: "Variable pack width",
    direction: "cw",
    startStatus: "approximate",
    geometryStatus: "pack",
    elevationStatus: "DEM estimated",
    bankingStatus: "illustrative",
    pitLaneStatus: "illustrative",
    points: [],
  },
  nordschleife: {
    id: "nordschleife",
    name: "Nürburgring Nordschleife",
    country: "Germany",
    description: "Estimated Nordschleife pack layout",
    source: "OpenTrackData OSM lap profile",
    license: "ODbL 1.0 / MIT / LGPL-3.0",
    attribution:
      "© OpenStreetMap contributors (ODbL 1.0); OpenTrackData; AWS Terrain Tiles; Bacinger f1-circuits (MIT); TUMFTM (LGPL-3.0 when used)",
    accuracy: "Estimated GIS pack, not a survey",
    officialLength: 20832,
    generatedLength: 20832,
    width: 8.5,
    widthStatus: "Variable pack width",
    direction: "cw",
    startStatus: "approximate",
    geometryStatus: "pack",
    elevationStatus: "DEM estimated",
    bankingStatus: "illustrative Karussell",
    pitLaneStatus: "illustrative staging",
    points: [],
  },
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
  return id === "nurburgring-gp" || id === "nordschleife";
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
    // Catalog arrays are [wec_x, wec_z, elevation_m] for WEC-ported circuits.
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

export function loadCatalogTrack(id: TrackId): TrackLayout {
  const cached = cache.get(id);
  if (cached) return cached;
  if (id === "nurburgring-gp") {
    const layout = loadPackTrack(
      nurburgringGp as PackTrackFile,
      "models/tracks/T26_nurburgring-gp/nurburgring-gp.glb",
      "models/tracks/T26_nurburgring-gp/nurburgring-gp_collision.glb",
    );
    cache.set(id, layout);
    return layout;
  }
  if (id === "nordschleife") {
    const layout = loadPackTrack(
      nordschleife as PackTrackFile,
      "models/tracks/T27_nordschleife/nordschleife.glb",
      "models/tracks/T27_nordschleife/nordschleife_collision.glb",
    );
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
    const file = CATALOG_FILES[id];
    return {
      id,
      name: file.name,
      country: file.country,
      lengthM: file.officialLength ?? file.generatedLength,
      officialLengthM: file.officialLength,
      widthM: file.width,
      provenance: provenanceFor(file),
      accuracyNote: file.accuracy,
      geometryStatus: file.geometryStatus,
      license: file.license ?? "Unknown",
      attribution: file.attribution ?? file.license ?? file.source,
    };
  });
}

export function getCatalogFile(id: TrackId): CatalogTrackFile {
  return CATALOG_FILES[id];
}
