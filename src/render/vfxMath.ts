/**
 * Surface VFX planner and particle pool.
 * Counts, lifetimes, and emit rates are **estimated** original values.
 * Safe to run in Node without WebGL.
 */

import type { SurfaceKind } from "../track/types";

export type VfxKind = "smoke" | "dust" | "snow" | "mist" | "spark";

export interface VfxDriveSample {
  surface: SurfaceKind;
  wet01: number;
  slipRatio: number;
  slipAngleRad: number;
  speedMS: number;
  onKerb: boolean;
  bottoming01: number;
  uiClass: string;
}

export interface VfxEmitPlan {
  smoke: number;
  dust: number;
  snow: number;
  mist: number;
  spark: number;
}

const EMPTY_PLAN: VfxEmitPlan = { smoke: 0, dust: 0, snow: 0, mist: 0, spark: 0 };

export function sparkBiasForClass(uiClass: string): number {
  if (uiClass === "formula") return 1;
  if (uiClass === "hypercar" || uiClass === "lmp2") return 0.9;
  if (uiClass === "lmgt3" || uiClass === "gt500" || uiClass === "gt300") return 0.48;
  if (uiClass.startsWith("rally")) return 0.32;
  return 0.26;
}

export function planSurfaceVfx(sample: VfxDriveSample): VfxEmitPlan {
  const speed = Math.max(0, sample.speedMS);
  const wet = Math.min(1, Math.max(0, sample.wet01));
  const slip = Math.min(1, Math.abs(sample.slipRatio) * 1.15 + Math.abs(sample.slipAngleRad) * 1.35);
  const moving = speed > 4.5;
  if (!moving) return { ...EMPTY_PLAN };

  const plan: VfxEmitPlan = { ...EMPTY_PLAN };
  const surface = sample.surface;
  const loose = surface === "gravel" || surface === "dirt" || surface === "grass";
  const frozen = surface === "snow" || surface === "ice";
  const paved = surface === "asphalt" || surface === "concrete" || surface === "kerb";

  if (paved && wet < 0.42 && slip > 0.16) {
    plan.smoke = Math.min(1, (slip - 0.16) * 1.45 + Math.max(0, speed - 10) * 0.006);
  }
  if (loose && (slip > 0.08 || speed > 10)) {
    plan.dust = Math.min(1, 0.12 + slip * 0.7 + speed * 0.01);
  }
  if (frozen && (slip > 0.06 || speed > 9)) {
    plan.snow = Math.min(1, 0.1 + slip * 0.55 + speed * 0.008);
  }
  if (wet > 0.12 && moving) {
    plan.mist = Math.min(1, wet * 0.88 + speed * 0.012);
  }

  const kerbHit = sample.onKerb || surface === "kerb";
  const bottoming = Math.min(1, Math.max(0, sample.bottoming01));
  if ((kerbHit && speed > 22) || (bottoming > 0.72 && speed > 18)) {
    const strike = (kerbHit ? Math.min(1, (speed - 22) / 28) : 0) + Math.max(0, bottoming - 0.72) * 1.4;
    plan.spark = Math.min(1, strike * sparkBiasForClass(sample.uiClass));
  }
  return plan;
}

export class ParticlePool {
  readonly capacity: number;
  liveCount = 0;
  readonly lifeS: Float32Array;

  constructor(capacity: number) {
    this.capacity = Math.max(1, Math.floor(capacity));
    this.lifeS = new Float32Array(this.capacity);
  }

  spawn(count: number, lifeS: number): number {
    const want = Math.max(0, Math.floor(count));
    const life = Math.max(0.02, lifeS);
    let spawned = 0;
    for (let i = 0; i < this.capacity && spawned < want; i += 1) {
      if (this.lifeS[i] > 0) continue;
      this.lifeS[i] = life;
      spawned += 1;
    }
    this.liveCount += spawned;
    return spawned;
  }

  update(dtS: number): void {
    const dt = Math.max(0, dtS);
    let live = 0;
    for (let i = 0; i < this.capacity; i += 1) {
      if (this.lifeS[i] <= 0) continue;
      this.lifeS[i] -= dt;
      if (this.lifeS[i] > 0) live += 1;
      else this.lifeS[i] = 0;
    }
    this.liveCount = live;
  }

  reset(): void {
    this.lifeS.fill(0);
    this.liveCount = 0;
  }
}
