import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIXED_DT_S, FixedTimestep, MAX_SUBSTEPS, PHYSICS_HZ } from "../src/core/timestep.ts";

describe("fixed timestep loop", () => {
  it("uses a 120 Hz candidate tick", () => {
    assert.equal(PHYSICS_HZ, 120);
    assert.ok(Math.abs((FIXED_DT_S) - (1 / 120)) < 0.5 * 10 ** -12);
  });

  it("runs two physics ticks for a 60 FPS frame", () => {
    const clock = new FixedTimestep();
    let ticks = 0;
    const result = clock.consume(1 / 60, () => {
      ticks += 1;
    });
    assert.equal(ticks, 2);
    assert.equal(result.steps, 2);
    assert.equal(result.budgetExceeded, false);
    assert.ok((result.alpha) >= (0));
    assert.ok((result.alpha) < (1));
  });

  it("bounds substeps and drops leftover whole ticks", () => {
    const clock = new FixedTimestep();
    let ticks = 0;
    const result = clock.consume(1, () => {
      ticks += 1;
    });
    assert.equal(ticks, MAX_SUBSTEPS);
    assert.equal(result.steps, MAX_SUBSTEPS);
    assert.equal(result.budgetExceeded, true);
    assert.ok((result.droppedTimeS) > (0));
    assert.ok((clock.accumulatorS) < (FIXED_DT_S));
  });

  it("rejects a negative frame dt", () => {
    const clock = new FixedTimestep();
    assert.throws(() => clock.consume(-0.01, () => undefined), /finite/);
  });
});
