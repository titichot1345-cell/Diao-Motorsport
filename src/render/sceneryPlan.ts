/**
 * Deterministic trackside placement and LOD tier selection.
 * Heights come from the same contour sampler as the terrain mesh.
 * Trees, grass, grandstands, marshals, and the pit pad sit outside the barrier corridor.
 */

import { clamp } from "../core/units";
import type { TrackLayout, TrackSample } from "../track/types";
import { terrainThemeId, type ContourScratch, type TerrainTheme } from "./terrainField";
import type { LodBands } from "./qualityScaler";

export type TreeVariant = "conifer" | "deciduous" | "palm" | "urban";
export type AnchorKind = "tree" | "grass" | "grandstand" | "marshal" | "pit";
export type LodTier = "near" | "mid" | "far" | "culled";

export interface SceneryAnchor {
  kind: AnchorKind;
  variant: TreeVariant | "grass" | "structure";
  xM: number;
  yM: number;
  heightM: number;
  yawRad: number;
  scale: number;
  distM: number;
  lateralAbsM: number;
  /** Outward unit normal in the track plane, away from the centreline. */
  outXM: number;
  outYM: number;
}

export const CORRIDOR_MARGIN_M = 0.45;
export const TREE_BUDGET = 2200;
export const GRASS_BUDGET = 3600;

const THEME_TREES: Record<TerrainTheme, readonly TreeVariant[]> = {
  eifel: ["conifer", "conifer", "deciduous"],
  forest: ["deciduous", "conifer", "deciduous"],
  urban: ["urban", "urban", "palm"],
  alpine: ["conifer", "deciduous", "conifer"],
  grass: ["deciduous", "conifer", "palm"],
};

export function treeVariantsForTheme(theme: TerrainTheme): readonly TreeVariant[] {
  return THEME_TREES[theme];
}

export function treeVariantForTrack(trackId: string, salt01: number): TreeVariant {
  const variants = treeVariantsForTheme(terrainThemeId(trackId));
  const index = Math.min(variants.length - 1, Math.floor(clamp(salt01, 0, 0.999) * variants.length));
  return variants[index];
}

export function hash01(index: number, salt: number): number {
  let n = Math.imul(index | 0, 374761393) ^ Math.imul(salt | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function clearsBarrierCorridor(
  distM: number,
  lateralAbsM: number,
  barrierOffsetM: number,
  marginM = CORRIDOR_MARGIN_M,
): boolean {
  const limit = barrierOffsetM + marginM;
  return distM >= limit && lateralAbsM >= limit;
}

export function lodTierForDistance(distanceM: number, bands: LodBands): LodTier {
  if (!Number.isFinite(distanceM) || distanceM < 0) return "culled";
  if (distanceM < bands.nearM) return "near";
  if (distanceM < bands.midM) return "mid";
  if (distanceM < bands.farM) return "far";
  return "culled";
}

export function keepsDensity(index: number, density: number): boolean {
  const keep = clamp(density, 0.05, 1);
  if (keep >= 0.999) return true;
  return hash01(index, 19) < keep;
}

export function resolveAnchorTier(
  index: number,
  xM: number,
  yM: number,
  cameraXM: number,
  cameraYM: number,
  bands: LodBands,
  density: number,
): LodTier {
  if (!keepsDensity(index, density)) return "culled";
  return lodTierForDistance(Math.hypot(xM - cameraXM, yM - cameraYM), bands);
}

function spacingForBudget(lengthM: number, sides: number, spacingM: number, budget: number): number {
  const estimate = (lengthM / Math.max(1, spacingM)) * sides;
  if (estimate <= budget) return spacingM;
  return (lengthM * sides) / budget;
}

function sampleStride(track: TrackLayout, spacingM: number): number {
  const n = Math.max(1, track.samples.length);
  const mean = track.lengthM / n;
  return Math.max(1, Math.round(spacingM / Math.max(mean, 0.4)));
}

function facingYaw(normalX: number, normalY: number, side: 1 | -1): number {
  // Local +Z should point back at the track. World Z is -track Y.
  return Math.atan2(-side * normalX, side * normalY);
}

type Sampler = (x: number, y: number, out: ContourScratch) => void;

function placeOutside(
  sample: TrackSample,
  side: 1 | -1,
  lateralM: number,
  barrierOffsetM: number,
  sampleAt: Sampler,
  scratch: ContourScratch,
): { xM: number; yM: number; heightM: number; distM: number; lateralAbsM: number; outXM: number; outYM: number } | null {
  let lateral = lateralM;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const xM = sample.position.x + sample.normal.x * side * lateral;
    const yM = sample.position.y + sample.normal.y * side * lateral;
    sampleAt(xM, yM, scratch);
    const lateralAbsM = Math.abs(scratch.lateralM);
    if (clearsBarrierCorridor(scratch.distM, lateralAbsM, barrierOffsetM)) {
      return {
        xM,
        yM,
        heightM: scratch.heightM,
        distM: scratch.distM,
        lateralAbsM,
        outXM: sample.normal.x * side,
        outYM: sample.normal.y * side,
      };
    }
    lateral += 7 + attempt * 5;
  }
  return null;
}

function pushAnchor(list: SceneryAnchor[], anchor: SceneryAnchor | null): void {
  if (anchor) list.push(anchor);
}

function makeAnchor(
  kind: AnchorKind,
  variant: SceneryAnchor["variant"],
  placed: NonNullable<ReturnType<typeof placeOutside>>,
  yawRad: number,
  scale: number,
): SceneryAnchor {
  return {
    kind,
    variant,
    xM: placed.xM,
    yM: placed.yM,
    heightM: placed.heightM,
    yawRad,
    scale,
    distM: placed.distM,
    lateralAbsM: placed.lateralAbsM,
    outXM: placed.outXM,
    outYM: placed.outYM,
  };
}

export function planTracksideAnchors(track: TrackLayout, sampleAt: Sampler): SceneryAnchor[] {
  const anchors: SceneryAnchor[] = [];
  const n = track.samples.length;
  if (n === 0) return anchors;
  const scratch: ContourScratch = { heightM: 0, distM: 0, lateralM: 0 };
  const barrier = track.barrierOffsetM;

  const treeSpacing = spacingForBudget(track.lengthM, 2, 18, TREE_BUDGET);
  const treeStep = sampleStride(track, treeSpacing);
  for (let i = 0; i < n; i += treeStep) {
    const sample = track.samples[i];
    for (const side of [1, -1] as const) {
      const salt = hash01(i + (side > 0 ? 3 : 11), 7);
      const lateral = barrier + 5.2 + salt * 8.5;
      const placed = placeOutside(sample, side, lateral, barrier, sampleAt, scratch);
      if (!placed) continue;
      pushAnchor(
        anchors,
        makeAnchor(
          "tree",
          treeVariantForTrack(track.id, hash01(i + side, 29)),
          placed,
          salt * Math.PI * 2,
          0.88 + hash01(i + side * 5, 41) * 0.42,
        ),
      );
    }
  }

  const grassSpacing = spacingForBudget(track.lengthM, 2, 8, GRASS_BUDGET);
  const grassStep = sampleStride(track, grassSpacing);
  for (let i = 0; i < n; i += grassStep) {
    const sample = track.samples[i];
    for (const side of [1, -1] as const) {
      const salt = hash01(i + (side > 0 ? 17 : 23), 13);
      const lateral = barrier + 1.05 + salt * 2.6;
      const placed = placeOutside(sample, side, lateral, barrier, sampleAt, scratch);
      if (!placed) continue;
      pushAnchor(
        anchors,
        makeAnchor("grass", "grass", placed, salt * Math.PI * 2, 0.75 + salt * 0.45),
      );
    }
  }

  const standSpacing = Math.max(420, track.lengthM / 6);
  const standStep = sampleStride(track, standSpacing);
  let stands = 0;
  for (let i = 0; i < n && stands < 6; i += standStep) {
    const sample = track.samples[i];
    if (Math.abs(sample.curvature) > 0.014 && stands > 0) continue;
    const side = -1 as const;
    const placed = placeOutside(sample, side, barrier + 14, barrier, sampleAt, scratch);
    if (!placed) continue;
    pushAnchor(
      anchors,
      makeAnchor("grandstand", "structure", placed, facingYaw(sample.normal.x, sample.normal.y, side), 1),
    );
    stands += 1;
  }
  if (stands === 0) {
    const sample = track.samples[Math.min(8, n - 1)];
    const side = -1 as const;
    const placed = placeOutside(sample, side, barrier + 14, barrier, sampleAt, scratch);
    if (placed) {
      pushAnchor(
        anchors,
        makeAnchor("grandstand", "structure", placed, facingYaw(sample.normal.x, sample.normal.y, side), 1),
      );
    }
  }

  const marshalSpacing = Math.max(220, track.lengthM / 48);
  const marshalStep = sampleStride(track, marshalSpacing);
  let marshals = 0;
  for (let i = 0; i < n && marshals < 64; i += marshalStep) {
    const sample = track.samples[i];
    const side: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const placed = placeOutside(sample, side, barrier + 2.1, barrier, sampleAt, scratch);
    if (!placed) continue;
    pushAnchor(
      anchors,
      makeAnchor("marshal", "structure", placed, facingYaw(sample.normal.x, sample.normal.y, side), 1),
    );
    marshals += 1;
  }

  const pitSample = track.samples[Math.min(8, n - 1)];
  const pitSide = -1 as const;
  const pitPlaced = placeOutside(pitSample, pitSide, barrier + 16, barrier, sampleAt, scratch);
  if (pitPlaced) {
    pushAnchor(
      anchors,
      makeAnchor(
        "pit",
        "structure",
        pitPlaced,
        Math.atan2(pitSample.tangent.x, pitSample.tangent.y),
        1,
      ),
    );
  }

  return anchors;
}

export function anchorsOfKind(anchors: readonly SceneryAnchor[], kind: AnchorKind): SceneryAnchor[] {
  return anchors.filter((anchor) => anchor.kind === kind);
}
