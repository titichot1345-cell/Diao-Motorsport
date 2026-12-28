/**
 * Live flag state for the player HUD.
 * Distances and slow-car thresholds are **estimated**.
 */

export type FlagKind = "green" | "yellow" | "blue" | "white" | "checkered";

export interface FlagCarSample {
  id: string;
  classRank: number;
  sM: number;
  speedMS: number;
  finished: boolean;
  lap: number;
}

export interface FlagEvalInput {
  player: FlagCarSample;
  others: FlagCarSample[];
  trackLengthM: number;
  sessionFinished: boolean;
  raceLaps: number;
  sessionMode: "practice" | "qualifying" | "race" | "time_trial";
}

function aheadDistanceM(fromSM: number, toSM: number, lengthM: number): number {
  return ((toSM - fromSM) % lengthM + lengthM) % lengthM;
}

export function evaluatePlayerFlag(input: FlagEvalInput): FlagKind {
  if (input.sessionFinished) return "checkered";
  if (input.sessionMode === "race" && input.player.lap >= input.raceLaps) return "white";

  for (const other of input.others) {
    if (other.finished) continue;
    const ahead = aheadDistanceM(input.player.sM, other.sM, input.trackLengthM);
    if (ahead > 8 && ahead < 70 && other.speedMS < 8) return "yellow";
  }

  for (const other of input.others) {
    if (other.classRank <= input.player.classRank) continue;
    const behind = aheadDistanceM(other.sM, input.player.sM, input.trackLengthM);
    if (behind > 4 && behind < 45 && other.speedMS > input.player.speedMS + 2) return "blue";
  }

  return "green";
}

export function flagLabel(flag: FlagKind): string {
  switch (flag) {
    case "green":
      return "GREEN";
    case "yellow":
      return "YELLOW";
    case "blue":
      return "BLUE";
    case "white":
      return "WHITE";
    case "checkered":
      return "CHECKERED";
  }
}
