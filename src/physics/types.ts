import type { SurfaceKind } from "../track/types";
import type { ErsMode, EnergyState } from "./energy";
import type { TireCompound, TireSetState } from "./tires";

export interface VehicleState {
  timeS: number;
  xM: number;
  yM: number;
  headingRad: number;
  /** Body-frame longitudinal speed, m/s. */
  uMs: number;
  /** Body-frame lateral speed, m/s. Positive is left. */
  vMs: number;
  yawRateRadS: number;
  steerRad: number;
  gear: number;
  rpm: number;
  wheelOmegaRadS: number;
  surface: SurfaceKind;
  lastAxMs2: number;
  lastAyMs2: number;
  massKg: number;
  fuelKg: number;
  fuelL: number;
  virtualEnergyJ: number | null;
  virtualEnergyPct: number | null;
  ersSoc01: number;
  ersMode: ErsMode;
  ersDeployW: number;
  ersRegenW: number;
  limp: boolean;
  icePowerScale: number;
  tires: TireSetState;
  compound: TireCompound;
  lastDownforceN: number;
  lastDragN: number;
  lastGripN: number;
  absActive: boolean;
  tcActive: boolean;
  stabilityActive: boolean;
}

export interface VehicleReadout {
  timeS: number;
  speedMs: number;
  speedKmh: number;
  headingRad: number;
  xM: number;
  yM: number;
  gear: number;
  rpm: number;
  surface: SurfaceKind;
  steerRad: number;
  massKg: number;
  fuelKg: number;
  fuelL: number;
  fuelPct: number;
  virtualEnergyPct: number | null;
  ersSocPct: number;
  ersMode: ErsMode;
  limp: boolean;
  tires: TireSetState;
  compound: TireCompound;
  downforceN: number;
  absActive: boolean;
  tcActive: boolean;
  stabilityActive: boolean;
}

export type { EnergyState };
