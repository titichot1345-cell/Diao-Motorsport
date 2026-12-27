/**
 * Pure 1:1 track environment constants and layout helpers.
 * Visual palette values are art targets (estimated), not surveyed materials.
 * Physics and render share SI metres: 1 world unit = 1 m.
 */

import type { TrackLayout } from "./types";

export const WORLD_UNIT_M = 1;

export const COUNTERSTEER_PALETTE = {
  asphalt: "#3F4247",
  asphaltRacingLine: "#34373B",
  edgeLine: "#EDEDED",
  kerbRed: "#C82828",
  kerbWhite: "#F0F0F0",
  grassA: "#3F6E2C",
  grassB: "#527D36",
  treelineA: "#243D22",
  treelineB: "#35522C",
  armco: "#9A9EA3",
  skyZenith: "#6FA6DC",
  skyHorizon: "#C9DDF0",
} as const;

export const EDGE_LINE_WIDTH_M = 0.15;
export const KERB_HEIGHT_M = 0.04;
export const KERB_STRIPE_M = 1.0;
export const GANTRY_CLEARANCE_M = 5.5;
export const BRAKE_BOARD_DISTANCES_M = [150, 100, 50] as const;
export const CONTACT_SHADOW_OFFSET_M = 0.015;

export interface EnvironmentPropCounts {
  kerbSegments: number;
  brakeBoards: number;
  treeInstances: number;
  hasPit: boolean;
  hasGantry: boolean;
  hasGrandstand: boolean;
  gantryClearanceM: number;
  edgeLineWidthM: number;
}

export function hexToInt(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16);
}

export function countKerbSegments(track: TrackLayout): number {
  return track.samples.filter((sample) => sample.kerb).length;
}

export function environmentPropCounts(track: TrackLayout, brakeBoardCount: number, treeInstances: number): EnvironmentPropCounts {
  return {
    kerbSegments: countKerbSegments(track),
    brakeBoards: brakeBoardCount,
    treeInstances,
    hasPit: true,
    hasGantry: true,
    hasGrandstand: true,
    gantryClearanceM: GANTRY_CLEARANCE_M,
    edgeLineWidthM: EDGE_LINE_WIDTH_M,
  };
}

export function asphaltInTargetRange(hex: string = COUNTERSTEER_PALETTE.asphalt): boolean {
  const n = hexToInt(hex);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return r >= 0x38 && r <= 0x46 && g >= 0x3b && g <= 0x4a && b >= 0x40 && b <= 0x50;
}
