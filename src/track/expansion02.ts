/**
 * Diao-Motorsport-Track-Expansion-02 registry.
 * Ships all expansion circuits and the available point-to-point rally stages.
 * Later batches can drop more rally/R* stages into the same loader.
 */

import expansionPack from "../data/tracks/expansion-02-catalog.json";
import type { PackTrackFile } from "./pack";

export interface ExpansionTrackMeta {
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
  layoutType: string;
  closed: boolean;
  kind: "circuit" | "rally";
  event?: string;
  surface?: string;
}

export interface RallyStageMeta {
  packId: string;
  id: string;
  slug: string;
  name: string;
  country: string;
  event?: string;
  surface?: string;
  layoutType: string;
  closed: boolean;
  kind: "rally";
  referenceLengthM: number;
  available: boolean;
}

export const EXPANSION_TRACKS: readonly ExpansionTrackMeta[] = expansionPack.tracks as ExpansionTrackMeta[];
export const EXPANSION_TRACK_IDS = EXPANSION_TRACKS.map((track) => track.id);
export const RALLY_STAGE_CATALOG: readonly RallyStageMeta[] = expansionPack.rallyStages as RallyStageMeta[];

const EXPANSION_LOADERS = import.meta.glob("../data/tracks/expansion-02/*.json", { import: "default" }) as Record<
  string,
  () => Promise<PackTrackFile>
>;
const EXPANSION_JSON_CACHE = new Map<string, PackTrackFile>();

export function getExpansionTrack(id: string): ExpansionTrackMeta | undefined {
  return EXPANSION_TRACKS.find((track) => track.id === id);
}

export function loadExpansionJson(meta: ExpansionTrackMeta): PackTrackFile {
  const cached = EXPANSION_JSON_CACHE.get(meta.jsonFile);
  if (!cached) throw new Error(`Expansion track JSON ${meta.id} is not preloaded`);
  return cached;
}

export async function preloadExpansionTrack(id: string): Promise<void> {
  const meta = getExpansionTrack(id);
  if (!meta || EXPANSION_JSON_CACHE.has(meta.jsonFile)) return;
  const key = Object.keys(EXPANSION_LOADERS).find((path) => path.endsWith(`/${meta.jsonFile}`));
  if (!key) throw new Error(`Missing expansion track JSON for ${meta.id}`);
  EXPANSION_JSON_CACHE.set(meta.jsonFile, await EXPANSION_LOADERS[key]());
}

export async function preloadAllExpansionTracks(): Promise<void> {
  await Promise.all(EXPANSION_TRACKS.map((track) => preloadExpansionTrack(track.id)));
}
