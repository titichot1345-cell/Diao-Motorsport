import {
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
import { aeroForces, availableGripN } from "./aero";
import {
  applyAbs,
  applyStabilitySteer,
  applyTractionControl,
  clampAssistConfig,
  nextManualGear,
  PHYSICS_ASSISTS_OFF,
  type AssistConfig,
} from "./assists";
import {
  createEnergyState,
  fuelKgFromLitres,
  liveVehicleMassKg,
  stepEnergy,
  virtualEnergyRatio01,
  type EnergyState,
  type ErsMode,
} from "./energy";
import { createEnvironmentState, type EnvironmentState } from "./environment";
import { VEHICLE_PARAMS, energySpecFromParams, type VehicleParams } from "./params";
import { sampleRealRoad, type RealRoadState } from "./realroad";
import {
  averageTireGrip,
  axleTireGrip,
  cloneTireSet,
  createTireSet,
  stepTireSet,
  type TireCompound,
  type WheelId,
} from "./tires";
import type { VehicleReadout, VehicleState } from "./types";

export interface VehicleInitOptions {
  compound?: TireCompound;
  ersMode?: ErsMode;
  waterDepthMm?: number;
  pose?: { xM: number; yM: number; headingRad: number };
}

export interface SimContext {
  env?: EnvironmentState;
  realroad?: RealRoadState;
  assists?: AssistConfig;
  pitLimiterActive?: boolean;
  pitSpeedLimitMs?: number;
  holdOnGrid?: boolean;
}

const DEFAULT_ENV = createEnvironmentState({ weather: "dry", timeOfDayH: 13, timeScale: 0 });

function chassisDryMassKg(params: VehicleParams): number {
  return Math.max(80, params.massKg - fuelKgFromLitres(params.fuelCapacityL));
}

function energyFromVehicle(state: VehicleState, params: VehicleParams): EnergyState {
  return {
    fuelKg: state.fuelKg,
    fuelL: state.fuelL,
    virtualEnergyJ: state.virtualEnergyJ,
    virtualEnergyCapacityJ: params.virtualEnergyEnabled ? params.virtualEnergyStintJ : null,
    ersSoc01: state.ersSoc01,
    ersMode: state.ersMode,
    ersDeployW: state.ersDeployW,
    ersRegenW: state.ersRegenW,
    limp: state.limp,
    icePowerScale: state.icePowerScale,
  };
}

function applyEnergy(state: VehicleState, energy: EnergyState, dryMassKg: number): void {
  state.fuelKg = energy.fuelKg;
  state.fuelL = energy.fuelL;
  state.virtualEnergyJ = energy.virtualEnergyJ;
  const ratio = virtualEnergyRatio01(energy);
  state.virtualEnergyPct = ratio == null ? null : ratio * 100;
  state.ersSoc01 = energy.ersSoc01;
  state.ersMode = energy.ersMode;
  state.ersDeployW = energy.ersDeployW;
  state.ersRegenW = energy.ersRegenW;
  state.limp = energy.limp;
  state.icePowerScale = energy.icePowerScale;
  state.massKg = liveVehicleMassKg(dryMassKg, energy.fuelKg);
}

export function createVehicleState(
  track: TrackLayout,
  params: VehicleParams = VEHICLE_PARAMS,
  options: VehicleInitOptions = {},
): VehicleState {
  const gear = 1;
  const wheelOmega = params.idleRpm / radSToRpm(1) / (params.gearRatios[0] * params.finalDrive);
  const compound = options.compound ?? "medium";
  const energy = createEnergyState(energySpecFromParams(params), options.ersMode ?? "balanced");
  const tires = createTireSet(compound, options.waterDepthMm ?? 0);
  const dryMassKg = chassisDryMassKg(params);
  const pose = options.pose ?? {
    xM: track.startPose.position.x,
    yM: track.startPose.position.y,
    headingRad: track.startPose.headingRad,
  };
  return {
    timeS: 0,
    xM: pose.xM,
    yM: pose.yM,
    headingRad: pose.headingRad,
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
    massKg: liveVehicleMassKg(dryMassKg, energy.fuelKg),
    fuelKg: energy.fuelKg,
    fuelL: energy.fuelL,
    virtualEnergyJ: energy.virtualEnergyJ,
    virtualEnergyPct: energy.virtualEnergyJ == null ? null : 100,
    ersSoc01: energy.ersSoc01,
    ersMode: energy.ersMode,
    ersDeployW: 0,
    ersRegenW: 0,
    limp: false,
    icePowerScale: 1,
    tires,
    compound,
    lastDownforceN: 0,
    lastDragN: 0,
    lastGripN: 0,
    absActive: false,
    tcActive: false,
    stabilityActive: false,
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

function cloneVehicle(state: VehicleState): VehicleState {
  return {
    ...state,
    tires: cloneTireSet(state.tires),
  };
}

export function integrateVehicle(
  state: VehicleState,
  input: DriveInput,
  dtS: number,
  track: TrackLayout,
  params: VehicleParams = VEHICLE_PARAMS,
  context: SimContext = {},
): VehicleState {
  const next = cloneVehicle(state);
  const env = context.env ?? DEFAULT_ENV;
  const assists = context.assists ? clampAssistConfig(context.assists) : PHYSICS_ASSISTS_OFF;
  let throttleCmd = clamp(input.throttle, 0, 1);
  let brake = clamp(input.brake, 0, 1);
  let steerCmd = clamp(input.steer, -1, 1);
  if (context.holdOnGrid) {
    throttleCmd = 0;
    brake = 1;
    steerCmd = 0;
  }
  if (context.pitLimiterActive) {
    const limit = context.pitSpeedLimitMs ?? 16.67;
    const speed = Math.hypot(next.uMs, next.vMs);
    if (speed > limit) {
      throttleCmd = 0;
      brake = Math.max(brake, 0.42);
    } else {
      throttleCmd = Math.min(throttleCmd, 0.58);
    }
  }
  const spec = energySpecFromParams(params);
  const dryMassKg = chassisDryMassKg(params);

  const energyBefore = energyFromVehicle(next, params);

  const stability = applyStabilitySteer(steerCmd, next.yawRateRadS, speedNowPreview(next), assists.stability01);
  steerCmd = stability.steer;
  next.stabilityActive = stability.active;

  const steerTarget = steerCmd * params.maxSteerRad;
  const maxDelta = params.steerRateRadS * dtS;
  next.steerRad += clamp(steerTarget - next.steerRad, -maxDelta, maxDelta);

  const query = queryTrack(track, { x: next.xM, y: next.yM });
  next.surface = query.surface === "barrier" ? "grass" : query.surface;
  const road = context.realroad ? sampleRealRoad(context.realroad, query.s) : null;
  const waterDepthMm = road?.waterDepthMm ?? env.waterHintMm;
  const realroadGrip = road?.gripMul ?? 1;
  const tireGrip = averageTireGrip(next.tires);
  const mu =
    surfaceGrip(next.surface) * (params.tireGrip / 1.38) * tireGrip * realroadGrip;
  const g = STANDARD_GRAVITY_M_S2;
  const mass = next.massKg;
  const speedNow = Math.hypot(next.uMs, next.vMs);
  const aero = aeroForces(speedNow, params);
  const fz = mass * g + aero.downforceN;
  const fzFront = fz * (params.rearAxleM / params.wheelbaseM) * 0.5 + aero.downforceFrontN * 0.5;
  const fzRear = fz * (params.frontAxleM / params.wheelbaseM) * 0.5 + aero.downforceRearN * 0.5;
  const axleFront = (fzFront + fzFront) * axleTireGrip(next.tires, "front");
  const axleRear = (fzRear + fzRear) * axleTireGrip(next.tires, "rear");

  if (assists.gearbox === "auto") {
    autoShift(next, params);
  } else {
    next.gear = nextManualGear(next.gear, params.gearRatios.length, Boolean(input.shiftUp), Boolean(input.shiftDown));
  }
  updateRpm(next, params, throttleCmd);

  const torque = engineTorque(next.rpm, params);
  const energy = stepEnergy(energyBefore, spec, {
    throttle: throttleCmd,
    brake,
    rpm: next.rpm,
    engineTorqueNm: torque,
    speedMs: speedNow,
    massKg: mass,
    dtS,
  });
  applyEnergy(next, energy, dryMassKg);

  const gripBudgetN = availableGripN(fz, mu);
  const abs = applyAbs(brake, params.brakeForceN, gripBudgetN, assists.abs);
  brake = abs.brake;
  next.absActive = abs.active;

  let throttle = throttleCmd * next.icePowerScale;
  const ratio = params.gearRatios[next.gear - 1] * params.finalDrive;
  let iceForce =
    throttle * ((torque * ratio * params.drivetrainEfficiency) / params.wheelRadiusM);
  const ersForce = next.ersDeployW / Math.max(4, Math.abs(next.uMs) || 4);
  const tc = applyTractionControl(throttle, iceForce + ersForce, gripBudgetN * 0.55, assists.tc);
  throttle = tc.throttle * next.icePowerScale;
  next.tcActive = tc.active;
  iceForce = throttle * ((torque * ratio * params.drivetrainEfficiency) / params.wheelRadiusM);
  const driveForce = iceForce + ersForce;
  const speed = Math.hypot(next.uMs, next.vMs);
  const brakeForce = brake * params.brakeForceN + (input.handbrake ? params.handbrakeForceN : 0);
  const rolling = params.rollingResistance * fz * (speed > 0.15 ? 1 : 0);
  const drag = aero.dragN * Math.sign(next.uMs || 1);

  let fx = driveForce - drag - signNonZero(next.uMs) * rolling;
  if (Math.abs(next.uMs) > 0.05 || brake + (input.handbrake ? 1 : 0) > 0) {
    fx -= signNonZero(next.uMs || 1) * brakeForce;
  }

  const uSafe = Math.max(2.4, Math.abs(next.uMs));
  const slipFront = Math.atan2(next.vMs + params.frontAxleM * next.yawRateRadS, uSafe) - next.steerRad;
  const slipRear = Math.atan2(next.vMs - params.rearAxleM * next.yawRateRadS, uSafe);
  let fyFront = -params.corneringStiffnessFront * slipFront;
  let fyRear = -params.corneringStiffnessRear * slipRear;

  const maxFront = mu * (axleFront / Math.max(0.2, axleTireGrip(next.tires, "front")));
  const maxRear = mu * (axleRear / Math.max(0.2, axleTireGrip(next.tires, "rear")));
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

  const ax = fx / next.massKg + next.vMs * next.yawRateRadS;
  const ay = (fyFront + fyRear) / next.massKg - next.uMs * next.yawRateRadS;
  const yawAcc = (params.frontAxleM * fyFront * Math.cos(next.steerRad) - params.rearAxleM * fyRear) / params.yawInertiaKgM2;

  next.uMs += ax * dtS;
  next.vMs += ay * dtS;
  next.yawRateRadS += yawAcc * dtS;

  if (Math.abs(next.uMs) < 0.12 && throttleCmd < 0.02 && brake > 0.1) {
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
  next.lastDownforceN = aero.downforceN;
  next.lastDragN = aero.dragN;
  next.lastGripN = maxFx;

  const slipEnergy = Math.abs(fx) * Math.abs(next.uMs) * 0.018 + Math.abs(fyTotal) * Math.abs(speed) * 0.012 + Math.abs(slipFront) * 1800 + Math.abs(slipRear) * 1800;
  const cornerEnergy = (id: WheelId): number => {
    const front = id === "fl" || id === "fr";
    const left = id === "fl" || id === "rl";
    const latBias = left ? 1 + clamp(ay / 18, -0.25, 0.25) : 1 - clamp(ay / 18, -0.25, 0.25);
    const longBias = front ? 1 + clamp(-ax / 22, -0.2, 0.2) : 1 + clamp(ax / 22, -0.2, 0.2);
    return slipEnergy * latBias * longBias * (front ? 0.52 : 0.48);
  };
  next.tires = stepTireSet(
    next.tires,
    {
      fl: { slipEnergyJ: cornerEnergy("fl"), speedMs: speed },
      fr: { slipEnergyJ: cornerEnergy("fr"), speedMs: speed },
      rl: { slipEnergyJ: cornerEnergy("rl"), speedMs: speed },
      rr: { slipEnergyJ: cornerEnergy("rr"), speedMs: speed },
    },
    { ambientTempC: env.ambientTempC, waterDepthMm, dtS },
  );

  resolveBarrier(next, track, params);
  updateRpm(next, params, throttleCmd);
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

export function getVehicleReadout(state: VehicleState, params: VehicleParams = VEHICLE_PARAMS): VehicleReadout {
  const speedMs = Math.hypot(state.uMs, state.vMs);
  const fuelCapKg = params.fuelCapacityL * 0.745;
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
    massKg: state.massKg,
    fuelKg: state.fuelKg,
    fuelL: state.fuelL,
    fuelPct: fuelCapKg > 0 ? clamp((state.fuelKg / fuelCapKg) * 100, 0, 100) : 0,
    virtualEnergyPct: state.virtualEnergyPct,
    ersSocPct: state.ersSoc01 * 100,
    ersMode: state.ersMode,
    limp: state.limp,
    tires: cloneTireSet(state.tires),
    compound: state.compound,
    downforceN: state.lastDownforceN,
    absActive: state.absActive,
    tcActive: state.tcActive,
    stabilityActive: state.stabilityActive,
  };
}

function speedNowPreview(state: VehicleState): number {
  return Math.hypot(state.uMs, state.vMs);
}

export function interpolateVehicle(prev: VehicleState, curr: VehicleState, alpha: number): VehicleState {
  let dHeading = curr.headingRad - prev.headingRad;
  while (dHeading > Math.PI) dHeading -= Math.PI * 2;
  while (dHeading < -Math.PI) dHeading += Math.PI * 2;
  const tires = cloneTireSet(curr.tires);
  for (const id of ["fl", "fr", "rl", "rr"] as const) {
    tires[id] = {
      ...curr.tires[id],
      tempC: prev.tires[id].tempC + (curr.tires[id].tempC - prev.tires[id].tempC) * alpha,
      wearPct: prev.tires[id].wearPct + (curr.tires[id].wearPct - prev.tires[id].wearPct) * alpha,
      gripMul: prev.tires[id].gripMul + (curr.tires[id].gripMul - prev.tires[id].gripMul) * alpha,
    };
  }
  return {
    ...curr,
    tires,
    xM: prev.xM + (curr.xM - prev.xM) * alpha,
    yM: prev.yM + (curr.yM - prev.yM) * alpha,
    headingRad: wrapAngle(prev.headingRad + dHeading * alpha),
    uMs: prev.uMs + (curr.uMs - prev.uMs) * alpha,
    vMs: prev.vMs + (curr.vMs - prev.vMs) * alpha,
    yawRateRadS: prev.yawRateRadS + (curr.yawRateRadS - prev.yawRateRadS) * alpha,
    steerRad: prev.steerRad + (curr.steerRad - prev.steerRad) * alpha,
    rpm: prev.rpm + (curr.rpm - prev.rpm) * alpha,
    wheelOmegaRadS: prev.wheelOmegaRadS + (curr.wheelOmegaRadS - prev.wheelOmegaRadS) * alpha,
    fuelKg: prev.fuelKg + (curr.fuelKg - prev.fuelKg) * alpha,
    fuelL: prev.fuelL + (curr.fuelL - prev.fuelL) * alpha,
    massKg: prev.massKg + (curr.massKg - prev.massKg) * alpha,
    ersSoc01: prev.ersSoc01 + (curr.ersSoc01 - prev.ersSoc01) * alpha,
  };
}

export function setVehicleErsMode(state: VehicleState, mode: ErsMode, hybridEnabled: boolean): VehicleState {
  return { ...cloneVehicle(state), ersMode: hybridEnabled ? mode : "off" };
}

export { fuelKgFromLitres };
