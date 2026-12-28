import {
  STANDARD_GRAVITY_M_S2,
  clamp,
  msToKmh,
  radSToRpm,
  signNonZero,
  wrapAngle,
} from "../core/units";
import type { DriveInput } from "../input/types";
import { querySurface3, queryTrack, surfaceGrip } from "../track/query";
import { surfaceProperties, wetSurfaceAdjust } from "../track/surface";
import { applyLoadTransfer } from "./loads";
import type { TrackLayout } from "../track/types";
import { aeroForces, availableGripN } from "./aero";
import {
  applyAbs,
  applyBrakingAssist,
  applyStabilitySteer,
  applySteeringAssist,
  applyTractionControl,
  clampAssistConfig,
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
import {
  applyRevLimiter,
  autoSelectGear,
  ratioForGear,
  requestManualShift,
  revMatchRpm,
  stepGearbox,
} from "./gearbox";

import { VEHICLE_PARAMS, energySpecFromParams, type VehicleParams } from "./params";
import {
  integrateQuat,
  pitchFromQuat,
  quatFromYaw,
  quatInverseRotate,
  quatNormalize,
  quatRotate,
  rollFromQuat,
  slerpQuat,
  yawFromQuat,
  type Quat,
  type Vec3,
} from "./quat";
import { sampleRealRoad, type RealRoadState } from "./realroad";
import {
  averageTireGrip,
  cloneTireSet,
  compoundRollingMul,
  compoundWetSurfaceGripMul,
  createTireSet,
  DEFAULT_TIRE_PRESSURE_KPA,
  tirePressureGripMul,
  stepTireSet,
  type TireCompound,
  type WheelId,
} from "./tires";
import type { VehicleReadout, VehicleState, WheelCornerId, WheelRuntimeState } from "./types";

export interface VehicleInitOptions {
  compound?: TireCompound;
  ersMode?: ErsMode;
  waterDepthMm?: number;
  pose?: { xM: number; yM: number; headingRad: number };
}

export interface SimContext {
  env?: EnvironmentState;
  realroad?: RealRoadState;
  assists?: Partial<AssistConfig>;
  pitLimiterActive?: boolean;
  pitSpeedLimitMs?: number;
  holdOnGrid?: boolean;
  targetHeadingRad?: number;
  cornerSpeedMs?: number;
  handlingForgiveness01?: number;
  steerAssist01?: number;
  brakeAssist01?: number;
}

const DEFAULT_ENV = createEnvironmentState({ weather: "clear", timeOfDayH: 13, timeScale: 0 });
const WHEEL_IDS: WheelCornerId[] = ["fl", "fr", "rl", "rr"];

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

function emptyWheel(compressionM = 0.02, loadN = 0): WheelRuntimeState {
  return {
    compressionM,
    compressionVelMs: 0,
    omegaRadS: 0,
    steerRad: 0,
    loadN,
    slipRatio: 0,
    slipAngleRad: 0,
    surface: "asphalt",
  };
}

function wheelOffsets(params: VehicleParams): Record<WheelCornerId, Vec3> {
  const hw = params.halfWidthM * 0.82;
  return {
    fl: { x: params.frontAxleM, y: 0, z: hw },
    fr: { x: params.frontAxleM, y: 0, z: -hw },
    rl: { x: -params.rearAxleM, y: 0, z: hw },
    rr: { x: -params.rearAxleM, y: 0, z: -hw },
  };
}

function quatOf(state: VehicleState): Quat {
  return { x: state.qx, y: state.qy, z: state.qz, w: state.qw };
}

function writeQuat(state: VehicleState, q: Quat): void {
  state.qx = q.x;
  state.qy = q.y;
  state.qz = q.z;
  state.qw = q.w;
}

function cloneWheels(wheels: VehicleState["wheels"]): VehicleState["wheels"] {
  return {
    fl: { ...wheels.fl },
    fr: { ...wheels.fr },
    rl: { ...wheels.rl },
    rr: { ...wheels.rr },
  };
}

export function createVehicleState(
  track: TrackLayout,
  params: VehicleParams = VEHICLE_PARAMS,
  options: VehicleInitOptions = {},
): VehicleState {
  const gear = 1;
  const wheelOmega = params.idleRpm / radSToRpm(1) / (params.gearRatios[0] * params.finalDrive);
  const compound = options.compound ?? "slick";
  const energy = createEnergyState(energySpecFromParams(params), options.ersMode ?? "balanced");
  const tires = createTireSet(compound, options.waterDepthMm ?? 0);
  const dryMassKg = chassisDryMassKg(params);
  const pose = options.pose ?? {
    xM: track.startPose.position.x,
    yM: track.startPose.position.y,
    headingRad: track.startPose.headingRad,
  };
  const q = quatFromYaw(pose.headingRad);
  const ground = queryTrack(track, { x: pose.xM, y: pose.yM });
  const liveMassKg = liveVehicleMassKg(dryMassKg, energy.fuelKg);
  const staticSagM = (liveMassKg * STANDARD_GRAVITY_M_S2) / (4 * Math.max(1, params.springRateNpm));
  const zM = ground.elevationM + params.rideHeightM + params.wheelRadiusM - staticSagM;
  const cornerLoadN = (liveMassKg * STANDARD_GRAVITY_M_S2) / 4;
  const restWheel = emptyWheel(staticSagM, cornerLoadN);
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
    zM,
    qx: q.x,
    qy: q.y,
    qz: q.z,
    qw: q.w,
    vxMs: 0,
    vyMs: 0,
    vzMs: 0,
    rollRateRadS: 0,
    pitchRateRadS: 0,
    heaveMs: 0,
    surgeMs: 0,
    swayMs: 0,
    wheels: { fl: { ...restWheel }, fr: { ...restWheel }, rl: { ...restWheel }, rr: { ...restWheel } },
    brakeTempC: 80,
    shiftTimerS: 0,
    drsActive: false,
  };
}

function engineTorque(rpm: number, params: VehicleParams): number {
  const x = clamp((rpm - params.idleRpm) / (params.redlineRpm - params.idleRpm), 0, 1);
  const curve = 0.55 + 0.45 * Math.sin(Math.PI * clamp(x * 0.92 + 0.08, 0, 1));
  return params.peakEngineTorqueNm * curve;
}

function cloneVehicle(state: VehicleState): VehicleState {
  return {
    ...state,
    tires: cloneTireSet(state.tires),
    wheels: cloneWheels(state.wheels),
  };
}

function drivenCorners(params: VehicleParams): WheelCornerId[] {
  if (params.drivetrain === "awd") return WHEEL_IDS;
  if (params.drivetrain === "fwd") return ["fl", "fr"];
  return ["rl", "rr"];
}

function pacejkaLite(slip: number, stiffness: number, peak: number): number {
  const x = slip * stiffness;
  return peak * Math.sin(1.35 * Math.atan(x / Math.max(1, peak)));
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
  if (Math.hypot(next.vxMs, next.vzMs) < 1e-5 && Math.hypot(next.uMs, next.vMs) > 1e-5) {
    const q0 = quatOf(next);
    const world = quatRotate(q0, { x: next.uMs, y: 0, z: -next.vMs });
    next.vxMs = world.x;
    next.vyMs = world.y;
    next.vzMs = world.z;
  }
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

  const query = queryTrack(track, { x: next.xM, y: next.yM });
  const forgiveness = context.handlingForgiveness01 ?? 0;
  if (assists.steeringAssist) {
    steerCmd = applySteeringAssist(
      steerCmd,
      next.headingRad,
      context.targetHeadingRad ?? query.headingRad,
      true,
      context.steerAssist01 ?? 0.25,
    );
  }
  const brakeAssist = applyBrakingAssist(
    brake,
    throttleCmd,
    Math.hypot(next.uMs, next.vMs),
    context.cornerSpeedMs ?? 80,
    assists.brakingAssist,
    context.brakeAssist01 ?? 0.3,
  );
  brake = brakeAssist.brake;
  throttleCmd = brakeAssist.throttle;

  const stabilityGain = assists.esp ? Math.max(assists.stability01, 0.2) : assists.stability01;
  const stability = applyStabilitySteer(steerCmd, next.yawRateRadS, Math.hypot(next.uMs, next.vMs), stabilityGain);
  steerCmd = stability.steer;
  next.stabilityActive = stability.active;

  const steerTarget = steerCmd * params.maxSteerRad;
  const maxDelta = params.steerRateRadS * dtS;
  next.steerRad += clamp(steerTarget - next.steerRad, -maxDelta, maxDelta);

  next.surface = query.surface === "barrier" ? "grass" : query.surface;
  const road = context.realroad ? sampleRealRoad(context.realroad, query.s) : null;
  const waterDepthMm = road?.waterDepthMm ?? env.waterHintMm;
  const realroadGrip = road?.gripMul ?? 1;
  const tireGrip = averageTireGrip(next.tires);
  const spec = energySpecFromParams(params);
  const dryMassKg = chassisDryMassKg(params);
  const energyBefore = energyFromVehicle(next, params);

  const gearSpec = {
    gearRatios: params.gearRatios,
    reverseRatio: params.reverseRatio,
    shiftDelayS: params.shiftDelayS,
    idleRpm: params.idleRpm,
    redlineRpm: params.redlineRpm,
    shiftUpRpm: params.shiftUpRpm,
    shiftDownRpm: params.shiftDownRpm,
  };
  let requested = next.gear;
  if (assists.gearbox === "auto") {
    requested = autoSelectGear(next.gear, next.rpm, next.uMs, throttleCmd, brake, gearSpec);
  } else if (input.shiftUp || input.shiftDown) {
    requested = requestManualShift(next.gear, params.gearRatios.length, Boolean(input.shiftUp), Boolean(input.shiftDown));
  }
  const gb = stepGearbox(
    { gear: next.gear, pendingGear: requested, shiftTimerS: next.shiftTimerS, clutch01: 1, limiterActive: false },
    requested,
    assists.gearbox,
    next.rpm,
    gearSpec,
    dtS,
  );
  if (requested !== next.gear && assists.gearbox === "manual") {
    next.rpm = revMatchRpm(next.wheelOmegaRadS, requested, gearSpec, params.finalDrive);
  }
  next.gear = requested;
  next.shiftTimerS = gb.shiftTimerS;

  const ratio = ratioForGear(next.gear, gearSpec) * params.finalDrive;
  const wheelRpm = radSToRpm(Math.abs(next.uMs) / Math.max(0.15, params.wheelRadiusM));
  const gearedRpm = Math.abs(ratio) > 1e-4 ? wheelRpm * Math.abs(ratio) : params.idleRpm + throttleCmd * 2800;
  const clutch = next.gear === 0 ? 1 : clamp(1 - Math.abs(next.uMs) / params.clutchSpeedMs, 0, 1);
  const blended = gearedRpm * (1 - clutch) + Math.max(gearedRpm, params.idleRpm + throttleCmd * 2800) * clutch;
  next.rpm = clamp(Math.max(params.idleRpm, blended), params.idleRpm, params.redlineRpm + 200);
  const limited = applyRevLimiter(throttleCmd, next.rpm, params.redlineRpm);
  throttleCmd = limited.throttle;

  const torque = engineTorque(next.rpm, params);
  const energy = stepEnergy(energyBefore, spec, {
    throttle: throttleCmd,
    brake,
    rpm: next.rpm,
    engineTorqueNm: torque,
    speedMs: Math.hypot(next.uMs, next.vMs),
    massKg: next.massKg,
    dtS,
  });
  applyEnergy(next, energy, dryMassKg);

  const speedNow = Math.hypot(next.vxMs, next.vzMs);
  next.drsActive = Boolean(params.drsEnabled && input.drs && speedNow > 28 && brake < 0.1);
  const aero = aeroForces(
    speedNow,
    next.drsActive
      ? { ...params, dragCdA: params.dragCdA * 0.72, downforceClA: params.downforceClA * 0.78 }
      : params,
  );
  const g = STANDARD_GRAVITY_M_S2;
  const mass = next.massKg;
  const q = quatOf(next);
  const offsets = wheelOffsets(params);
  const driven = drivenCorners(params);

  let force: Vec3 = { x: 0, y: -mass * g, z: 0 };
  let torqueBody: Vec3 = { x: 0, y: 0, z: 0 };

  for (const id of WHEEL_IDS) {
    const local = offsets[id];
    const worldOff = quatRotate(q, local);
    const wx = next.xM + worldOff.x;
    const wy = next.yM - worldOff.z;
    const surface = querySurface3(track, wx, wy);
    const staticSagM = (mass * g) / (4 * Math.max(1, params.springRateNpm));
    const ride = params.rideHeightM + params.wheelRadiusM;
    const compression = clamp(ride - (next.zM + worldOff.y - surface.heightM), 0, params.suspensionTravelM + staticSagM);
    const prev = next.wheels[id].compressionM;
    const vel = (compression - prev) / Math.max(dtS, 1e-4);
    const props = wetSurfaceAdjust(
      surfaceProperties(surface.surface === "barrier" ? "grass" : surface.surface),
      waterDepthMm,
      compoundWetSurfaceGripMul(next.compound, waterDepthMm),
    );
    const damper = (vel > 0 ? params.damperBumpNsM : params.damperReboundNsM) * props.damperScale;
    const springOnly = compression * params.springRateNpm;
    const damperForce = clamp(vel * damper, -springOnly * 0.85, mass * g * 0.9);
    let spring = springOnly + damperForce;
    if (compression >= params.suspensionTravelM - 1e-4) {
      spring += (compression - params.suspensionTravelM + 0.004) * params.springRateNpm * 6;
    }
    spring = Math.max(0, spring);
    const onSurface = next.zM - surface.heightM < params.wheelRadiusM + params.rideHeightM + params.suspensionTravelM + 0.12;
    next.wheels[id].compressionM = Math.min(params.suspensionTravelM, Math.max(compression, onSurface ? 0.004 : 0));
    next.wheels[id].compressionVelMs = vel;
    next.wheels[id].surface = surface.surface;
    next.wheels[id].loadN = spring;
    const n = surface.normal;
    force.x += n.x * spring;
    force.y += n.y * spring;
    force.z += n.z * spring;
  }

  const arbF = (next.wheels.fl.compressionM - next.wheels.fr.compressionM) * params.arbFrontNpm;
  const arbR = (next.wheels.rl.compressionM - next.wheels.rr.compressionM) * params.arbRearNpm;
  next.wheels.fl.loadN = Math.max(0, next.wheels.fl.loadN + arbF);
  next.wheels.fr.loadN = Math.max(0, next.wheels.fr.loadN - arbF);
  next.wheels.rl.loadN = Math.max(0, next.wheels.rl.loadN + arbR);
  next.wheels.rr.loadN = Math.max(0, next.wheels.rr.loadN - arbR);

  const transferred = applyLoadTransfer(
    {
      fl: next.wheels.fl.loadN,
      fr: next.wheels.fr.loadN,
      rl: next.wheels.rl.loadN,
      rr: next.wheels.rr.loadN,
    },
    {
      massKg: mass,
      cgHeightM: params.cgHeightM,
      wheelbaseM: params.wheelbaseM,
      trackWidthM: params.halfWidthM * 1.64,
      axMs2: clamp(next.lastAxMs2, -14, 12),
      ayMs2: clamp(next.yawRateRadS * next.uMs, -18, 18),
      downforceFrontN: aero.downforceFrontN,
      downforceRearN: aero.downforceRearN,
    },
  );
  next.wheels.fl.loadN = transferred.fl;
  next.wheels.fr.loadN = transferred.fr;
  next.wheels.rl.loadN = transferred.rl;
  next.wheels.rr.loadN = transferred.rr;
  force.y -= aero.downforceN;

  const pressureMul = tirePressureGripMul(params.tirePressureKpa ?? DEFAULT_TIRE_PRESSURE_KPA);
  const muBase = (params.tireGrip / 1.38) * tireGrip * realroadGrip * pressureMul * (1 + forgiveness * 0.25);
  const wet = clamp(waterDepthMm / 4.5, 0, 1);
  const hydro = wet > 0.55 && speedNow > 28 ? 1 - (wet - 0.55) * 0.7 : 1;

  const fade = clamp(1 - Math.max(0, next.brakeTempC - 650) / 700, 0.45, 1);
  next.brakeTempC += (brake * speedNow * 18 - (next.brakeTempC - env.ambientTempC) * 0.35) * dtS;
  next.brakeTempC = clamp(next.brakeTempC, env.ambientTempC, 980);

  const gripBudgetN = availableGripN(mass * g + aero.downforceN, surfaceGrip(next.surface) * muBase);
  const abs = applyAbs(brake, params.brakeForceN * fade, gripBudgetN, assists.abs);
  brake = abs.brake;
  next.absActive = abs.active;

  let throttle = throttleCmd * next.icePowerScale;
  const driveForceTotal =
    next.gear === 0
      ? 0
      : throttle * ((torque * ratio * params.drivetrainEfficiency * gb.clutch01) / params.wheelRadiusM);
  const ersForce = next.ersDeployW / Math.max(4, Math.abs(next.uMs) || 4);
  const tc = applyTractionControl(throttle, driveForceTotal + ersForce, gripBudgetN * 0.55, assists.tc);
  throttle = tc.throttle * next.icePowerScale;
  next.tcActive = tc.active;
  const iceForce =
    next.gear === 0
      ? 0
      : throttle * ((torque * ratio * params.drivetrainEfficiency * gb.clutch01) / params.wheelRadiusM);
  const driveForce = iceForce + (params.hybridSystem === "lmh-awd" ? 0 : ersForce);

  const bodyVel = quatInverseRotate(q, { x: next.vxMs, y: next.vyMs, z: next.vzMs });
  next.surgeMs = bodyVel.x;
  next.heaveMs = bodyVel.y;
  next.swayMs = bodyVel.z;
  next.uMs = bodyVel.x;
  next.vMs = -bodyVel.z;

  let fxSum = 0;
  let fySum = 0;
  for (const id of WHEEL_IDS) {
    const front = id === "fl" || id === "fr";
    const steer = front ? next.steerRad : 0;
    next.wheels[id].steerRad = steer;
    const load = next.wheels[id].loadN;
    const props = wetSurfaceAdjust(
      surfaceProperties(next.wheels[id].surface),
      waterDepthMm,
      compoundWetSurfaceGripMul(next.compound, waterDepthMm),
    );
    const mu = props.grip * (params.tireGrip / 1.38) * tireGrip * realroadGrip * pressureMul * hydro * (1 + forgiveness * 0.25) * (0.9 + 0.1 * Math.min(1, load / (mass * g * 0.28)));
    const peak = mu * Math.max(80, load);
    const vx = bodyVel.x - next.yawRateRadS * offsets[id].z;
    const vz = bodyVel.z + next.yawRateRadS * offsets[id].x;
    const long = vx * Math.cos(steer) + vz * Math.sin(steer);
    const lat = -vx * Math.sin(steer) + vz * Math.cos(steer);
    const omega = next.wheels[id].omegaRadS;
    const slipRatio = (omega * params.wheelRadiusM - long) / Math.max(2.2, Math.abs(long));
    const slipAngle = Math.atan2(lat, Math.max(2.2, Math.abs(long)));
    next.wheels[id].slipRatio = slipRatio;
    next.wheels[id].slipAngleRad = slipAngle;
    const slipScale = props.slipStiffnessScale;
    const latStiff = (front ? params.corneringStiffnessFront : params.corneringStiffnessRear) / 7000;
    let fx = pacejkaLite(slipRatio, 11 * slipScale, peak);
    let fy = -pacejkaLite(slipAngle, latStiff * slipScale, peak);
    let driveShare = driven.includes(id) ? driveForce / driven.length : 0;
    if (params.hybridSystem === "lmh-awd" && (id === "fl" || id === "fr")) driveShare += ersForce / 2;
    fx += driveShare;
    const bias = front ? params.brakeBiasFront01 : 1 - params.brakeBiasFront01;
    const brakeShare = (brake * params.brakeForceN * fade * bias) / 2 + (input.handbrake && !front ? params.handbrakeForceN / 2 : 0);
    fx -= signNonZero(long || 1) * brakeShare;
    const combined = Math.hypot(fx, fy);
    if (combined > peak && combined > 1e-6) {
      const scale = peak / combined;
      fx *= scale;
      fy *= scale;
    }
    const fxBody = fx * Math.cos(steer) - fy * Math.sin(steer);
    const fyBody = fx * Math.sin(steer) + fy * Math.cos(steer);
    fxSum += fxBody;
    fySum += fyBody;
    const worldF = quatRotate(q, { x: fxBody, y: 0, z: fyBody });
    force.x += worldF.x;
    force.y += worldF.y;
    force.z += worldF.z;
    torqueBody.y += offsets[id].x * fyBody - offsets[id].z * fxBody;
    torqueBody.x += offsets[id].z * (next.wheels[id].loadN - mass * g * 0.25) * 0.045;
    torqueBody.z += -offsets[id].x * (next.wheels[id].loadN - mass * g * 0.25) * 0.045;
    torqueBody.x -= next.rollRateRadS * params.damperBumpNsM * 0.018;
    torqueBody.z -= next.pitchRateRadS * params.damperBumpNsM * 0.02;
    const driveOmega = long / Math.max(0.15, params.wheelRadiusM);
    next.wheels[id].omegaRadS += ((driveOmega - omega) * 18 + (fx * params.wheelRadiusM) / 1.4) * dtS;
  }

  const drag = aero.dragN;
  const speedHoriz = Math.hypot(next.vxMs, next.vzMs);
  if (speedHoriz > 0.05) {
    force.x -= (next.vxMs / speedHoriz) * drag;
    force.z -= (next.vzMs / speedHoriz) * drag;
  }
  const surfaceRoll =
    (surfaceProperties(next.wheels.fl.surface).rollingResistance +
      surfaceProperties(next.wheels.fr.surface).rollingResistance +
      surfaceProperties(next.wheels.rl.surface).rollingResistance +
      surfaceProperties(next.wheels.rr.surface).rollingResistance) *
    0.25;
  const wetRoll = clamp(waterDepthMm / 4.2, 0, 1) * 0.012;
  const rolling =
    (params.rollingResistance * 0.45 + surfaceRoll + wetRoll) *
    compoundRollingMul(next.compound, waterDepthMm) *
    (mass * g + aero.downforceN);
  if (speedHoriz > 0.15) {
    force.x -= (next.vxMs / speedHoriz) * rolling;
    force.z -= (next.vzMs / speedHoriz) * rolling;
  }

  next.vxMs += (force.x / mass) * dtS;
  next.vyMs += (force.y / mass) * dtS;
  next.vzMs += (force.z / mass) * dtS;

  next.rollRateRadS += (torqueBody.x / Math.max(40, params.inertiaRollKgM2)) * dtS;
  next.yawRateRadS += (torqueBody.y / Math.max(40, params.yawInertiaKgM2)) * dtS;
  next.pitchRateRadS += (torqueBody.z / Math.max(40, params.inertiaPitchKgM2)) * dtS;
  next.rollRateRadS *= 0.94;
  next.pitchRateRadS *= 0.94;
  next.yawRateRadS *= 0.998;
  if (Math.abs(next.steerRad) > 0.02 && Math.abs(next.uMs) > 3) {
    const bicycleYaw = (next.uMs / Math.max(1.2, params.wheelbaseM)) * Math.tan(next.steerRad);
    next.yawRateRadS += (bicycleYaw - next.yawRateRadS) * 0.11;
  }
  if (params.drivetrain === "fwd" && throttleCmd > 0.2) {
    next.yawRateRadS += next.steerRad * throttleCmd * 0.22;
  }
  next.rollRateRadS = clamp(next.rollRateRadS, -2.8, 2.8);
  next.pitchRateRadS = clamp(next.pitchRateRadS, -2.8, 2.8);
  next.yawRateRadS = clamp(next.yawRateRadS, -4.2, 4.2);

  const pitchLimit = params.suspensionTravelM > 0.12 ? 0.24 : 0.18;
  const rollLimit = params.suspensionTravelM > 0.12 ? 0.22 : 0.16;
  let qNext = integrateQuat(q, { x: next.rollRateRadS, y: next.yawRateRadS, z: next.pitchRateRadS }, dtS);
  if (Math.abs(pitchFromQuat(qNext)) > pitchLimit || Math.abs(rollFromQuat(qNext)) > rollLimit) {
    qNext = integrateQuat(q, { x: 0, y: next.yawRateRadS, z: 0 }, dtS);
    next.pitchRateRadS *= 0.4;
    next.rollRateRadS *= 0.4;
  }
  writeQuat(next, quatNormalize(qNext));

  next.xM += next.vxMs * dtS;
  next.zM += next.vyMs * dtS;
  next.yM += -next.vzMs * dtS;
  next.headingRad = wrapAngle(yawFromQuat(qNext));
  next.timeS += dtS;

  const after = queryTrack(track, { x: next.xM, y: next.yM });
  const minZ = after.elevationM + params.wheelRadiusM * 0.35;
  if (next.zM < minZ) {
    next.zM = minZ;
    if (next.vyMs < 0) next.vyMs *= -0.12;
  }
  const staticSagM = (next.massKg * g) / (4 * Math.max(1, params.springRateNpm));
  const restZ = after.elevationM + params.rideHeightM + params.wheelRadiusM - staticSagM;
  next.zM += (restZ - next.zM) * clamp(6 * dtS, 0, 0.18);
  next.zM = clamp(
    next.zM,
    after.elevationM + params.wheelRadiusM * 0.42,
    restZ + params.suspensionTravelM + 0.08,
  );
  if (next.vyMs > 4.2) next.vyMs = 4.2;
  if (next.vyMs < -5.5) next.vyMs = -5.5;
  if (![next.xM, next.yM, next.zM, next.vxMs, next.vyMs, next.vzMs, next.yawRateRadS].every(Number.isFinite)) {
    next.vxMs = 0;
    next.vyMs = 0;
    next.vzMs = 0;
    next.yawRateRadS = 0;
    next.rollRateRadS = 0;
    next.pitchRateRadS = 0;
    next.zM = restZ;
  }

  const bodyAfter = quatInverseRotate(qNext, { x: next.vxMs, y: next.vyMs, z: next.vzMs });
  next.uMs = bodyAfter.x;
  next.vMs = -bodyAfter.z;
  next.surgeMs = bodyAfter.x;
  next.heaveMs = bodyAfter.y;
  next.swayMs = -bodyAfter.z;
  next.wheelOmegaRadS = (next.wheels.rl.omegaRadS + next.wheels.rr.omegaRadS) * 0.5;
  next.lastAxMs2 = (bodyAfter.x - bodyVel.x) / Math.max(dtS, 1e-4);
  next.lastAyMs2 = (bodyAfter.z - bodyVel.z) / Math.max(dtS, 1e-4);
  next.lastDownforceN = aero.downforceN;
  next.lastDragN = aero.dragN;
  next.lastGripN = gripBudgetN;

  if (Math.abs(next.uMs) < 0.12 && throttleCmd < 0.02 && brake > 0.1) {
    next.uMs = 0;
    next.vxMs *= 0.2;
    next.vzMs *= 0.2;
    next.vMs *= 0.4;
    next.yawRateRadS *= 0.4;
  }

  const slipEnergy =
    Math.abs(fxSum) * Math.abs(next.uMs) * 0.018 +
    Math.abs(fySum) * speedNow * 0.012 +
    Math.abs(next.wheels.fl.slipAngleRad) * 1800 +
    Math.abs(next.wheels.rl.slipAngleRad) * 1800;
  const cornerEnergy = (id: WheelId): number => slipEnergy * (id === "fl" || id === "fr" ? 0.52 : 0.48);
  next.tires = stepTireSet(
    next.tires,
    {
      fl: { slipEnergyJ: cornerEnergy("fl"), speedMs: speedNow },
      fr: { slipEnergyJ: cornerEnergy("fr"), speedMs: speedNow },
      rl: { slipEnergyJ: cornerEnergy("rl"), speedMs: speedNow },
      rr: { slipEnergyJ: cornerEnergy("rr"), speedMs: speedNow },
    },
    { ambientTempC: env.ambientTempC, waterDepthMm, dtS },
  );

  resolveBarrier(next, track, params);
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

  const vn = state.vxMs * q.normal.x * sign + -state.vzMs * q.normal.y * sign;
  if (vn > 0) {
    state.vxMs -= 1.35 * vn * q.normal.x * sign;
    state.vzMs -= 1.35 * vn * -q.normal.y * sign;
  }
  state.vxMs *= 0.72;
  state.vzMs *= 0.72;
  const body = quatInverseRotate(quatOf(state), { x: state.vxMs, y: state.vyMs, z: state.vzMs });
  state.uMs = body.x;
  state.vMs = -body.z;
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
  const q = slerpQuat(
    { x: prev.qx, y: prev.qy, z: prev.qz, w: prev.qw },
    { x: curr.qx, y: curr.qy, z: curr.qz, w: curr.qw },
    alpha,
  );
  return {
    ...curr,
    tires,
    wheels: cloneWheels(curr.wheels),
    xM: prev.xM + (curr.xM - prev.xM) * alpha,
    yM: prev.yM + (curr.yM - prev.yM) * alpha,
    zM: prev.zM + (curr.zM - prev.zM) * alpha,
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
    qx: q.x,
    qy: q.y,
    qz: q.z,
    qw: q.w,
    vxMs: prev.vxMs + (curr.vxMs - prev.vxMs) * alpha,
    vyMs: prev.vyMs + (curr.vyMs - prev.vyMs) * alpha,
    vzMs: prev.vzMs + (curr.vzMs - prev.vzMs) * alpha,
  };
}

export function setVehicleErsMode(state: VehicleState, mode: ErsMode, hybridEnabled: boolean): VehicleState {
  return { ...cloneVehicle(state), ersMode: hybridEnabled ? mode : "off" };
}

export { fuelKgFromLitres };
