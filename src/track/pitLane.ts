/**
 * Synthetic pit lane attached to every playable circuit.
 *
 * Geometry, box spacing, and the 60 km/h limit are **estimated**.
 * They are not surveyed pit complexes and must not be labelled accurate.
 */

import type { TrackLayout } from "./types";
import { queryTrack } from "./query";

export const PIT_SPEED_LIMIT_M_S = 16.67;
export const PIT_LANE_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport Phase 5 synthetic pit lane",
  note: "Entry/exit stations, lane offset, and box spacing are estimated, not surveyed.",
};

export interface PitBox {
  boxIndex: number;
  sM: number;
  lateralOffsetM: number;
}

export interface PitLaneSpec {
  entrySM: number;
  exitSM: number;
  speedLimitMS: number;
  side: "left" | "right";
  laneOffsetM: number;
  laneHalfWidthM: number;
  boxes: PitBox[];
  provenance: typeof PIT_LANE_PROVENANCE;
}

export interface PitQuery {
  inLane: boolean;
  inEntry: boolean;
  inExit: boolean;
  inSpeedZone: boolean;
  boxIndex: number | null;
  sM: number;
  lateralM: number;
}

function wrapS(s: number, lengthM: number): number {
  return ((s % lengthM) + lengthM) % lengthM;
}

function sInWrappedRange(s: number, start: number, end: number, lengthM: number): boolean {
  const wrapped = wrapS(s, lengthM);
  if (start <= end) return wrapped >= start && wrapped <= end;
  return wrapped >= start || wrapped <= end;
}

export function pitSideSign(side: PitLaneSpec["side"]): number {
  return side === "left" ? 1 : -1;
}

export function synthesizePitLane(track: TrackLayout): PitLaneSpec {
  const lengthM = track.lengthM;
  const entrySM = wrapS(lengthM - Math.min(220, lengthM * 0.12), lengthM);
  const exitSM = Math.min(90, lengthM * 0.06);
  const laneOffsetM = track.roadHalfWidthM + 5.4;
  const boxes: PitBox[] = [];
  for (let i = 0; i < 8; i += 1) {
    boxes.push({
      boxIndex: i,
      sM: wrapS(18 + i * 11, lengthM),
      lateralOffsetM: laneOffsetM,
    });
  }
  return {
    entrySM,
    exitSM,
    speedLimitMS: PIT_SPEED_LIMIT_M_S,
    side: "right",
    laneOffsetM,
    laneHalfWidthM: 3.2,
    boxes,
    provenance: PIT_LANE_PROVENANCE,
  };
}

export function queryPitLane(
  track: TrackLayout,
  pit: PitLaneSpec,
  point: { x: number; y: number },
): PitQuery {
  const road = queryTrack(track, point);
  const sign = pitSideSign(pit.side);
  const onPitSide = road.lateralM * sign > track.roadHalfWidthM - 0.4;
  const inBand =
    onPitSide && Math.abs(road.lateralM) <= pit.laneOffsetM + pit.laneHalfWidthM + 0.6;
  const inWindow = sInWrappedRange(road.s, pit.entrySM, pit.exitSM, track.lengthM);
  const inLane = inBand && inWindow;
  const inEntry = inLane && sInWrappedRange(road.s, pit.entrySM, wrapS(pit.entrySM + 40, track.lengthM), track.lengthM);
  const inExit = inLane && sInWrappedRange(road.s, wrapS(pit.exitSM - 30, track.lengthM), pit.exitSM, track.lengthM);
  let boxIndex: number | null = null;
  if (inLane) {
    let best = Infinity;
    for (const box of pit.boxes) {
      const ds = Math.min(Math.abs(road.s - box.sM), track.lengthM - Math.abs(road.s - box.sM));
      if (ds < 5.5 && ds < best) {
        best = ds;
        boxIndex = box.boxIndex;
      }
    }
  }
  return {
    inLane,
    inEntry,
    inExit,
    inSpeedZone: inLane,
    boxIndex,
    sM: road.s,
    lateralM: road.lateralM,
  };
}

export function pitLanePose(
  track: TrackLayout,
  pit: PitLaneSpec,
  sM: number,
): { xM: number; yM: number; headingRad: number } {
  const s = wrapS(sM, track.lengthM);
  let best = track.samples[0];
  let bestDs = Infinity;
  for (const sample of track.samples) {
    const ds = Math.min(Math.abs(sample.s - s), track.lengthM - Math.abs(sample.s - s));
    if (ds < bestDs) {
      bestDs = ds;
      best = sample;
    }
  }
  const sign = pitSideSign(pit.side);
  return {
    xM: best.position.x + best.normal.x * sign * pit.laneOffsetM,
    yM: best.position.y + best.normal.y * sign * pit.laneOffsetM,
    headingRad: Math.atan2(best.tangent.y, best.tangent.x),
  };
}
