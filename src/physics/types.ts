import type { SurfaceKind } from "../track/types";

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
}
