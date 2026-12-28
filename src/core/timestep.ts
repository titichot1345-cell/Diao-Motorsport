/** Candidate fixed physics rate. Rendering stays independent of this clock. */
export const PHYSICS_HZ = 120;
export const FIXED_DT_S = 1 / PHYSICS_HZ;
/** Replay metadata tag. Bump when the 120 Hz solver or setup mapping changes. */
export const PHYSICS_VERSION = "diao-6dof-120hz-v1";
/** Bound so a hitch cannot spiral the integrator. 16 ticks = 133 ms of sim. */
export const MAX_SUBSTEPS = 16;

export interface TimestepResult {
  steps: number;
  alpha: number;
  droppedTimeS: number;
  budgetExceeded: boolean;
  accumulatorS: number;
}

export class FixedTimestep {
  accumulatorS = 0;
  droppedTimeS = 0;
  budgetExceeded = false;
  readonly dtS: number;
  readonly maxSubsteps: number;

  constructor(dtS = FIXED_DT_S, maxSubsteps = MAX_SUBSTEPS) {
    if (!(dtS > 0) || !Number.isFinite(dtS)) {
      throw new Error("Fixed timestep dt must be a positive finite number of seconds");
    }
    if (!Number.isInteger(maxSubsteps) || maxSubsteps < 1) {
      throw new Error("maxSubsteps must be an integer >= 1");
    }
    this.dtS = dtS;
    this.maxSubsteps = maxSubsteps;
  }

  /**
   * Consume a render-frame duration and run whole physics ticks.
   * Extra whole ticks beyond maxSubsteps are dropped, never simulated later.
   */
  consume(frameDtS: number, tick: (dtS: number) => void): TimestepResult {
    if (!Number.isFinite(frameDtS) || frameDtS < 0) {
      throw new Error("frame dt must be a finite number of seconds >= 0");
    }

    this.accumulatorS += frameDtS;
    this.budgetExceeded = false;
    let steps = 0;

    while (this.accumulatorS >= this.dtS && steps < this.maxSubsteps) {
      tick(this.dtS);
      this.accumulatorS -= this.dtS;
      steps += 1;
    }

    let dropped = 0;
    if (this.accumulatorS >= this.dtS) {
      const extraTicks = Math.floor(this.accumulatorS / this.dtS);
      dropped = extraTicks * this.dtS;
      this.accumulatorS -= dropped;
      this.droppedTimeS += dropped;
      this.budgetExceeded = true;
    }

    return {
      steps,
      alpha: this.accumulatorS / this.dtS,
      droppedTimeS: dropped,
      budgetExceeded: this.budgetExceeded,
      accumulatorS: this.accumulatorS,
    };
  }

  reset(): void {
    this.accumulatorS = 0;
    this.droppedTimeS = 0;
    this.budgetExceeded = false;
  }
}

export function interpolateScalar(previous: number, current: number, alpha: number): number {
  return previous + (current - previous) * alpha;
}

export function interpolateAngle(previous: number, current: number, alpha: number): number {
  let delta = current - previous;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return previous + delta * alpha;
}
