/**
 * Pit limiter, speeding detection, and estimated pit-box service.
 * Service durations and fuel flow are **estimated**.
 */

import { clamp } from "../core/units";
import { fuelKgFromLitres, litresFromFuelKg } from "../physics/energy";
import { createTireSet, type TireCompound } from "../physics/tires";
import type { VehicleParams } from "../physics/params";
import type { VehicleState } from "../physics/types";
import { PIT_SPEED_LIMIT_M_S } from "../track/pitLane";

export const PIT_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport Phase 5 pit service model",
  note: "Fuel flow, tyre-change time, VE recharge, and repair time are estimated.",
};

export type PitPhase = "none" | "approaching" | "in_lane" | "stopping" | "servicing" | "exiting";

export interface PitRequest {
  targetFuelL: number;
  targetVePct: number | null;
  compound: TireCompound;
  resetWear: boolean;
  resetDamage: boolean;
}

export interface PitStopState {
  phase: PitPhase;
  limiterActive: boolean;
  autoLimiter: boolean;
  speeding: boolean;
  assignedBoxIndex: number;
  serviceRemainingS: number;
  serviceTotalS: number;
  request: PitRequest;
  driveThroughPending: boolean;
}

export function defaultPitRequest(params: VehicleParams, compound: TireCompound): PitRequest {
  return {
    targetFuelL: params.fuelCapacityL,
    targetVePct: params.virtualEnergyEnabled ? 100 : null,
    compound,
    resetWear: true,
    resetDamage: true,
  };
}

export function createPitStopState(params: VehicleParams, compound: TireCompound, autoLimiter: boolean): PitStopState {
  return {
    phase: "none",
    limiterActive: false,
    autoLimiter,
    speeding: false,
    assignedBoxIndex: 0,
    serviceRemainingS: 0,
    serviceTotalS: 0,
    request: defaultPitRequest(params, compound),
    driveThroughPending: false,
  };
}

export function estimateServiceTimeS(
  state: VehicleState,
  params: VehicleParams,
  request: PitRequest,
): number {
  const fuelDeltaL = Math.max(0, Math.min(params.fuelCapacityL, request.targetFuelL) - state.fuelL);
  const fuelS = fuelDeltaL / 2.6;
  const tyreS = request.compound !== state.compound || request.resetWear ? 3.4 : 0;
  const veS =
    request.targetVePct != null && state.virtualEnergyPct != null
      ? Math.max(0, request.targetVePct - state.virtualEnergyPct) * 0.045
      : 0;
  const repairS = request.resetDamage ? 1.2 : 0;
  return clamp(2.2 + Math.max(fuelS, tyreS, veS) + repairS, 2.2, 28);
}

export function applyPitService(
  state: VehicleState,
  params: VehicleParams,
  request: PitRequest,
): VehicleState {
  const fuelL = clamp(request.targetFuelL, 0, params.fuelCapacityL);
  const fuelKg = fuelKgFromLitres(fuelL);
  const dryMassKg = Math.max(80, params.massKg - fuelKgFromLitres(params.fuelCapacityL));
  const next: VehicleState = {
    ...state,
    tires: request.resetWear || request.compound !== state.compound ? createTireSet(request.compound) : state.tires,
    compound: request.compound,
    fuelL,
    fuelKg,
    massKg: dryMassKg + fuelKg,
    uMs: 0,
    vMs: 0,
    yawRateRadS: 0,
  };
  if (params.virtualEnergyEnabled && request.targetVePct != null) {
    const ratio = clamp(request.targetVePct, 0, 100) / 100;
    next.virtualEnergyJ = params.virtualEnergyStintJ * ratio;
    next.virtualEnergyPct = ratio * 100;
    next.limp = false;
    next.icePowerScale = 1;
  }
  next.fuelL = litresFromFuelKg(next.fuelKg);
  return next;
}

export function detectPitSpeeding(speedMS: number, inSpeedZone: boolean, limiterActive: boolean): boolean {
  if (!inSpeedZone) return false;
  const allowance = limiterActive ? 0.35 : 0.15;
  return speedMS > PIT_SPEED_LIMIT_M_S + allowance;
}

export function pitProgress01(pit: PitStopState): number {
  if (pit.serviceTotalS <= 0) return pit.phase === "servicing" ? 0 : 1;
  return clamp(1 - pit.serviceRemainingS / pit.serviceTotalS, 0, 1);
}
