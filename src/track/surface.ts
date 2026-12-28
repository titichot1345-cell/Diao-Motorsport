/**
 * Surface contact properties for the 6DOF solver.
 *
 * Peak friction uses the existing `surfaceGrip` scale. Slip stiffness,
 * rolling resistance, and damper scales are **estimated** playable values,
 * not measured tyre or soil data.
 */

import type { SurfaceKind, TrackLayout } from "./types";

export function surfaceGrip(surface: SurfaceKind): number {
  switch (surface) {
    case "asphalt":
      return 1.38;
    case "kerb":
      return 1.08;
    case "concrete":
      return 1.22;
    case "grass":
      return 0.48;
    case "gravel":
      return 0.62;
    case "dirt":
      return 0.58;
    case "snow":
      return 0.34;
    case "ice":
      return 0.18;
    case "barrier":
      return 0.9;
  }
}

export interface SurfaceProperties {
  kind: SurfaceKind;
  /** Peak friction coefficient on the same scale as `surfaceGrip`. */
  grip: number;
  /** Multiplier on tyre slip stiffness. Lower values need larger slip angles. */
  slipStiffnessScale: number;
  /** Additive rolling-resistance coefficient. */
  rollingResistance: number;
  /** Multiplier on bump/rebound damping. Loose surfaces absorb more energy. */
  damperScale: number;
}

export const SURFACE_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport rally/surface table",
  note: "Grip, slip stiffness, rolling resistance, and damper scales are estimated.",
};

const TABLE: Record<SurfaceKind, Omit<SurfaceProperties, "kind" | "grip">> = {
  asphalt: { slipStiffnessScale: 1, rollingResistance: 0.012, damperScale: 1 },
  concrete: { slipStiffnessScale: 0.94, rollingResistance: 0.013, damperScale: 1.02 },
  kerb: { slipStiffnessScale: 0.82, rollingResistance: 0.016, damperScale: 1.18 },
  gravel: { slipStiffnessScale: 0.62, rollingResistance: 0.028, damperScale: 0.78 },
  dirt: { slipStiffnessScale: 0.58, rollingResistance: 0.032, damperScale: 0.74 },
  grass: { slipStiffnessScale: 0.5, rollingResistance: 0.038, damperScale: 0.7 },
  snow: { slipStiffnessScale: 0.42, rollingResistance: 0.036, damperScale: 0.68 },
  ice: { slipStiffnessScale: 0.28, rollingResistance: 0.018, damperScale: 0.9 },
  barrier: { slipStiffnessScale: 0.4, rollingResistance: 0.04, damperScale: 1.3 },
};

export function surfaceProperties(kind: SurfaceKind): SurfaceProperties {
  const row = TABLE[kind];
  return { kind, grip: surfaceGrip(kind), ...row };
}

export function wetSurfaceAdjust(
  props: SurfaceProperties,
  waterDepthMm: number,
  compoundGripMul = 1 - Math.max(0, Math.min(1, waterDepthMm / 4.2)) * 0.28,
): SurfaceProperties {
  const wet = Math.max(0, Math.min(1, waterDepthMm / 4.2));
  if (wet <= 0.02) return props;
  return {
    ...props,
    grip: props.grip * compoundGripMul,
    slipStiffnessScale: props.slipStiffnessScale * (1 - wet * 0.22),
    rollingResistance: props.rollingResistance + wet * 0.012,
    damperScale: props.damperScale * (1 - wet * 0.06),
  };
}

/** Deterministic mixed-stage patches. Estimated, not a surveyed surface map. */
export function mixedSurfaceAt(track: TrackLayout, sM: number): SurfaceKind {
  const length = Math.max(1, track.lengthM);
  const t = ((sM % length) + length) % length / length;
  if (t < 0.28) return "gravel";
  if (t < 0.48) return "dirt";
  if (t < 0.7) return "asphalt";
  if (t < 0.86) return "snow";
  return "gravel";
}

export function onRoadSurface(track: TrackLayout, sM: number): SurfaceKind {
  if (track.surfaceProfile === "mixed") return mixedSurfaceAt(track, sM);
  return track.defaultSurface ?? "asphalt";
}
