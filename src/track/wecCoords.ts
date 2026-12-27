import { wrapPi } from "../core/units";

/**
 * ADR-0004: WEC planar frame is (x, z) with clockwise heading from +z.
 * Diao SI is (x_m, y_m) with heading 0 along +x, positive counter-clockwise.
 */
export function wecToDiaoSi(wecX: number, wecZ: number): { xM: number; yM: number } {
  return { xM: wecX, yM: -wecZ };
}

export function wecHeadingToDiaoSi(thetaCwFromZ: number): number {
  return wrapPi(Math.PI / 2 - thetaCwFromZ);
}

/** Clockwise heading from +z for a WEC planar tangent (dx, dz). */
export function wecHeadingCwFromZ(dx: number, dz: number): number {
  return Math.atan2(dx, dz);
}
