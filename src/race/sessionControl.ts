/**
 * Practice / Qualifying / Race session controller, including estimated start lights.
 */

export type SessionMode = "practice" | "qualifying" | "race" | "time_trial";
export type StartType = "standing" | "rolling";
export type SessionPhase = "grid" | "lights" | "racing" | "finished";

export const SESSION_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport Phase 5 session rules",
  note: "Start-light timing, qualifying duration, and rolling-start speed are estimated.",
};

export interface SessionControlState {
  mode: SessionMode;
  startType: StartType;
  phase: SessionPhase;
  lightsLit: number;
  phaseTimeS: number;
  sessionTimeS: number;
  raceLaps: number;
  qualifyingTimeS: number;
  holdCars: boolean;
  rollingSpeedMS: number;
}

export function createSessionControl(options: {
  mode: SessionMode;
  startType: StartType;
  raceLaps: number;
  qualifyingTimeS?: number;
}): SessionControlState {
  const racingImmediately = options.mode !== "race";
  return {
    mode: options.mode,
    startType: options.startType,
    phase: racingImmediately ? "racing" : "lights",
    lightsLit: racingImmediately ? 0 : 1,
    phaseTimeS: 0,
    sessionTimeS: 0,
    raceLaps: options.raceLaps,
    qualifyingTimeS: options.qualifyingTimeS ?? 180,
    holdCars: !racingImmediately,
    rollingSpeedMS: options.startType === "rolling" ? 18 : 0,
  };
}

export function stepSessionControl(state: SessionControlState, dtS: number, playerFinishedLaps: number): SessionControlState {
  const next = { ...state, phaseTimeS: state.phaseTimeS + dtS, sessionTimeS: state.sessionTimeS + dtS };
  if (next.phase === "finished") return next;

  if (next.phase === "lights") {
    const slot = Math.min(5, 1 + Math.floor(next.phaseTimeS / 0.85));
    next.lightsLit = slot;
    if (next.phaseTimeS >= 5.1) {
      next.phase = "racing";
      next.lightsLit = 0;
      next.holdCars = false;
      next.phaseTimeS = 0;
    }
    return next;
  }

  if (next.mode === "qualifying" && next.sessionTimeS >= next.qualifyingTimeS) {
    next.phase = "finished";
    next.holdCars = true;
    return next;
  }
  if (next.mode === "practice" && next.sessionTimeS >= next.qualifyingTimeS) {
    next.phase = "finished";
    next.holdCars = true;
    return next;
  }
  if (next.mode === "time_trial") {
    return next;
  }
  if (next.mode === "race" && playerFinishedLaps >= next.raceLaps) {
    next.phase = "finished";
  }
  return next;
}

export function startLightCount(state: SessionControlState): number {
  return state.phase === "lights" ? state.lightsLit : 0;
}
