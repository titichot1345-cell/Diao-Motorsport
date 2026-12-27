import {
  AIR_DENSITY_KG_M3,
  STANDARD_GRAVITY_M_S2,
  clamp,
  msToKmh,
  radSToRpm,
  signNonZero,
  wrapAngle,
} from "../core/units";
import type { DriveInput } from "../input/types";
import { queryTrack, surfaceGrip } from "../track/query";
import type { TrackLayout } from "../track/types";
import { VEHICLE_PARAMS, type VehicleParams } from "./params";
import type { VehicleReadout, VehicleState } from "./types";

export function createVehicleState(track: TrackLayout, params: VehicleParams = VEHICLE_PARAMS): VehicleState {
  const gear = 1;
  const wheelOmega = params.idleRpm / radSToRpm(1) / (params.gearRatios[0] * params.finalDrive);
  return {
    timeS: 0,
    xM: track.startPose.position.x,
    yM: track.startPose.position.y,
    headingRad: track.startPose.headingRad,
    uMs: 0,
    vMs: 0,
    yawRateRadS: 0,
    steerRad: 0,
    gear,
    rpm: params.idleRpm,
    wheelOmegaRadS: Math.max(1, wheelOmega),
    surface: "asphalt",
    lastAxMs2: 0,
    lastAyMs2: 0,
  };
}

function engineTorque(rpm: number, params: VehicleParams): number {
  const x = clamp((rpm - params.idleRpm) / (params.redlineRpm - params.idleRpm), 0, 1);
  const curve = 0.55 + 0.45 * Math.sin(Math.PI * clamp(x * 0.92 + 0.08, 0, 1));
  return params.peakEngineTorqueNm * curve;
}

function autoShift(state: VehicleState, params: VehicleParams): void {
  if (state.gear < params.gearRatios.length && state.rpm > params.shiftUpRpm && state.uMs > 4) {
    state.gear += 1;
  } else if (state.gear > 1 && state.rpm < params.shiftDownRpm) {
    state.gear -= 1;
  }
}

function updateRpm(state: VehicleState, params: VehicleParams, throttle = 0): void {
  const ratio = params.gearRatios[state.gear - 1] * params.finalDrive;
  const wheelRpm = radSToRpm(Math.abs(state.uMs) / params.wheelRadiusM);
  const gearedRpm = wheelRpm * ratio;
  const launchRpm = params.idleRpm + throttle * 2800;
  const clutch = clamp(1 - Math.abs(state.uMs) / params.clutchSpeedMs, 0, 1);
  const blended = gearedRpm * (1 - clutch) + Math.max(gearedRpm, launchRpm) * clutch;
  state.rpm = clamp(Math.max(params.idleRpm, blended), params.idleRpm, params.redlineRpm + 200);
  state.wheelOmegaRadS = state.uMs / params.wheelRadiusM;
}

export function integrateVehicle(
  state: VehicleState,
  input: DriveInput,
  dtS: number,
  track: TrackLayout,
  params: VehicleParams = VEHICLE_PARAMS,
): VehicleState {
  const next: VehicleState = { ...state };
  const throttle = clamp(input.throttle, 0, 1);
  const brake = clamp(input.brake, 0, 1);
  const steerCmd = clamp(input.steer, -1, 1);

  const steerTarget = steerCmd * params.maxSteerRad;
  const maxDelta = params.steerRateRadS * dtS;
  next.steerRad += clamp(steerTarget - next.steerRad, -maxDelta, maxDelta);

  const query = queryTrack(track, { x: next.xM, y: next.yM });
  next.surface = query.surface === "barrier" ? "grass" : query.surface;
  const mu = surfaceGrip(next.surface) * (params.tireGrip / 1.38);
  const g = STANDARD_GRAVITY_M_S2;
  const mass = params.massKg;
  const speedNow = Math.hypot(next.uMs, next.vMs);
  const downforceN = 0.5 * AIR_DENSITY_KG_M3 * params.downforceClA * speedNow * speedNow;
  const fz = mass * g + downforceN;
  const fzFront = fz * (params.rearAxleM / params.wheelbaseM);
  const fzRear = fz * (params.frontAxleM / params.wheelbaseM);

  autoShift(next, params);
  updateRpm(next, params, throttle);

  const ratio = params.gearRatios[next.gear - 1] * params.finalDrive;
  const driveForce =
    throttle * ((engineTorque(next.rpm, params) * ratio * params.drivetrainEfficiency) / params.wheelRadiusM);
  const speed = Math.hypot(next.uMs, next.vMs);
  const brakeForce = brake * params.brakeForceN + (input.handbrake ? params.handbrakeForceN : 0);
  const rolling = params.rollingResistance * fz * (speed > 0.15 ? 1 : 0);
  const drag = 0.5 * AIR_DENSITY_KG_M3 * params.dragCdA * next.uMs * Math.abs(next.uMs);

  let fx = driveForce - drag - signNonZero(next.uMs) * rolling;
  if (Math.abs(next.uMs) > 0.05 || brake + (input.handbrake ? 1 : 0) > 0) {
    fx -= signNonZero(next.uMs || 1) * brakeForce;
  }

  const uSafe = Math.max(2.4, Math.abs(next.uMs));
  const slipFront = Math.atan2(next.vMs + params.frontAxleM * next.yawRateRadS, uSafe) - next.steerRad;
  const slipRear = Math.atan2(next.vMs - params.rearAxleM * next.yawRateRadS, uSafe);
  let fyFront = -params.corneringStiffnessFront * slipFront;
  let fyRear = -params.corneringStiffnessRear * slipRear;

  const maxFront = mu * fzFront;
  const maxRear = mu * fzRear;
  fyFront = clamp(fyFront, -maxFront, maxFront);
  fyRear = clamp(fyRear, -maxRear, maxRear);

  const maxFx = mu * fz;
  const fyTotal = fyFront + fyRear;
  const combined = Math.hypot(fx, fyTotal);
  if (combined > maxFx && combined > 1e-6) {
    const scale = maxFx / combined;
    fx *= scale;
    fyFront *= scale;
    fyRear *= scale;
  }

  const ax = fx / mass + next.vMs * next.yawRateRadS;
  const ay = (fyFront + fyRear) / mass - next.uMs * next.yawRateRadS;
  const yawAcc = (params.frontAxleM * fyFront * Math.cos(next.steerRad) - params.rearAxleM * fyRear) / params.yawInertiaKgM2;

  next.uMs += ax * dtS;
  next.vMs += ay * dtS;
  next.yawRateRadS += yawAcc * dtS;

  if (Math.abs(next.uMs) < 0.12 && throttle < 0.02 && brake > 0.1) {
    next.uMs = 0;
    next.vMs *= 0.4;
    next.yawRateRadS *= 0.4;
  }
  if (speed < 0.4) {
    next.yawRateRadS *= 0.85;
    next.vMs *= 0.85;
  }

  next.headingRad = wrapAngle(next.headingRad + next.yawRateRadS * dtS);
  const cos = Math.cos(next.headingRad);
  const sin = Math.sin(next.headingRad);
  next.xM += (next.uMs * cos - next.vMs * sin) * dtS;
  next.yM += (next.uMs * sin + next.vMs * cos) * dtS;
  next.timeS += dtS;
  next.lastAxMs2 = ax;
  next.lastAyMs2 = ay;

  resolveBarrier(next, track, params);
  updateRpm(next, params, throttle);
  return next;
}

function resolveBarrier(state: VehicleState, track: TrackLayout, params: VehicleParams): void {
  const radius = Math.hypot(params.halfWidthM, params.halfLengthM) * 0.55;
  const q = queryTrack(track, { x: state.xM, y: state.yM });
  const limit = track.barrierOffsetM - radius;
  if (Math.abs(q.lateralM) <= limit) {
    state.surface = q.surface === "barrier" ? "grass" : q.surface;
    return;
  }

  const sign = q.lateralM >= 0 ? 1 : -1;
  const targetLat = sign * limit;
  state.xM = q.nearest.x + q.normal.x * targetLat;
  state.yM = q.nearest.y + q.normal.y * targetLat;

  const cos = Math.cos(state.headingRad);
  const sin = Math.sin(state.headingRad);
  const vx = state.uMs * cos - state.vMs * sin;
  const vy = state.uMs * sin + state.vMs * cos;
  const outward = q.normal.x * sign;
  const outwardY = q.normal.y * sign;
  const vn = vx * outward + vy * outwardY;
  let nvx = vx;
  let nvy = vy;
  if (vn > 0) {
    nvx -= 1.35 * vn * outward;
    nvy -= 1.35 * vn * outwardY;
  }
  nvx *= 0.72;
  nvy *= 0.72;
  state.uMs = nvx * cos + nvy * sin;
  state.vMs = -nvx * sin + nvy * cos;
  state.yawRateRadS *= 0.55;
  state.surface = "barrier";
}

export function getVehicleReadout(state: VehicleState): VehicleReadout {
  const speedMs = Math.hypot(state.uMs, state.vMs);
  return {
    timeS: state.timeS,
    speedMs,
    speedKmh: msToKmh(speedMs),
    headingRad: state.headingRad,
    xM: state.xM,
    yM: state.yM,
    gear: state.gear,
    rpm: state.rpm,
    surface: state.surface,
    steerRad: state.steerRad,
  };
}

export function interpolateVehicle(prev: VehicleState, curr: VehicleState, alpha: number): VehicleState {
  let dHeading = curr.headingRad - prev.headingRad;
  while (dHeading > Math.PI) dHeading -= Math.PI * 2;
  while (dHeading < -Math.PI) dHeading += Math.PI * 2;
  return {
    ...curr,
    xM: prev.xM + (curr.xM - prev.xM) * alpha,
    yM: prev.yM + (curr.yM - prev.yM) * alpha,
    headingRad: wrapAngle(prev.headingRad + dHeading * alpha),
    uMs: prev.uMs + (curr.uMs - prev.uMs) * alpha,
    vMs: prev.vMs + (curr.vMs - prev.vMs) * alpha,
    yawRateRadS: prev.yawRateRadS + (curr.yawRateRadS - prev.yawRateRadS) * alpha,
    steerRad: prev.steerRad + (curr.steerRad - prev.steerRad) * alpha,
    rpm: prev.rpm + (curr.rpm - prev.rpm) * alpha,
    wheelOmegaRadS: prev.wheelOmegaRadS + (curr.wheelOmegaRadS - prev.wheelOmegaRadS) * alpha,
  };
}
