/**
 * Seekable 120 Hz input-replay player used by Watch Replay.
 */

import { FIXED_DT_S } from "../core/timestep";
import { applyCarSetup } from "../physics/setup";
import { getVehiclePreset, type VehicleParams } from "../physics/params";
import { integrateVehicle, setVehicleErsMode } from "../physics/vehicle";
import { stepEnvironment, type EnvironmentState } from "../physics/environment";
import { stepRealRoad, type RealRoadState } from "../physics/realroad";
import { queryTrack } from "../track/query";
import { loadTrack } from "../track/catalog";
import type { TrackLayout } from "../track/types";
import type { VehicleState } from "../physics/types";
import { decodeReplayTicks, cloneSnapshot, type InputReplay } from "./inputReplay";
import { driveFromReplayTick, type ReplayTickInput } from "./codec";

export class InputReplayPlayer {
  readonly replay: InputReplay;
  readonly ticks: ReplayTickInput[];
  readonly track: TrackLayout;
  readonly params: VehicleParams;
  vehicle: VehicleState;
  env: EnvironmentState;
  realroad: RealRoadState;
  tickIndex = 0;
  distanceM = 0;

  constructor(replay: InputReplay) {
    this.replay = replay;
    this.ticks = decodeReplayTicks(replay);
    this.track = loadTrack(replay.metadata.trackId);
    this.params = applyCarSetup(getVehiclePreset(replay.metadata.carId), replay.metadata.setup);
    const start = cloneSnapshot(replay.start);
    this.vehicle = start.vehicle;
    this.env = start.env;
    this.realroad = start.realroad;
  }

  get durationS(): number {
    return this.ticks.length * FIXED_DT_S;
  }

  get timeS(): number {
    return this.tickIndex * FIXED_DT_S;
  }

  currentTick(): ReplayTickInput | null {
    if (this.tickIndex <= 0) return this.ticks[0] ?? null;
    return this.ticks[Math.min(this.ticks.length, this.tickIndex) - 1] ?? null;
  }

  reset(): void {
    const start = cloneSnapshot(this.replay.start);
    this.vehicle = start.vehicle;
    this.env = start.env;
    this.realroad = start.realroad;
    this.tickIndex = 0;
    this.distanceM = 0;
  }

  stepOnce(): boolean {
    if (this.tickIndex >= this.ticks.length) return false;
    const tick = this.ticks[this.tickIndex];
    const prevX = this.vehicle.xM;
    const prevY = this.vehicle.yM;
    this.env = stepEnvironment(this.env, FIXED_DT_S);
    const query = queryTrack(this.track, { x: this.vehicle.xM, y: this.vehicle.yM });
    this.realroad = stepRealRoad(this.realroad, this.env, FIXED_DT_S, query.s, query.onRoad);
    if (this.vehicle.ersMode !== tick.ersMode) {
      this.vehicle = setVehicleErsMode(this.vehicle, tick.ersMode, this.params.hybridEnabled);
    }
    this.vehicle = integrateVehicle(this.vehicle, driveFromReplayTick(tick), FIXED_DT_S, this.track, this.params, {
      env: this.env,
      realroad: this.realroad,
      assists: this.replay.metadata.assists,
      pitLimiterActive: tick.pitLimiter,
    });
    this.distanceM += Math.hypot(this.vehicle.xM - prevX, this.vehicle.yM - prevY);
    this.tickIndex += 1;
    return true;
  }

  seekTick(targetTick: number): void {
    const clamped = Math.max(0, Math.min(this.ticks.length, Math.round(targetTick)));
    if (clamped < this.tickIndex) this.reset();
    while (this.tickIndex < clamped) this.stepOnce();
  }

  seekTime(timeS: number): void {
    this.seekTick(timeS / FIXED_DT_S);
  }
}
