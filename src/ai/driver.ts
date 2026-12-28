/**
 * Kinematic-hybrid AI driver: racing-line follow, curvature braking,
 * lateral avoidance, blue-flag yield, and simple pit scheduling.
 * Speeds, lookahead, and pit thresholds are **estimated**.
 */

import { clamp, wrapAngle } from "../core/units";
import type { UiClassGroup, VehicleParams } from "../physics/params";
import type { VehicleState } from "../physics/types";
import { queryTrack, stationIndex } from "../track/query";
import { generateRacingLine } from "../track/racingLine";
import { surfaceProperties } from "../track/surface";
import type { TrackLayout } from "../track/types";
import { pitLanePose, type PitLaneSpec } from "../track/pitLane";
import {
  CLASS_LAT_ACCEL_M_S2,
  CLASS_RANK,
  CLASS_TOP_SPEED_M_S,
  DIFFICULTY_PROFILES,
  type AiDifficulty,
} from "./difficulty";

export interface AiNeighbor {
  id: string;
  xM: number;
  yM: number;
  sM: number;
  lateralM: number;
  speedMS: number;
  classId: UiClassGroup;
}

export interface AiDriverState {
  id: string;
  name: string;
  carId: VehicleParams["id"];
  classId: UiClassGroup;
  difficulty: AiDifficulty;
  vehicle: VehicleState;
  targetLateralM: number;
  pitRequested: boolean;
  inPit: boolean;
  finished: boolean;
}

export interface AiStepContext {
  track: TrackLayout;
  pit: PitLaneSpec;
  neighbors: AiNeighbor[];
  hold: boolean;
  rollingSpeedMS: number;
  dtS: number;
  raceLaps: number;
  finishedLaps: number;
}

function wrapDeltaS(from: number, to: number, lengthM: number): number {
  return ((to - from) % lengthM + lengthM) % lengthM;
}

function sampleAtS(track: TrackLayout, sM: number) {
  const s = track.closed === false ? Math.min(track.lengthM, Math.max(0, sM)) : ((sM % track.lengthM) + track.lengthM) % track.lengthM;
  const i = stationIndex(track, s);
  const a = track.samples[i];
  const b = track.samples[Math.min(i + 1, track.samples.length - 1)];
  return s - a.s <= b.s - s ? a : b;
}

function surfacePaceScale(track: TrackLayout, sM: number): number {
  const sample = sampleAtS(track, sM);
  const kind = queryTrack(track, sample.position).surface;
  const gripScale = clamp(surfaceProperties(kind === "barrier" ? "grass" : kind).grip / 1.38, 0.28, 1);
  return 0.55 + 0.45 * gripScale;
}

function cornerSpeedMS(track: TrackLayout, sM: number, classId: UiClassGroup, lookM: number): number {
  let minSpeed = CLASS_TOP_SPEED_M_S[classId];
  const steps = 10;
  const pace = surfacePaceScale(track, sM);
  for (let i = 1; i <= steps; i += 1) {
    const sample = sampleAtS(track, sM + (lookM * i) / steps);
    const kappa = Math.max(1e-4, Math.abs(sample.curvature));
    const v = Math.sqrt((CLASS_LAT_ACCEL_M_S2[classId] * pace) / kappa);
    minSpeed = Math.min(minSpeed, v);
  }
  return minSpeed;
}

export function shouldAiPit(vehicle: VehicleState, params: VehicleParams, finishedLaps: number): boolean {
  if (finishedLaps < 1) return false;
  const wear = Math.max(vehicle.tires.fl.wearPct, vehicle.tires.fr.wearPct, vehicle.tires.rl.wearPct, vehicle.tires.rr.wearPct);
  const fuelLow = vehicle.fuelL < params.fuelCapacityL * 0.18;
  const veLow = vehicle.virtualEnergyPct != null && vehicle.virtualEnergyPct < 16;
  return fuelLow || veLow || wear > 62;
}

export function stepAiDriver(driver: AiDriverState, params: VehicleParams, ctx: AiStepContext): AiDriverState {
  const next: AiDriverState = {
    ...driver,
    vehicle: { ...driver.vehicle, tires: { ...driver.vehicle.tires } },
  };
  if (next.finished) {
    next.vehicle.uMs *= 0.96;
    return next;
  }

  if (ctx.hold && ctx.rollingSpeedMS <= 0.05) {
    next.vehicle.uMs = 0;
    next.vehicle.vMs = 0;
    next.vehicle.timeS += ctx.dtS;
    return next;
  }

  const query = queryTrack(ctx.track, { x: next.vehicle.xM, y: next.vehicle.yM });
  const profile = DIFFICULTY_PROFILES[next.difficulty];
  const classRank = CLASS_RANK[next.classId];

  if (!next.pitRequested && ctx.track.closed !== false && shouldAiPit(next.vehicle, params, ctx.finishedLaps)) {
    next.pitRequested = true;
  }

  let targetSpeed =
    Math.min(CLASS_TOP_SPEED_M_S[next.classId], cornerSpeedMS(ctx.track, query.s, next.classId, profile.brakeLookaheadM)) *
    profile.paceScale;
  const line = generateRacingLine(ctx.track);
  const linePoint = line.points[Math.min(line.points.length - 1, Math.floor((query.s / ctx.track.lengthM) * line.points.length))];
  let targetLat = linePoint?.lateralM ?? Math.sign(sampleAtS(ctx.track, query.s + 18).curvature || 1) * -1.15;
  targetLat += (profile.mistake01 - 0.05) * 1.4;

  if (next.pitRequested || next.inPit) {
    targetSpeed = Math.min(targetSpeed, 16.2);
    targetLat = (ctx.pit.side === "left" ? 1 : -1) * ctx.pit.laneOffsetM;
    next.inPit = true;
  }

  for (const other of ctx.neighbors) {
    if (other.id === next.id) continue;
    const ahead = ctx.track.closed === false ? other.sM - query.s : wrapDeltaS(query.s, other.sM, ctx.track.lengthM);
    const behind = ctx.track.closed === false ? query.s - other.sM : wrapDeltaS(other.sM, query.s, ctx.track.lengthM);
    if (ahead > 3 && ahead < 26) {
      const slipstream = ahead < 14 && Math.abs(other.lateralM - query.lateralM) < 1.6;
      if (slipstream) targetSpeed = Math.max(targetSpeed, other.speedMS + 1.4 * profile.paceScale);
      else targetSpeed = Math.min(targetSpeed, Math.max(8, other.speedMS - 1.2));
      if (Math.abs(other.lateralM - query.lateralM) < 2.1) {
        const preferred = next.targetLateralM >= other.lateralM ? 1 : -1;
        const passSide = (profile.skillPct >= 90 ? 2.8 : 2.2) * preferred;
        targetLat = clamp(other.lateralM + passSide, -(ctx.track.roadHalfWidthM - 0.9), ctx.track.roadHalfWidthM - 0.9);
      }
    }
    if (behind > 2 && behind < 16 && Math.abs(other.lateralM - query.lateralM) < 2.4 && profile.skillPct >= 100) {
      targetLat = clamp(
        query.lateralM + (other.lateralM >= query.lateralM ? -1.1 : 1.1),
        -(ctx.track.roadHalfWidthM - 0.9),
        ctx.track.roadHalfWidthM - 0.9,
      );
    }
    if (CLASS_RANK[other.classId] > classRank && behind > 3 && behind < 38) {
      const yieldSide = query.lateralM >= 0 ? 1 : -1;
      targetLat = yieldSide * (ctx.track.roadHalfWidthM - 1.1);
      targetSpeed *= 0.92;
    }
  }

  if (ctx.hold) {
    targetSpeed = ctx.rollingSpeedMS;
  }

  const speed = Math.hypot(next.vehicle.uMs, next.vehicle.vMs);
  const stuck = speed < 3.2 && !ctx.hold;
  if (stuck) targetSpeed = Math.max(targetSpeed, 12 * profile.paceScale);
  const accel = targetSpeed > speed ? 7.8 * profile.paceScale : -12.4;
  const nextSpeed = Math.max(stuck ? 2.4 : 0, speed + accel * ctx.dtS);
  const latLimit = Math.max(0.8, (query.halfWidthM ?? ctx.track.roadHalfWidthM) - 0.85);
  targetLat = clamp(targetLat, -latLimit, latLimit);
  next.targetLateralM += clamp(targetLat - next.targetLateralM, -2.6 * ctx.dtS, 2.6 * ctx.dtS);
  next.targetLateralM = clamp(next.targetLateralM, -latLimit, latLimit);

  if (next.inPit) {
    const pose = pitLanePose(ctx.track, ctx.pit, query.s + nextSpeed * ctx.dtS);
    next.vehicle.xM = pose.xM;
    next.vehicle.yM = pose.yM;
    next.vehicle.headingRad = pose.headingRad;
    if (query.s > ctx.pit.exitSM - 8 && query.s < ctx.pit.exitSM + 6 && next.pitRequested) {
      next.vehicle.fuelL = params.fuelCapacityL;
      next.vehicle.fuelKg = params.fuelCapacityL * 0.745;
      next.pitRequested = false;
      next.inPit = false;
    }
  } else {
    const lookAheadM = Math.max(8, nextSpeed * 0.42);
    const look = sampleAtS(ctx.track, query.s + lookAheadM);
    const xM = look.position.x + look.normal.x * next.targetLateralM;
    const yM = look.position.y + look.normal.y * next.targetLateralM;
    const desiredHeading = Math.atan2(yM - next.vehicle.yM, xM - next.vehicle.xM);
    const yawCap = clamp(1.15 + nextSpeed * 0.035, 1.2, 3.4);
    next.vehicle.headingRad = wrapAngle(
      next.vehicle.headingRad + clamp(wrapAngle(desiredHeading - next.vehicle.headingRad), -yawCap * ctx.dtS, yawCap * ctx.dtS),
    );
    next.vehicle.xM += Math.cos(next.vehicle.headingRad) * nextSpeed * ctx.dtS;
    next.vehicle.yM += Math.sin(next.vehicle.headingRad) * nextSpeed * ctx.dtS;
    const recovered = queryTrack(ctx.track, { x: next.vehicle.xM, y: next.vehicle.yM });
    if (Math.abs(recovered.lateralM) > latLimit + 0.6) {
      next.vehicle.xM = recovered.nearest.x + recovered.normal.x * Math.sign(recovered.lateralM) * latLimit;
      next.vehicle.yM = recovered.nearest.y + recovered.normal.y * Math.sign(recovered.lateralM) * latLimit;
      next.vehicle.headingRad = recovered.headingRad;
    }
  }

  next.vehicle.uMs = nextSpeed;
  next.vehicle.vMs = 0;
  next.vehicle.steerRad = clamp(next.targetLateralM * 0.04, -params.maxSteerRad, params.maxSteerRad);
  next.vehicle.wheelOmegaRadS = nextSpeed / Math.max(0.2, params.wheelRadiusM);
  next.vehicle.rpm = clamp(params.idleRpm + nextSpeed * 78, params.idleRpm, params.redlineRpm);
  next.vehicle.timeS += ctx.dtS;
  next.vehicle.fuelL = Math.max(0, next.vehicle.fuelL - ctx.dtS * 0.012);
  next.vehicle.fuelKg = next.vehicle.fuelL * 0.745;
  const after = queryTrack(ctx.track, { x: next.vehicle.xM, y: next.vehicle.yM });
  next.vehicle.surface = after.surface === "barrier" ? "grass" : after.surface;
  if (ctx.finishedLaps >= ctx.raceLaps && ctx.raceLaps > 0) next.finished = true;
  return next;
}
