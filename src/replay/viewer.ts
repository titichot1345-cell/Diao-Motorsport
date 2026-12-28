/**
 * Replay viewer transport: play/pause, scrub, speed, and camera selection.
 */

import type { CameraMode } from "../render/cameras";

export const REPLAY_SPEEDS = [0.25, 0.5, 1, 2, 4] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

export const REPLAY_VIEW_CAMERAS = ["chase", "tv", "cockpit", "orbit"] as const;
export type ReplayViewCamera = (typeof REPLAY_VIEW_CAMERAS)[number];

export interface ReplayViewerState {
  playing: boolean;
  timeS: number;
  durationS: number;
  speed: ReplaySpeed;
  camera: ReplayViewCamera;
}

export interface ReplayTelemetryReadout {
  speedKmh: number;
  rpm: number;
  gear: number;
  throttle: number;
  brake: number;
}

export function isReplaySpeed(value: number): value is ReplaySpeed {
  return (REPLAY_SPEEDS as readonly number[]).includes(value);
}

export function isReplayViewCamera(value: string): value is ReplayViewCamera {
  return (REPLAY_VIEW_CAMERAS as readonly string[]).includes(value);
}

export function cameraModeForReplay(camera: ReplayViewCamera): CameraMode {
  if (camera === "tv") return "tv";
  if (camera === "cockpit") return "cockpit";
  if (camera === "orbit") return "orbit";
  return "chase";
}

export function createReplayViewerState(durationS: number, camera: ReplayViewCamera = "chase"): ReplayViewerState {
  return {
    playing: true,
    timeS: 0,
    durationS: Math.max(0, durationS),
    speed: 1,
    camera,
  };
}

export function setReplayPlaying(state: ReplayViewerState, playing: boolean): ReplayViewerState {
  return { ...state, playing };
}

export function toggleReplayPlaying(state: ReplayViewerState): ReplayViewerState {
  return { ...state, playing: !state.playing };
}

export function scrubReplay(state: ReplayViewerState, timeS: number): ReplayViewerState {
  const durationS = Math.max(0, state.durationS);
  const clamped = Math.max(0, Math.min(durationS, Number.isFinite(timeS) ? timeS : 0));
  return { ...state, timeS: clamped, playing: false };
}

export function setReplaySpeed(state: ReplayViewerState, speed: number): ReplayViewerState {
  return { ...state, speed: isReplaySpeed(speed) ? speed : 1 };
}

export function setReplayCamera(state: ReplayViewerState, camera: string): ReplayViewerState {
  return { ...state, camera: isReplayViewCamera(camera) ? camera : state.camera };
}

export function stepReplayViewer(state: ReplayViewerState, dtS: number): ReplayViewerState {
  if (!state.playing) return state;
  const timeS = Math.min(state.durationS, state.timeS + Math.max(0, dtS) * state.speed);
  return { ...state, timeS, playing: timeS < state.durationS };
}

export function replayCameraLabel(camera: ReplayViewCamera): string {
  if (camera === "tv") return "Trackside TV";
  if (camera === "cockpit") return "Onboard / Cockpit";
  if (camera === "orbit") return "Orbit / Free";
  return "Chase";
}
