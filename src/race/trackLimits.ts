/**
 * Off-track / corner-cut detection.
 * Strike thresholds and the +5 s race penalty are **estimated**.
 */

import type { SurfaceKind } from "../track/types";

export const TRACK_LIMITS_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport Phase 5 track-limits model",
  note: "Off-track dwell, strike counts, and time penalties are estimated.",
};

export interface TrackLimitsState {
  offTrackActive: boolean;
  offTrackDurationS: number;
  warnings: number;
  strikes: number;
  lapInvalidated: boolean;
  lastPenalty: "none" | "warning" | "time_s" | "drive_through";
}

export function createTrackLimitsState(): TrackLimitsState {
  return {
    offTrackActive: false,
    offTrackDurationS: 0,
    warnings: 0,
    strikes: 0,
    lapInvalidated: false,
    lastPenalty: "none",
  };
}

export function isOffTrackSurface(surface: SurfaceKind): boolean {
  return surface === "grass" || surface === "gravel" || surface === "dirt" || surface === "snow" || surface === "ice" || surface === "barrier";
}

export interface TrackLimitsStep {
  state: TrackLimitsState;
  invalidateLap: boolean;
  issued: TrackLimitsState["lastPenalty"];
}

export function stepTrackLimits(
  state: TrackLimitsState,
  surface: SurfaceKind,
  dtS: number,
  sessionMode: "practice" | "qualifying" | "race" | "time_trial",
): TrackLimitsStep {
  const next: TrackLimitsState = { ...state, lastPenalty: "none" };
  const off = isOffTrackSurface(surface);
  let invalidateLap = false;
  let issued: TrackLimitsState["lastPenalty"] = "none";

  if (off) {
    next.offTrackActive = true;
    next.offTrackDurationS += dtS;
    if (next.offTrackDurationS >= 0.18 && !next.lapInvalidated) {
      next.lapInvalidated = true;
      if (sessionMode !== "race") {
        invalidateLap = true;
        issued = "warning";
        next.warnings += 1;
        next.lastPenalty = "warning";
      }
    }
  } else if (next.offTrackActive) {
    if (sessionMode === "race" && next.offTrackDurationS >= 0.18) {
      next.strikes += 1;
      if (next.strikes <= 2) {
        issued = "warning";
        next.warnings += 1;
      } else if (next.strikes === 3) {
        issued = "time_s";
      } else {
        issued = "drive_through";
      }
      next.lastPenalty = issued;
    }
    next.offTrackActive = false;
    next.offTrackDurationS = 0;
  }

  return { state: next, invalidateLap, issued };
}

export function resetLapTrackLimits(state: TrackLimitsState): TrackLimitsState {
  return { ...state, lapInvalidated: false, offTrackActive: false, offTrackDurationS: 0 };
}
