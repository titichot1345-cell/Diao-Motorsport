/**
 * Automatic and manual gearbox with reverse, neutral, shift delay,
 * rev-match, and a hard rev limiter. Ratios are class-estimated.
 */

import { clamp } from "../core/units";
import type { GearboxMode } from "./assists";

export interface GearboxState {
  gear: number;
  pendingGear: number;
  shiftTimerS: number;
  clutch01: number;
  limiterActive: boolean;
}

export interface GearboxSpec {
  gearRatios: number[];
  reverseRatio: number;
  shiftDelayS: number;
  idleRpm: number;
  redlineRpm: number;
  shiftUpRpm: number;
  shiftDownRpm: number;
}

export const DEFAULT_SHIFT_DELAY_S = 0.08;

export function createGearboxState(startGear = 1): GearboxState {
  return {
    gear: startGear,
    pendingGear: startGear,
    shiftTimerS: 0,
    clutch01: 1,
    limiterActive: false,
  };
}

export function gearLabel(gear: number): string {
  if (gear < 0) return "R";
  if (gear === 0) return "N";
  return String(gear);
}

export function ratioForGear(gear: number, spec: GearboxSpec): number {
  if (gear < 0) return -Math.abs(spec.reverseRatio);
  if (gear === 0) return 0;
  const index = clamp(gear, 1, spec.gearRatios.length) - 1;
  return spec.gearRatios[index] ?? spec.gearRatios[0];
}

export function requestManualShift(gear: number, gearCount: number, shiftUp: boolean, shiftDown: boolean): number {
  let next = gear;
  if (shiftUp) {
    if (next < 0) next = 0;
    else if (next < gearCount) next += 1;
  }
  if (shiftDown) {
    if (next > 1) next -= 1;
    else if (next === 1) next = 0;
    else if (next === 0) next = -1;
  }
  return next;
}

export function autoSelectGear(
  gear: number,
  rpm: number,
  speedMs: number,
  throttle: number,
  brake: number,
  spec: GearboxSpec,
): number {
  if (speedMs < -0.6) return -1;
  if (Math.abs(speedMs) < 0.35 && brake > 0.4 && throttle < 0.05) return gear < 0 ? -1 : 1;
  if (gear <= 0) return 1;
  if (gear < spec.gearRatios.length && rpm > spec.shiftUpRpm && speedMs > 4) return gear + 1;
  if (gear > 1 && rpm < spec.shiftDownRpm) return gear - 1;
  return gear;
}

export function stepGearbox(
  state: GearboxState,
  requestedGear: number,
  mode: GearboxMode,
  rpm: number,
  spec: GearboxSpec,
  dtS: number,
): GearboxState {
  const next = { ...state };
  const target = mode === "auto" ? requestedGear : requestedGear;
  if (target !== next.gear && next.shiftTimerS <= 0) {
    next.pendingGear = target;
    next.shiftTimerS = spec.shiftDelayS;
    next.clutch01 = 0.15;
  }
  if (next.shiftTimerS > 0) {
    next.shiftTimerS = Math.max(0, next.shiftTimerS - dtS);
    next.clutch01 = clamp(1 - next.shiftTimerS / Math.max(1e-4, spec.shiftDelayS), 0.15, 1);
    if (next.shiftTimerS <= 0) {
      next.gear = next.pendingGear;
      next.clutch01 = 1;
    }
  } else {
    next.clutch01 = 1;
  }
  next.limiterActive = rpm >= spec.redlineRpm;
  return next;
}

export function applyRevLimiter(throttle: number, rpm: number, redlineRpm: number): { throttle: number; active: boolean } {
  if (rpm < redlineRpm) return { throttle, active: false };
  return { throttle: 0, active: true };
}

export function revMatchRpm(
  wheelOmegaRadS: number,
  gear: number,
  spec: GearboxSpec,
  finalDrive: number,
): number {
  const ratio = Math.abs(ratioForGear(gear, spec) * finalDrive);
  if (ratio < 1e-6) return spec.idleRpm;
  return clamp((Math.abs(wheelOmegaRadS) * ratio * 60) / (Math.PI * 2), spec.idleRpm, spec.redlineRpm);
}
