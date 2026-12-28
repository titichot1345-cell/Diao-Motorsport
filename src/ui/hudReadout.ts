import { listGarageTracks } from "./garageCatalog";
import type { RaceState } from "../race/session";

export type HudTrackKind = "circuit" | "rally";
export type DeltaTone = "fast" | "slow" | "even" | "none";

export interface HudProgressModel {
  kind: HudTrackKind;
  modeLabel: string;
  progressLabel: string;
  splitLabel: string;
}

export interface HudTimingModel {
  deltaS: number | null;
  deltaLabel: string;
  deltaTone: DeltaTone;
}

export function resolveHudTrackKind(trackName: string): HudTrackKind {
  const matches = listGarageTracks().filter((track) => track.name === trackName);
  if (matches.some((track) => track.kind === "rally") && matches.every((track) => track.kind === "rally")) {
    return "rally";
  }
  return "circuit";
}

export function formatDeltaS(deltaS: number | null): string {
  if (deltaS === null || !Number.isFinite(deltaS)) return "--.---";
  const sign = deltaS > 0 ? "+" : deltaS < 0 ? "-" : "+";
  return `${sign}${Math.abs(deltaS).toFixed(3)}`;
}

export function hudProgressModel(input: {
  trackName: string;
  lap: number;
  lapTarget: number;
  nextCheckpoint: number;
  finishedLaps: number;
}): HudProgressModel {
  const kind = resolveHudTrackKind(input.trackName);
  if (kind === "rally") {
    const checkpoint = Math.max(1, Math.min(3, input.nextCheckpoint || 1));
    const finished = input.finishedLaps > 0;
    return {
      kind,
      modeLabel: "Stage",
      progressLabel: finished ? "Finish" : `CP ${checkpoint}/3`,
      splitLabel: finished ? "Split Finish" : `Split CP${checkpoint}`,
    };
  }
  return {
    kind,
    modeLabel: "Lap",
    progressLabel: `${input.lap} / ${input.lapTarget}`,
    splitLabel: input.nextCheckpoint <= 1 ? "Split S1" : input.nextCheckpoint === 2 ? "Split S2" : "Split S3",
  };
}

export function hudTimingModel(race: RaceState): HudTimingModel {
  if (race.bestLapTimeS === null || !Number.isFinite(race.bestLapTimeS)) {
    return { deltaS: null, deltaLabel: formatDeltaS(null), deltaTone: "none" };
  }
  const deltaS = race.currentLapTimeS - race.bestLapTimeS;
  const deltaTone: DeltaTone = Math.abs(deltaS) < 0.0005 ? "even" : deltaS < 0 ? "fast" : "slow";
  return { deltaS, deltaLabel: formatDeltaS(deltaS), deltaTone };
}
