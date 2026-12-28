/**
 * Natural chase-camera stepper. Pure SI math, no Three.js.
 * Position and look-ahead are critically damped. FOV widens with speed.
 * The solved camera is clamped above the terrain/road sample under its footprint.
 */

import { clamp, wrapAngle } from "../core/units";

export const CHASE_CLEARANCE_M = 1.25;
export const CHASE_FOV_BASE_DEG = 56;
export const CHASE_FOV_SPEED_DEG = 16;
export const CHASE_FOV_REF_MS = 55;
/** Camera integration is capped so a hitch cannot throw the spring. Estimated. */
export const CHASE_MAX_DT_S = 0.05;

export interface ChaseCameraState {
  ready: boolean;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  lx: number;
  ly: number;
  lz: number;
  lvx: number;
  lvy: number;
  lvz: number;
  heading: number;
  headingVel: number;
  lateralM: number;
  lateralVel: number;
  rollRad: number;
  rollVel: number;
}

export interface ChaseCameraInput {
  xM: number;
  yM: number;
  elevationM: number;
  headingRad: number;
  speedMs: number;
  yawRateRadS: number;
  lateralMs: number;
  /** Rise/run along the centreline. Positive is climbing. */
  grade: number;
  bankSlope: number;
  dtS: number;
  /** Terrain or road height under a track-plane point, metres. */
  groundHeightM: (xM: number, yM: number) => number;
}

export interface ChaseCameraPose {
  positionX: number;
  positionY: number;
  positionZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  upX: number;
  upY: number;
  upZ: number;
  fovDeg: number;
  clearanceM: number;
}

export function createChaseCameraState(): ChaseCameraState {
  return {
    ready: false,
    px: 0,
    py: 0,
    pz: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    lx: 0,
    ly: 0,
    lz: 0,
    lvx: 0,
    lvy: 0,
    lvz: 0,
    heading: 0,
    headingVel: 0,
    lateralM: 0,
    lateralVel: 0,
    rollRad: 0,
    rollVel: 0,
  };
}

export function chaseFovDeg(speedMs: number): number {
  const speed = Number.isFinite(speedMs) ? Math.max(0, speedMs) : 0;
  const t = clamp(speed / CHASE_FOV_REF_MS, 0, 1);
  return CHASE_FOV_BASE_DEG + CHASE_FOV_SPEED_DEG * t;
}

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  omega: number,
  dtS: number,
): { value: number; velocity: number } {
  let v = value;
  let vel = velocity;
  let left = dtS;
  const step = 1 / 120;
  while (left > 1e-8) {
    const h = Math.min(step, left);
    const accel = omega * omega * (target - v) - 2 * omega * vel;
    vel += accel * h;
    v += vel * h;
    left -= h;
  }
  return { value: v, velocity: vel };
}

function stepAngle(
  value: number,
  velocity: number,
  target: number,
  omega: number,
  dtS: number,
): { value: number; velocity: number } {
  const delta = wrapAngle(target - value);
  const stepped = stepSpring(value, velocity, value + delta, omega, dtS);
  return { value: wrapAngle(stepped.value), velocity: stepped.velocity };
}

function worldForward(headingRad: number): { x: number; z: number } {
  return { x: Math.cos(headingRad), z: -Math.sin(headingRad) };
}

/** Left of the car in world XZ. Physics +v is left. */
function worldLeft(headingRad: number): { x: number; z: number } {
  const forward = worldForward(headingRad);
  return { x: forward.z, z: -forward.x };
}

function desiredPose(input: ChaseCameraInput, heading: number, lateralM: number): {
  px: number;
  py: number;
  pz: number;
  lx: number;
  ly: number;
  lz: number;
} {
  const speed = Math.max(0, input.speedMs);
  const followM = 7.4 + clamp(speed / 50, 0, 1) * 1.8;
  const heightM = 3.05 + clamp(speed / 60, 0, 1) * 0.45 + input.grade * 2.2;
  const lookAheadM = 8 + clamp(speed / 40, 0, 1) * 12;
  const forward = worldForward(heading);
  const left = worldLeft(heading);
  const carX = input.xM;
  const carZ = -input.yM;
  const carY = input.elevationM;
  return {
    px: carX - forward.x * followM + left.x * lateralM,
    py: carY + heightM,
    pz: carZ - forward.z * followM + left.z * lateralM,
    lx: carX + forward.x * lookAheadM,
    ly: carY + 0.9 + input.grade * lookAheadM * 0.45,
    lz: carZ + forward.z * lookAheadM,
  };
}

function clampAboveGround(
  px: number,
  py: number,
  pz: number,
  groundHeightM: (xM: number, yM: number) => number,
): { py: number; clearanceM: number } {
  const ground = groundHeightM(px, -pz);
  const floor = (Number.isFinite(ground) ? ground : -1e6) + CHASE_CLEARANCE_M;
  const y = py < floor ? floor : py;
  return { py: y, clearanceM: y - (Number.isFinite(ground) ? ground : y) };
}

export function stepChaseCamera(
  state: ChaseCameraState,
  input: ChaseCameraInput,
): { state: ChaseCameraState; pose: ChaseCameraPose } {
  const dt = Number.isFinite(input.dtS) ? clamp(input.dtS, 0, CHASE_MAX_DT_S) : 0;
  const lateralTarget = clamp(-input.yawRateRadS * 0.55 - input.lateralMs * 0.04, -2.4, 2.4);
  const rollTarget = clamp(Math.atan(input.bankSlope) * 0.22, -0.22, 0.22);

  let next = { ...state };
  if (!state.ready || dt <= 0) {
    next.heading = input.headingRad;
    next.headingVel = 0;
    next.lateralM = lateralTarget;
    next.lateralVel = 0;
    next.rollRad = rollTarget;
    next.rollVel = 0;
    const desired = desiredPose(input, next.heading, next.lateralM);
    const clamped = clampAboveGround(desired.px, desired.py, desired.pz, input.groundHeightM);
    next.px = desired.px;
    next.py = clamped.py;
    next.pz = desired.pz;
    next.vx = 0;
    next.vy = 0;
    next.vz = 0;
    next.lx = desired.lx;
    next.ly = desired.ly;
    next.lz = desired.lz;
    next.lvx = 0;
    next.lvy = 0;
    next.lvz = 0;
    next.ready = true;
    return { state: next, pose: poseFrom(next, input) };
  }

  const heading = stepAngle(next.heading, next.headingVel, input.headingRad, 3.2, dt);
  next.heading = heading.value;
  next.headingVel = heading.velocity;
  const lateral = stepSpring(next.lateralM, next.lateralVel, lateralTarget, 4, dt);
  next.lateralM = lateral.value;
  next.lateralVel = lateral.velocity;
  const roll = stepSpring(next.rollRad, next.rollVel, rollTarget, 4, dt);
  next.rollRad = roll.value;
  next.rollVel = roll.velocity;

  const desired = desiredPose(input, next.heading, next.lateralM);
  const desiredGround = clampAboveGround(desired.px, desired.py, desired.pz, input.groundHeightM);
  const sx = stepSpring(next.px, next.vx, desired.px, 5.5, dt);
  const sy = stepSpring(next.py, next.vy, desiredGround.py, 5.5, dt);
  const sz = stepSpring(next.pz, next.vz, desired.pz, 5.5, dt);
  next.px = sx.value;
  next.vx = sx.velocity;
  next.py = sy.value;
  next.vy = sy.velocity;
  next.pz = sz.value;
  next.vz = sz.velocity;

  const lx = stepSpring(next.lx, next.lvx, desired.lx, 7, dt);
  const ly = stepSpring(next.ly, next.lvy, desired.ly, 7, dt);
  const lz = stepSpring(next.lz, next.lvz, desired.lz, 7, dt);
  next.lx = lx.value;
  next.lvx = lx.velocity;
  next.ly = ly.value;
  next.lvy = ly.velocity;
  next.lz = lz.value;
  next.lvz = lz.velocity;

  const clamped = clampAboveGround(next.px, next.py, next.pz, input.groundHeightM);
  if (clamped.py !== next.py) {
    next.py = clamped.py;
    next.vy = Math.max(0, next.vy);
  }
  return { state: next, pose: poseFrom(next, input) };
}

function poseFrom(state: ChaseCameraState, input: ChaseCameraInput): ChaseCameraPose {
  const forward = worldForward(state.heading);
  const right = { x: -forward.z, z: forward.x };
  const roll = state.rollRad;
  const upX = right.x * Math.sin(roll);
  const upY = Math.cos(roll);
  const upZ = right.z * Math.sin(roll);
  const ground = input.groundHeightM(state.px, -state.pz);
  const clearanceM = state.py - (Number.isFinite(ground) ? ground : state.py - CHASE_CLEARANCE_M);
  return {
    positionX: state.px,
    positionY: state.py,
    positionZ: state.pz,
    lookX: state.lx,
    lookY: state.ly,
    lookZ: state.lz,
    upX,
    upY,
    upZ,
    fovDeg: chaseFovDeg(input.speedMs),
    clearanceM,
  };
}
