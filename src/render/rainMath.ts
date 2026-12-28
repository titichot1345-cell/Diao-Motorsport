/**
 * Preallocated rain-streak layout. Counts and fall speeds are estimated.
 * Safe to import from Node tests without WebGL.
 */

export const RAIN_STREAK_COUNT = 720;

export function rainStreakLengthM(intensity01: number): number {
  const intensity = Math.max(0, Math.min(1, intensity01));
  return 0.35 + intensity * 0.85;
}

export function rainStreakFallMs(intensity01: number): number {
  const intensity = Math.max(0, Math.min(1, intensity01));
  return 18 + intensity * 16;
}

export function rainVisible(intensity01: number): boolean {
  return intensity01 > 0.08;
}
