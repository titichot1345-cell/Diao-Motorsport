/**
 * Deterministic 120 Hz input-based replay recording and serialization.
 */

import { PHYSICS_HZ, PHYSICS_VERSION } from "../core/timestep";
import type { AssistConfig } from "../physics/assists";
import type { WeatherPreset, TimeOfDayPreset } from "../physics/environment";
import type { CarSetup } from "../physics/setup";
import type { TireCompound } from "../physics/tires";
import type { VehicleState } from "../physics/types";
import type { EnvironmentState } from "../physics/environment";
import type { RealRoadState } from "../physics/realroad";
import { checksumParity, parityFromState, type ReplayParitySample } from "./checksum";
import {
  decodeTicksRle,
  encodeTicksRle,
  INPUT_REPLAY_HZ,
  rleTickCount,
  type PackedTick,
  type ReplayTickInput,
} from "./codec";

export const INPUT_REPLAY_VERSION = 1;
export const GHOST_STORAGE_KEY = "diao.ghost.v1";
export const LAST_REPLAY_STORAGE_KEY = "diao.replay.v1";

export interface PoseKeyframe {
  timeS: number;
  sM: number;
  xM: number;
  yM: number;
  zM: number;
  headingRad: number;
  speedMs: number;
  steerRad: number;
  wheelOmegaRadS: number;
  gear: number;
  rpm: number;
  throttle: number;
  brake: number;
}

export interface ReplayStartSnapshot {
  vehicle: VehicleState;
  env: EnvironmentState;
  realroad: RealRoadState;
}

export interface InputReplayMetadata {
  physicsVersion: string;
  physicsHz: number;
  trackId: string;
  carId: string;
  setup: CarSetup;
  weather: WeatherPreset | string;
  timeOfDay: TimeOfDayPreset | string;
  compound: TireCompound;
  assists: AssistConfig;
  startSeed: number;
  recordedAtMs: number;
}

export interface InputReplay {
  version: 1;
  metadata: InputReplayMetadata;
  start: ReplayStartSnapshot;
  ticksRle: PackedTick[];
  tickCount: number;
  keyframes: PoseKeyframe[];
  lapTimeS: number;
  distanceM: number;
  checksum: string;
  parity: ReplayParitySample;
}

export class InputReplayRecorder {
  readonly ticks: ReplayTickInput[] = [];
  readonly keyframes: PoseKeyframe[] = [];
  start: ReplayStartSnapshot | null = null;
  metadata: InputReplayMetadata | null = null;
  distanceM = 0;
  private lastKeyframeS = -1;

  reset(): void {
    this.ticks.length = 0;
    this.keyframes.length = 0;
    this.start = null;
    this.metadata = null;
    this.distanceM = 0;
    this.lastKeyframeS = -1;
  }

  begin(metadata: InputReplayMetadata, start: ReplayStartSnapshot): void {
    this.reset();
    this.metadata = { ...metadata, setup: { ...metadata.setup }, assists: { ...metadata.assists } };
    this.start = cloneSnapshot(start);
  }

  recordTick(tick: ReplayTickInput, vehicle: VehicleState, sM: number, dtS: number, prevXM: number, prevYM: number): void {
    this.ticks.push({ ...tick });
    this.distanceM += Math.hypot(vehicle.xM - prevXM, vehicle.yM - prevYM);
    const timeS = this.ticks.length / INPUT_REPLAY_HZ;
    if (this.lastKeyframeS < 0 || timeS - this.lastKeyframeS >= 0.05 - 1e-9) {
      this.keyframes.push({
        timeS,
        sM,
        xM: vehicle.xM,
        yM: vehicle.yM,
        zM: vehicle.zM,
        headingRad: vehicle.headingRad,
        speedMs: Math.hypot(vehicle.uMs, vehicle.vMs),
        steerRad: vehicle.steerRad,
        wheelOmegaRadS: vehicle.wheelOmegaRadS,
        gear: vehicle.gear,
        rpm: vehicle.rpm,
        throttle: tick.throttle,
        brake: tick.brake,
      });
      this.lastKeyframeS = timeS;
    }
    void dtS;
  }

  finish(lapTimeS: number, vehicle: VehicleState): InputReplay | null {
    if (!this.metadata || !this.start || this.ticks.length === 0) return null;
    const parity = parityFromState(vehicle, lapTimeS, this.distanceM);
    return {
      version: 1,
      metadata: this.metadata,
      start: cloneSnapshot(this.start),
      ticksRle: encodeTicksRle(this.ticks),
      tickCount: this.ticks.length,
      keyframes: this.keyframes.map((frame) => ({ ...frame })),
      lapTimeS,
      distanceM: this.distanceM,
      checksum: checksumParity(parity),
      parity,
    };
  }
}

export function decodeReplayTicks(replay: InputReplay): ReplayTickInput[] {
  return decodeTicksRle(replay.ticksRle);
}

export function serializeInputReplay(replay: InputReplay): string {
  return JSON.stringify(replay);
}

export function parseInputReplay(raw: unknown): InputReplay | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Partial<InputReplay>;
  if (value.version !== 1 || !value.metadata || !value.start || !Array.isArray(value.ticksRle)) return null;
  if (value.metadata.physicsHz !== PHYSICS_HZ) return null;
  const tickCount = rleTickCount(value.ticksRle as PackedTick[]);
  if (tickCount <= 0) return null;
  return {
    version: 1,
    metadata: value.metadata,
    start: value.start,
    ticksRle: value.ticksRle as PackedTick[],
    tickCount,
    keyframes: Array.isArray(value.keyframes) ? value.keyframes : [],
    lapTimeS: Number(value.lapTimeS) || 0,
    distanceM: Number(value.distanceM) || 0,
    checksum: String(value.checksum ?? ""),
    parity: value.parity ?? parityFromState(value.start.vehicle, Number(value.lapTimeS) || 0, Number(value.distanceM) || 0),
  };
}

export function cloneSnapshot(start: ReplayStartSnapshot): ReplayStartSnapshot {
  return JSON.parse(JSON.stringify(start)) as ReplayStartSnapshot;
}

export function makeReplayMetadata(partial: Omit<InputReplayMetadata, "physicsVersion" | "physicsHz">): InputReplayMetadata {
  return {
    physicsVersion: PHYSICS_VERSION,
    physicsHz: PHYSICS_HZ,
    ...partial,
    setup: { ...partial.setup },
    assists: { ...partial.assists },
  };
}
