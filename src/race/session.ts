import { dot, sub } from "../core/math";
import type { TrackLayout } from "../track/types";
import { queryTrack } from "../track/query";

export type SectorTimesS = [number | null, number | null, number | null];

export interface RaceState {
  lap: number;
  nextCheckpoint: number;
  currentLapTimeS: number;
  lastLapTimeS: number | null;
  bestLapTimeS: number | null;
  lapValid: boolean;
  finishedLaps: number;
  running: boolean;
  currentSectorTimesS: SectorTimesS;
  lastSectorTimesS: SectorTimesS;
  bestSectorTimesS: SectorTimesS;
}

function emptySectors(): SectorTimesS {
  return [null, null, null];
}

function copySectors(sectors: SectorTimesS | undefined): SectorTimesS {
  return sectors ? [sectors[0], sectors[1], sectors[2]] : emptySectors();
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
    currentSectorTimesS: emptySectors(),
    lastSectorTimesS: emptySectors(),
    bestSectorTimesS: emptySectors(),
  };
}

function recordBestSectors(next: RaceState): void {
  for (let i = 0; i < 3; i += 1) {
    const split = next.lastSectorTimesS[i];
    if (split === null) continue;
    if (next.bestSectorTimesS[i] === null || split < (next.bestSectorTimesS[i] ?? Infinity)) {
      next.bestSectorTimesS[i] = split;
    }
  }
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
  if (track.closed === false) {
    const next: RaceState = {
      ...race,
      currentLapTimeS: race.currentLapTimeS + dtS,
      currentSectorTimesS: copySectors(race.currentSectorTimesS),
      lastSectorTimesS: copySectors(race.lastSectorTimesS),
      bestSectorTimesS: copySectors(race.bestSectorTimesS),
    };
    const current = queryTrack(track, currPos);
    if (Math.abs(current.lateralM) > track.barrierOffsetM) return next;
    for (const gate of track.checkpoints) {
      if (gate.id <= 0 || gate.id !== next.nextCheckpoint) continue;
      const reached = gate.id === 3 ? current.s >= track.lengthM - 1 : current.s >= gate.s;
      if (!reached) break;
      if (gate.id === 1) {
        next.currentSectorTimesS[0] = next.currentLapTimeS;
        next.nextCheckpoint = 2;
      } else if (gate.id === 2) {
        const sector1 = next.currentSectorTimesS[0] ?? 0;
        next.currentSectorTimesS[1] = next.currentLapTimeS - sector1;
        next.nextCheckpoint = 3;
      } else if (gate.id === 3) {
        const sector1 = next.currentSectorTimesS[0] ?? 0;
        const sector2 = next.currentSectorTimesS[1] ?? 0;
        next.currentSectorTimesS[2] = next.currentLapTimeS - sector1 - sector2;
        next.lastLapTimeS = next.currentLapTimeS;
        next.lastSectorTimesS = copySectors(next.currentSectorTimesS);
        if (next.lapValid && (next.bestLapTimeS === null || next.currentLapTimeS < next.bestLapTimeS)) {
          next.bestLapTimeS = next.currentLapTimeS;
        }
        if (next.lapValid) recordBestSectors(next);
        next.finishedLaps = 1;
        next.running = false;
      } else {
        next.nextCheckpoint = gate.id + 1;
      }
    }
    return next;
  }
  const next: RaceState = {
    ...race,
    currentLapTimeS: race.currentLapTimeS + dtS,
    currentSectorTimesS: copySectors(race.currentSectorTimesS),
    lastSectorTimesS: copySectors(race.lastSectorTimesS),
    bestSectorTimesS: copySectors(race.bestSectorTimesS),
  };
  const width = track.roadHalfWidthM + track.kerbWidthM + 2;

  for (const gate of track.checkpoints) {
    if (!crossedGate(prevPos, currPos, gate, width)) continue;
    if (gate.id === next.nextCheckpoint) {
      if (gate.id === 0) {
        if (next.lapValid && next.finishedLaps + 1 >= 1 && next.currentLapTimeS > 1) {
          const sector1 = next.currentSectorTimesS[0] ?? 0;
          const sector2 = next.currentSectorTimesS[1] ?? 0;
          next.currentSectorTimesS[2] = next.currentLapTimeS - sector1 - sector2;
          next.lastLapTimeS = next.currentLapTimeS;
          next.lastSectorTimesS = copySectors(next.currentSectorTimesS);
          if (next.bestLapTimeS === null || next.currentLapTimeS < next.bestLapTimeS) {
            next.bestLapTimeS = next.currentLapTimeS;
          }
          recordBestSectors(next);
          next.finishedLaps += 1;
          next.lap += 1;
        }
        next.currentLapTimeS = 0;
        next.currentSectorTimesS = emptySectors();
        next.lapValid = true;
        next.nextCheckpoint = 1;
      } else {
        if (gate.id === 1) next.currentSectorTimesS[0] = next.currentLapTimeS;
        if (gate.id === 2) {
          const sector1 = next.currentSectorTimesS[0] ?? 0;
          next.currentSectorTimesS[1] = next.currentLapTimeS - sector1;
        }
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
