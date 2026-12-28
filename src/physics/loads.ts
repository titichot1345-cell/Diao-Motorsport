/**
 * Quasi-static load transfer for the 6DOF chassis.
 *
 * Longitudinal and lateral transfer use CG height, wheelbase, and track width.
 * Values are estimated complements to the spring-damper contacts, not a
 * correlated multibody model.
 */

import { clamp } from "../core/units";
import type { WheelCornerId } from "./types";

export interface LoadTransferInput {
  massKg: number;
  cgHeightM: number;
  wheelbaseM: number;
  trackWidthM: number;
  axMs2: number;
  ayMs2: number;
  downforceFrontN: number;
  downforceRearN: number;
}

export function applyLoadTransfer(
  springLoads: Record<WheelCornerId, number>,
  input: LoadTransferInput,
): Record<WheelCornerId, number> {
  const g = 9.80665;
  const weight = Math.max(1, input.massKg * g);
  const wheelbase = Math.max(1.2, input.wheelbaseM);
  const track = Math.max(1.1, input.trackWidthM);
  const h = clamp(input.cgHeightM, 0.18, 0.7);
  const ax = clamp(input.axMs2, -22, 18);
  const ay = clamp(input.ayMs2, -28, 28);

  const longN = (input.massKg * ax * h) / wheelbase;
  const latN = (input.massKg * ay * h) / track;

  const next: Record<WheelCornerId, number> = {
    // Positive ay is a left turn (yawRate * u). Outside (right) tyres gain load.
    fl: springLoads.fl - longN * 0.5 - latN * 0.5 + input.downforceFrontN * 0.5,
    fr: springLoads.fr - longN * 0.5 + latN * 0.5 + input.downforceFrontN * 0.5,
    rl: springLoads.rl + longN * 0.5 - latN * 0.5 + input.downforceRearN * 0.5,
    rr: springLoads.rr + longN * 0.5 + latN * 0.5 + input.downforceRearN * 0.5,
  };

  const maxLoad = weight * 1.15;
  for (const id of ["fl", "fr", "rl", "rr"] as const) {
    next[id] = clamp(next[id], weight * 0.06, maxLoad);
  }
  return next;
}
