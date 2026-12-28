/**
 * Speed-dependent aerodynamic drag and downforce.
 *
 * Air density uses the ISA sea-level estimate 1.225 kg/m³.
 * CdA, ClA, and aero balance on each car are **estimated**.
 */

import { AIR_DENSITY_KG_M3, clamp } from "../core/units.ts";

export const AERO_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport Phase 3 aero helper",
  note: "Uses 0.5 * rho * C*A * v^2 with estimated CdA / ClA / balance.",
};

export interface AeroParams {
  dragCdA: number;
  downforceClA: number;
  aeroBalanceFront01: number;
}

export interface AeroForces {
  dynamicPressurePa: number;
  dragN: number;
  downforceN: number;
  downforceFrontN: number;
  downforceRearN: number;
}

export function aeroForces(speedMs: number, params: AeroParams, rhoKgM3 = AIR_DENSITY_KG_M3): AeroForces {
  const speed = Number.isFinite(speedMs) ? speedMs : 0;
  const q = 0.5 * rhoKgM3 * speed * speed;
  const balance = clamp(params.aeroBalanceFront01, 0.2, 0.8);
  const downforceN = q * Math.max(0, params.downforceClA);
  return {
    dynamicPressurePa: q,
    dragN: q * Math.max(0, params.dragCdA),
    downforceN,
    downforceFrontN: downforceN * balance,
    downforceRearN: downforceN * (1 - balance),
  };
}

export function availableGripN(normalLoadN: number, mu: number): number {
  return Math.max(0, normalLoadN) * Math.max(0, mu);
}
