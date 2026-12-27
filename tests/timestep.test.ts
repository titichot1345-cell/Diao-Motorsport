import { describe, expect, it } from "vitest";
import { FIXED_DT_S, FixedTimestep, MAX_SUBSTEPS, PHYSICS_HZ } from "../src/core/timestep";

describe("fixed timestep loop", () => {
  it("uses a 120 Hz candidate tick", () => {
    expect(PHYSICS_HZ).toBe(120);
    expect(FIXED_DT_S).toBeCloseTo(1 / 120, 12);
  });

  it("runs two physics ticks for a 60 FPS frame", () => {
    const clock = new FixedTimestep();
    let ticks = 0;
    const result = clock.consume(1 / 60, () => {
      ticks += 1;
    });
    expect(ticks).toBe(2);
    expect(result.steps).toBe(2);
    expect(result.budgetExceeded).toBe(false);
    expect(result.alpha).toBeGreaterThanOrEqual(0);
    expect(result.alpha).toBeLessThan(1);
  });

  it("bounds substeps and drops leftover whole ticks", () => {
    const clock = new FixedTimestep();
    let ticks = 0;
    const result = clock.consume(1, () => {
      ticks += 1;
    });
    expect(ticks).toBe(MAX_SUBSTEPS);
    expect(result.steps).toBe(MAX_SUBSTEPS);
    expect(result.budgetExceeded).toBe(true);
    expect(result.droppedTimeS).toBeGreaterThan(0);
    expect(clock.accumulatorS).toBeLessThan(FIXED_DT_S);
  });

  it("rejects a negative frame dt", () => {
    const clock = new FixedTimestep();
    expect(() => clock.consume(-0.01, () => undefined)).toThrow(/finite/);
  });
});
