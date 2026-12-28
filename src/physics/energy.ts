/**
 * Fuel mass, Virtual Energy (NRG), and hybrid ERS.
 *
 * Capacities, burn rates, regen efficiency, and limp scales are **estimated**.
 * Virtual Energy is an original stint-budget model inspired by public WEC/LMU
 * descriptions; it is not a copy of any proprietary energy solver.
 */

import { clamp } from "../core/units.ts";

export const ENERGY_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport Phase 3 energy model",
  note: "Fuel density, VE stint budgets, ERS maps, and limp scales are estimated.",
};

/** Estimated pump-fuel density used only to convert litres to kilograms. */
export const FUEL_DENSITY_KG_PER_L = 0.745;

export type ErsMode = "off" | "build" | "balanced" | "attack";
export const ERS_MODES: readonly ErsMode[] = ["off", "build", "balanced", "attack"];

export interface EnergySpec {
  fuelCapacityL: number;
  fuelBurnKgPerJ: number;
  hybridEnabled: boolean;
  ersCapacityJ: number;
  ersMaxDeployW: number;
  ersMaxRegenW: number;
  ersMinDeploySpeedMs: number;
  virtualEnergyEnabled: boolean;
  virtualEnergyStintJ: number;
}

export interface EnergyState {
  fuelKg: number;
  fuelL: number;
  virtualEnergyJ: number | null;
  virtualEnergyCapacityJ: number | null;
  ersSoc01: number;
  ersMode: ErsMode;
  ersDeployW: number;
  ersRegenW: number;
  limp: boolean;
  icePowerScale: number;
}

export interface EnergyStepInput {
  throttle: number;
  brake: number;
  rpm: number;
  engineTorqueNm: number;
  speedMs: number;
  massKg: number;
  dtS: number;
}

const MODE_DEPLOY: Record<ErsMode, number> = {
  off: 0,
  build: 0.22,
  balanced: 0.55,
  attack: 1,
};

const MODE_REGEN: Record<ErsMode, number> = {
  off: 0.35,
  build: 1,
  balanced: 0.78,
  attack: 0.52,
};

export function isErsMode(value: string): value is ErsMode {
  return (ERS_MODES as readonly string[]).includes(value);
}

export function nextErsMode(mode: ErsMode): ErsMode {
  const index = ERS_MODES.indexOf(mode);
  return ERS_MODES[(index + 1) % ERS_MODES.length];
}

export function fuelKgFromLitres(litres: number): number {
  return Math.max(0, litres) * FUEL_DENSITY_KG_PER_L;
}

export function litresFromFuelKg(fuelKg: number): number {
  return Math.max(0, fuelKg) / FUEL_DENSITY_KG_PER_L;
}

export function createEnergyState(spec: EnergySpec, ersMode: ErsMode = "balanced"): EnergyState {
  const fuelKg = fuelKgFromLitres(spec.fuelCapacityL);
  return {
    fuelKg,
    fuelL: spec.fuelCapacityL,
    virtualEnergyJ: spec.virtualEnergyEnabled ? spec.virtualEnergyStintJ : null,
    virtualEnergyCapacityJ: spec.virtualEnergyEnabled ? spec.virtualEnergyStintJ : null,
    ersSoc01: spec.hybridEnabled ? 0.72 : 0,
    ersMode: spec.hybridEnabled ? ersMode : "off",
    ersDeployW: 0,
    ersRegenW: 0,
    limp: false,
    icePowerScale: 1,
  };
}

export function cloneEnergyState(state: EnergyState): EnergyState {
  return { ...state };
}

export function liveVehicleMassKg(dryMassKg: number, fuelKg: number): number {
  return dryMassKg + Math.max(0, fuelKg);
}

export function virtualEnergyRatio01(state: EnergyState): number | null {
  if (state.virtualEnergyJ == null || state.virtualEnergyCapacityJ == null || state.virtualEnergyCapacityJ <= 0) {
    return null;
  }
  return clamp(state.virtualEnergyJ / state.virtualEnergyCapacityJ, 0, 1);
}

export function icePowerW(rpm: number, engineTorqueNm: number, throttle: number): number {
  const omega = Math.max(0, rpm) * (Math.PI / 30);
  return Math.max(0, throttle) * Math.max(0, engineTorqueNm) * omega;
}

export function stepEnergy(state: EnergyState, spec: EnergySpec, input: EnergyStepInput): EnergyState {
  const dt = Math.max(0, input.dtS);
  const fuelEmpty = state.fuelKg <= 1e-6;
  const veEmpty = state.virtualEnergyJ != null && state.virtualEnergyJ <= 1e-3;
  const limp = fuelEmpty || veEmpty;
  const iceScale = limp ? 0.08 : 1;
  const iceW = icePowerW(input.rpm, input.engineTorqueNm, input.throttle) * iceScale;
  const iceJ = iceW * dt;
  const fuelUsedKg = limp && fuelEmpty ? 0 : iceJ * spec.fuelBurnKgPerJ;
  const fuelKg = clamp(state.fuelKg - fuelUsedKg, 0, fuelKgFromLitres(spec.fuelCapacityL));

  let ersSoc01 = spec.hybridEnabled ? clamp(state.ersSoc01, 0, 1) : 0;
  let ersDeployW = 0;
  let ersRegenW = 0;
  const capacityJ = Math.max(1, spec.ersCapacityJ);

  if (spec.hybridEnabled && !limp) {
    const brakePowerW = Math.max(0, input.brake) * Math.max(0, input.speedMs) * Math.max(0, input.massKg) * 6.4;
    const regenRequestW = Math.min(spec.ersMaxRegenW, brakePowerW * 0.42 * MODE_REGEN[state.ersMode]);
    const roomJ = (1 - ersSoc01) * capacityJ;
    const regenJ = Math.min(roomJ, regenRequestW * dt * 0.9);
    ersRegenW = dt > 0 ? regenJ / dt : 0;
    ersSoc01 = clamp(ersSoc01 + regenJ / capacityJ, 0, 1);

    const canDeploy =
      state.ersMode !== "off" &&
      input.throttle > 0.08 &&
      input.speedMs >= spec.ersMinDeploySpeedMs &&
      ersSoc01 > 0.02;
    if (canDeploy) {
      const deployRequestW = spec.ersMaxDeployW * MODE_DEPLOY[state.ersMode] * clamp(input.throttle, 0, 1);
      const availableJ = ersSoc01 * capacityJ;
      const deployJ = Math.min(availableJ, deployRequestW * dt);
      ersDeployW = dt > 0 ? deployJ / dt : 0;
      ersSoc01 = clamp(ersSoc01 - deployJ / capacityJ, 0, 1);
    }
  }

  let virtualEnergyJ = state.virtualEnergyJ;
  if (virtualEnergyJ != null) {
    const veUsed = iceJ + ersDeployW * dt;
    virtualEnergyJ = Math.max(0, virtualEnergyJ - veUsed);
  }

  const nextLimp = fuelKg <= 1e-6 || (virtualEnergyJ != null && virtualEnergyJ <= 1e-3);
  return {
    fuelKg,
    fuelL: litresFromFuelKg(fuelKg),
    virtualEnergyJ,
    virtualEnergyCapacityJ: state.virtualEnergyCapacityJ,
    ersSoc01,
    ersMode: spec.hybridEnabled ? state.ersMode : "off",
    ersDeployW: nextLimp ? 0 : ersDeployW,
    ersRegenW,
    limp: nextLimp,
    icePowerScale: nextLimp ? 0.08 : 1,
  };
}
