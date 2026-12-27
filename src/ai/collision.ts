/**
 * Car-to-car separation so kinematic and player cars never occupy the same space.
 * Minimum gap is **estimated**.
 */

export interface CollisionBody {
  id: string;
  xM: number;
  yM: number;
  halfLengthM: number;
  halfWidthM: number;
}

export const MIN_SEPARATION_M = 4.15;

export function separateCars(bodies: CollisionBody[]): CollisionBody[] {
  const next = bodies.map((body) => ({ ...body }));
  for (let iter = 0; iter < 4; iter += 1) {
    for (let i = 0; i < next.length; i += 1) {
      for (let j = i + 1; j < next.length; j += 1) {
        const a = next[i];
        const b = next[j];
        const dx = b.xM - a.xM;
        const dy = b.yM - a.yM;
        const dist = Math.hypot(dx, dy);
        const minDist = Math.max(MIN_SEPARATION_M, (a.halfLengthM + b.halfLengthM) * 0.72);
        if (dist >= minDist) continue;
        const nx = dist > 1e-6 ? dx / dist : 1;
        const ny = dist > 1e-6 ? dy / dist : 0;
        const push = (minDist - Math.max(dist, 1e-6)) * 0.5;
        a.xM -= nx * push;
        a.yM -= ny * push;
        b.xM += nx * push;
        b.yM += ny * push;
      }
    }
  }
  return next;
}

export function carsOverlap(a: CollisionBody, b: CollisionBody, epsilonM = 0.05): boolean {
  return Math.hypot(b.xM - a.xM, b.yM - a.yM) + epsilonM < MIN_SEPARATION_M;
}
