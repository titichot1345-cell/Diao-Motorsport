/**
 * Time Trial personal-best ghost: storage, pose sampling, and live delta.
 */

import { readJson, writeJson, type KeyValueStore } from "../race/storage";
import { interpolateAngle } from "../core/timestep";
import type { InputReplay, PoseKeyframe } from "./inputReplay";
import { GHOST_STORAGE_KEY, parseInputReplay, serializeInputReplay } from "./inputReplay";

export interface GhostLap {
  trackId: string;
  carId: string;
  lapTimeS: number;
  replay: InputReplay;
}

interface GhostPayload {
  version: 1;
  laps: Record<string, Record<string, GhostLap>>;
}

export interface GhostPose {
  xM: number;
  yM: number;
  zM: number;
  headingRad: number;
  speedMs: number;
  steerRad: number;
  wheelOmegaRadS: number;
  sM: number;
  timeS: number;
}

function emptyPayload(): GhostPayload {
  return { version: 1, laps: {} };
}

function parsePayload(raw: unknown): GhostPayload {
  if (!raw || typeof raw !== "object") return emptyPayload();
  const value = raw as Partial<GhostPayload>;
  if (value.version !== 1 || !value.laps) return emptyPayload();
  return { version: 1, laps: value.laps };
}

export function sampleGhostPose(keyframes: PoseKeyframe[], timeS: number): GhostPose | null {
  if (keyframes.length === 0) return null;
  if (timeS <= keyframes[0].timeS) return poseFromKeyframe(keyframes[0]);
  const last = keyframes[keyframes.length - 1];
  if (timeS >= last.timeS) return poseFromKeyframe(last);
  let hi = 1;
  while (hi < keyframes.length && keyframes[hi].timeS < timeS) hi += 1;
  const a = keyframes[hi - 1];
  const b = keyframes[hi];
  const span = Math.max(1e-9, b.timeS - a.timeS);
  const t = (timeS - a.timeS) / span;
  return {
    xM: a.xM + (b.xM - a.xM) * t,
    yM: a.yM + (b.yM - a.yM) * t,
    zM: a.zM + (b.zM - a.zM) * t,
    headingRad: interpolateAngle(a.headingRad, b.headingRad, t),
    speedMs: a.speedMs + (b.speedMs - a.speedMs) * t,
    steerRad: a.steerRad + (b.steerRad - a.steerRad) * t,
    wheelOmegaRadS: a.wheelOmegaRadS + (b.wheelOmegaRadS - a.wheelOmegaRadS) * t,
    sM: a.sM + (b.sM - a.sM) * t,
    timeS,
  };
}

function poseFromKeyframe(frame: PoseKeyframe): GhostPose {
  return {
    xM: frame.xM,
    yM: frame.yM,
    zM: frame.zM,
    headingRad: frame.headingRad,
    speedMs: frame.speedMs,
    steerRad: frame.steerRad,
    wheelOmegaRadS: frame.wheelOmegaRadS,
    sM: frame.sM,
    timeS: frame.timeS,
  };
}

/** Ghost time at a given track progress. Negative live delta means the player is ahead. */
export function ghostTimeAtProgressS(keyframes: PoseKeyframe[], sM: number): number | null {
  if (keyframes.length === 0) return null;
  if (sM <= keyframes[0].sM) return keyframes[0].timeS;
  const last = keyframes[keyframes.length - 1];
  if (sM >= last.sM) return last.timeS;
  for (let i = 1; i < keyframes.length; i += 1) {
    const a = keyframes[i - 1];
    const b = keyframes[i];
    if (b.sM >= sM) {
      const span = Math.max(1e-6, b.sM - a.sM);
      const t = (sM - a.sM) / span;
      return a.timeS + (b.timeS - a.timeS) * t;
    }
  }
  return last.timeS;
}

export function liveGhostDeltaS(playerLapTimeS: number, playerSM: number, keyframes: PoseKeyframe[]): number | null {
  const ghostTimeS = ghostTimeAtProgressS(keyframes, playerSM);
  if (ghostTimeS === null || !Number.isFinite(playerLapTimeS)) return null;
  return playerLapTimeS - ghostTimeS;
}

export function formatGhostDeltaS(deltaS: number | null): string {
  if (deltaS === null || !Number.isFinite(deltaS)) return "—";
  const sign = deltaS > 0 ? "+" : deltaS < 0 ? "−" : "±";
  return `${sign}${Math.abs(deltaS).toFixed(3)} s`;
}

export class GhostBook {
  private payload: GhostPayload;

  constructor(private readonly store: KeyValueStore) {
    this.payload = parsePayload(readJson(store, GHOST_STORAGE_KEY));
  }

  get(trackId: string, carId: string): GhostLap | null {
    const row = this.payload.laps[trackId]?.[carId];
    if (!row) return null;
    const replay = parseInputReplay(row.replay);
    if (!replay) return null;
    return { ...row, replay };
  }

  saveIfBest(trackId: string, carId: string, lapTimeS: number, replay: InputReplay): boolean {
    if (!Number.isFinite(lapTimeS) || lapTimeS <= 0) return false;
    const previous = this.get(trackId, carId);
    if (previous && previous.lapTimeS <= lapTimeS) return false;
    const stored: GhostLap = { trackId, carId, lapTimeS, replay };
    this.payload.laps[trackId] = { ...(this.payload.laps[trackId] ?? {}), [carId]: stored };
    writeJson(this.store, GHOST_STORAGE_KEY, this.payload);
    return true;
  }

  serialize(): string {
    return JSON.stringify(this.payload);
  }
}

export function ghostFromReplay(trackId: string, carId: string, replay: InputReplay): GhostLap {
  return { trackId, carId, lapTimeS: replay.lapTimeS, replay };
}

export { serializeInputReplay };
