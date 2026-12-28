/**
 * Headless 120 Hz re-simulation of an input replay.
 * Uses the same environment, RealRoad, and vehicle step as the live player path.
 */

import { FIXED_DT_S } from "../core/timestep";
import { applyCarSetup } from "../physics/setup";
import { getVehiclePreset } from "../physics/params";
import { setVehicleErsMode, integrateVehicle } from "../physics/vehicle";
import { stepEnvironment } from "../physics/environment";
import { stepRealRoad } from "../physics/realroad";
import { queryTrack } from "../track/query";
import { loadTrack } from "../track/catalog";
import type { VehicleState } from "../physics/types";
import { checksumParity, parityFromState, parityWithinTolerance, type ReplayParitySample } from "./checksum";
import { decodeReplayTicks, cloneSnapshot, type InputReplay } from "./inputReplay";
import { driveFromReplayTick } from "./codec";

export interface ReplaySimResult {
  vehicle: VehicleState;
  lapTimeS: number;
  distanceM: number;
  checksum: string;
  parity: ReplayParitySample;
  poses: VehicleState[];
}

export function simulateInputReplay(replay: InputReplay, options: { sampleEvery?: number } = {}): ReplaySimResult {
  const track = loadTrack(replay.metadata.trackId);
  const params = applyCarSetup(getVehiclePreset(replay.metadata.carId), replay.metadata.setup);
  const start = cloneSnapshot(replay.start);
  let vehicle = start.vehicle;
  let env = start.env;
  let realroad = start.realroad;
  const ticks = decodeReplayTicks(replay);
  const sampleEvery = Math.max(1, options.sampleEvery ?? 6);
  const poses: VehicleState[] = [vehicle];
  let distanceM = 0;

  for (let i = 0; i < ticks.length; i += 1) {
    const tick = ticks[i];
    const prevX = vehicle.xM;
    const prevY = vehicle.yM;
    env = stepEnvironment(env, FIXED_DT_S);
    const query = queryTrack(track, { x: vehicle.xM, y: vehicle.yM });
    realroad = stepRealRoad(realroad, env, FIXED_DT_S, query.s, query.onRoad);
    if (vehicle.ersMode !== tick.ersMode) {
      vehicle = setVehicleErsMode(vehicle, tick.ersMode, true);
    }
    vehicle = integrateVehicle(vehicle, driveFromReplayTick(tick), FIXED_DT_S, track, params, {
      env,
      realroad,
      assists: replay.metadata.assists,
      pitLimiterActive: tick.pitLimiter,
    });
    distanceM += Math.hypot(vehicle.xM - prevX, vehicle.yM - prevY);
    if ((i + 1) % sampleEvery === 0) poses.push(vehicle);
  }

  const lapTimeS = ticks.length * FIXED_DT_S;
  const parity = parityFromState(vehicle, lapTimeS, distanceM);
  return {
    vehicle,
    lapTimeS,
    distanceM,
    checksum: checksumParity(parity),
    parity,
    poses,
  };
}

export function verifyInputReplay(replay: InputReplay): {
  ok: boolean;
  simulated: ReplaySimResult;
  checksumMatch: boolean;
  parityMatch: boolean;
} {
  const simulated = simulateInputReplay(replay);
  const checksumMatch = simulated.checksum === replay.checksum;
  const parityMatch = parityWithinTolerance(simulated.parity, replay.parity, {
    poseM: 1e-4,
    headingRad: 1e-4,
    timeS: 1e-9,
    distanceM: 1e-3,
  });
  return { ok: checksumMatch && parityMatch, simulated, checksumMatch, parityMatch };
}
