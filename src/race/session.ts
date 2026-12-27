import { dot, sub } from "../core/math";
import type { TrackLayout } from "../track/types";

export interface RaceState {
  lap: number;
  nextCheckpoint: number;
  currentLapTimeS: number;
  lastLapTimeS: number | null;
  bestLapTimeS: number | null;
  lapValid: boolean;
  finishedLaps: number;
  running: boolean;
}

export function createRaceState(): RaceState {
  return {
    lap: 1,
    nextCheckpoint: 1,
    currentLapTimeS: 0,
    lastLapTimeS: null,
    bestLapTimeS: null,
    lapValid: true,
    finishedLaps: 0,
    running: true,
  };
}

function crossedGate(
  prev: { x: number; y: number },
  curr: { x: number; y: number },
  gate: TrackLayout["checkpoints"][number],
  halfWidthM: number,
): boolean {
  const prevSide = dot(sub(prev, gate.position), gate.tangent);
  const currSide = dot(sub(curr, gate.position), gate.tangent);
  if (!(prevSide < 0 && currSide >= 0)) return false;
  const lateral = Math.abs(dot(sub(curr, gate.position), gate.normal));
  return lateral <= halfWidthM + 1.5;
}

export function updateRace(
  race: RaceState,
  track: TrackLayout,
  prevPos: { x: number; y: number },
  currPos: { x: number; y: number },
  dtS: number,
): RaceState {
  if (!race.running) return race;
  const next: RaceState = { ...race, currentLapTimeS: race.currentLapTimeS + dtS };
  const width = track.roadHalfWidthM + track.kerbWidthM + 2;

  for (const gate of track.checkpoints) {
    if (!crossedGate(prevPos, currPos, gate, width)) continue;
    if (gate.id === next.nextCheckpoint) {
      if (gate.id === 0) {
        if (next.lapValid && next.finishedLaps + 1 >= 1 && next.currentLapTimeS > 1) {
          next.lastLapTimeS = next.currentLapTimeS;
          if (next.bestLapTimeS === null || next.currentLapTimeS < next.bestLapTimeS) {
            next.bestLapTimeS = next.currentLapTimeS;
          }
          next.finishedLaps += 1;
          next.lap += 1;
        }
        next.currentLapTimeS = 0;
        next.lapValid = true;
        next.nextCheckpoint = 1;
      } else {
        next.nextCheckpoint = gate.id === 2 ? 0 : gate.id + 1;
      }
    } else if (gate.id === 0 && next.nextCheckpoint !== 0) {
      next.lapValid = false;
    }
  }
  return next;
}

export function formatLapTime(timeS: number | null): string {
  if (timeS === null || !Number.isFinite(timeS)) return "--:--.---";
  const clamped = Math.max(0, timeS);
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped - minutes * 60;
  const whole = Math.floor(seconds);
  const millis = Math.floor((seconds - whole) * 1000);
  return `${minutes}:${whole.toString().padStart(2, "0")}.${millis.toString().padStart(3, "0")}`;
}
