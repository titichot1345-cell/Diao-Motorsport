/**
 * Estimated brake-board placement along the racing line.
 * Corner locations are inferred from centreline curvature; provenance is estimated.
 */

import type { TrackLayout, TrackSample } from "./types";
import { BRAKE_BOARD_DISTANCES_M } from "./environmentSpec";

export interface BrakeBoardPlacement {
  id: string;
  cornerId: string;
  distanceBeforeTurnInM: 150 | 100 | 50;
  turnInSM: number;
  sM: number;
  side: "left" | "right";
  sample: TrackSample;
}

function wrapS(s: number, lengthM: number): number {
  return ((s % lengthM) + lengthM) % lengthM;
}

function sampleAtS(track: TrackLayout, sM: number): TrackSample {
  const s = wrapS(sM, track.lengthM);
  let best = track.samples[0];
  let bestD = Infinity;
  for (const sample of track.samples) {
    const d = Math.abs(sample.s - s);
    if (d < bestD) {
      bestD = d;
      best = sample;
    }
  }
  return best;
}

export function findTurnIns(track: TrackLayout, minAbsCurvature = 0.012): TrackSample[] {
  const corners: TrackSample[] = [];
  const n = track.samples.length;
  for (let i = 0; i < n; i += 1) {
    const prev = track.samples[(i - 1 + n) % n];
    const cur = track.samples[i];
    const next = track.samples[(i + 1) % n];
    const rising = Math.abs(cur.curvature) >= minAbsCurvature && Math.abs(cur.curvature) >= Math.abs(prev.curvature);
    const peak = Math.abs(cur.curvature) >= Math.abs(next.curvature);
    if (rising && peak) corners.push(cur);
  }
  return corners;
}

export function layoutBrakeBoards(track: TrackLayout): BrakeBoardPlacement[] {
  const boards: BrakeBoardPlacement[] = [];
  const corners = findTurnIns(track);
  corners.forEach((corner, index) => {
    const outside: "left" | "right" = corner.curvature >= 0 ? "right" : "left";
    for (const distance of BRAKE_BOARD_DISTANCES_M) {
      const sM = wrapS(corner.s - distance, track.lengthM);
      boards.push({
        id: `bb_${index}_${distance}`,
        cornerId: `c${index + 1}`,
        distanceBeforeTurnInM: distance,
        turnInSM: corner.s,
        sM,
        side: outside,
        sample: sampleAtS(track, sM),
      });
    }
  });
  return boards;
}

export function brakeBoardDistanceErrorM(board: BrakeBoardPlacement, track: TrackLayout): number {
  const expected = wrapS(board.turnInSM - board.distanceBeforeTurnInM, track.lengthM);
  let delta = Math.abs(board.sM - expected);
  delta = Math.min(delta, track.lengthM - delta);
  return delta;
}
