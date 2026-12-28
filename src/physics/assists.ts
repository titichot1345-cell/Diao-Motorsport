/**
 * Driving assists applied inside the 120 Hz physics tick.
 * Thresholds and intervention scales are estimated playable values.
 */

import { clamp } from "../core/units.ts";

export type AbsMode = "off" | "low" | "high";
export type GearboxMode = "auto" | "manual";
export type TcLevel = 0 | 1 | 2 | 3 | 4 | 5;

export interface AssistConfig {
  abs: AbsMode;
  tc: TcLevel;
  gearbox: GearboxMode;
  /** Combined stability / ESP blend in [0, 1]. */
  stability01: number;
  steeringAssist: boolean;
  brakingAssist: boolean;
  esp: boolean;
}

export const DEFAULT_ASSISTS: AssistConfig = {
  abs: "low",
  tc: 2,
  gearbox: "auto",
  stability01: 0.25,
  steeringAssist: false,
  brakingAssist: false,
  esp: true,
};

/** Integrator default when the caller omits assists, so Phase 1–3 tests stay unchanged. */
export const PHYSICS_ASSISTS_OFF: AssistConfig = {
  abs: "off",
  tc: 0,
  gearbox: "auto",
  stability01: 0,
  steeringAssist: false,
  brakingAssist: false,
  esp: false,
};

export const ABS_MODES: readonly AbsMode[] = ["off", "low", "high"];
export const TC_LEVELS: readonly TcLevel[] = [0, 1, 2, 3, 4, 5];
export const GEARBOX_MODES: readonly GearboxMode[] = ["auto", "manual"];

export function clampAssistConfig(config: Partial<AssistConfig> | undefined): AssistConfig {
  const abs = config?.abs && ABS_MODES.includes(config.abs) ? config.abs : DEFAULT_ASSISTS.abs;
  const gearbox = config?.gearbox && GEARBOX_MODES.includes(config.gearbox) ? config.gearbox : DEFAULT_ASSISTS.gearbox;
  const tcRaw = Math.round(config?.tc ?? DEFAULT_ASSISTS.tc);
  const tc = clamp(tcRaw, 0, 5) as TcLevel;
  const esp = config?.esp ?? DEFAULT_ASSISTS.esp;
  const stabilityFallback = esp ? (config?.stability01 ?? DEFAULT_ASSISTS.stability01) : 0;
  return {
    abs,
    tc,
    gearbox,
    stability01: clamp(config?.stability01 ?? stabilityFallback, 0, 1),
    steeringAssist: Boolean(config?.steeringAssist ?? DEFAULT_ASSISTS.steeringAssist),
    brakingAssist: Boolean(config?.brakingAssist ?? DEFAULT_ASSISTS.brakingAssist),
    esp,
  };
}

export interface AssistIntervention {
  throttle: number;
  brake: number;
  steer: number;
  absActive: boolean;
  tcActive: boolean;
  stabilityActive: boolean;
}

export function applyAbs(
  brake: number,
  brakeForceN: number,
  availableGripN: number,
  mode: AbsMode,
): { brake: number; active: boolean } {
  if (mode === "off" || brake <= 0.02) return { brake, active: false };
  const limit = mode === "high" ? 0.86 : 0.96;
  const demanded = brake * brakeForceN;
  const cap = Math.max(1, availableGripN * limit);
  if (demanded <= cap) return { brake, active: false };
  return { brake: clamp(cap / Math.max(1, brakeForceN), 0, 1), active: true };
}

export function applyTractionControl(
  throttle: number,
  driveForceN: number,
  drivenGripN: number,
  level: TcLevel,
): { throttle: number; active: boolean } {
  if (level <= 0 || throttle <= 0.02) return { throttle, active: false };
  const slipLimit = 1.18 - level * 0.08;
  const demand = driveForceN / Math.max(1, drivenGripN);
  if (demand <= slipLimit) return { throttle, active: false };
  const cut = clamp((demand - slipLimit) * (0.18 + level * 0.08), 0, 0.72);
  return { throttle: throttle * (1 - cut), active: true };
}

export function applyStabilitySteer(
  steer: number,
  yawRateRadS: number,
  speedMs: number,
  stability01: number,
): { steer: number; active: boolean } {
  if (stability01 <= 0.01 || speedMs < 4) return { steer, active: false };
  const correction = clamp(-yawRateRadS * 0.18 * stability01, -0.35, 0.35);
  const next = clamp(steer + correction, -1, 1);
  return { steer: next, active: Math.abs(correction) > 0.01 };
}

export function applySteeringAssist(
  steer: number,
  headingRad: number,
  targetHeadingRad: number,
  enabled: boolean,
  gain01: number,
): number {
  if (!enabled || gain01 <= 0.01) return steer;
  let delta = targetHeadingRad - headingRad;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return clamp(steer + delta * gain01, -1, 1);
}

export function applyBrakingAssist(
  brake: number,
  throttle: number,
  speedMs: number,
  cornerSpeedMs: number,
  enabled: boolean,
  gain01: number,
): { brake: number; throttle: number } {
  if (!enabled || gain01 <= 0.01) return { brake, throttle };
  if (speedMs <= cornerSpeedMs + 1.5) return { brake, throttle };
  const extra = clamp(((speedMs - cornerSpeedMs) / Math.max(8, speedMs)) * gain01, 0, 0.65);
  return { brake: Math.max(brake, extra), throttle: throttle * (1 - extra * 0.7) };
}

export function nextManualGear(gear: number, gearCount: number, shiftUp: boolean, shiftDown: boolean): number {
  let next = gear;
  if (shiftUp && next < gearCount) next += 1;
  if (shiftDown && next > 1) next -= 1;
  return next;
}
