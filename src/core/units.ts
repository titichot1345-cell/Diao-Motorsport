/** SI unit helpers. 1 world unit = 1 meter. */

export const STANDARD_GRAVITY_M_S2 = 9.80665;
export const AIR_DENSITY_KG_M3 = 1.225;

export function kmhToMs(speedKmh: number): number {
  return speedKmh / 3.6;
}

export function msToKmh(speedMs: number): number {
  return speedMs * 3.6;
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function rpmToRadS(rpm: number): number {
  return (rpm * Math.PI) / 30;
}

export function radSToRpm(radS: number): number {
  return (radS * 30) / Math.PI;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function wrapAngle(rad: number): number {
  const tau = Math.PI * 2;
  let wrapped = rad % tau;
  if (wrapped <= -Math.PI) wrapped += tau;
  if (wrapped > Math.PI) wrapped -= tau;
  return wrapped;
}

/** ADR-0004 wrap into (-π, π]. */
export function wrapPi(rad: number): number {
  return wrapAngle(rad);
}

export function signNonZero(value: number): number {
  if (value > 0) return 1;
  if (value < 0) return -1;
  return 0;
}
