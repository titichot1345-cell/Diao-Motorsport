import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIXED_DT_S,
  createState,
  step,
  getSpeed,
} from '../../src/physics/index.js';
import { almostEqual } from './helpers.js';

/**
 * Same simulated duration, different caller dt values.
 * Internal integration is fixed at 120 Hz, so results must match
 * within a tight numerical tolerance (not a vehicle-correlation claim).
 */
const TICKS = 240; // 2.0 s of 120 Hz ticks
const DURATION_S = TICKS * FIXED_DT_S;
const ABS_TOL_SPEED = 1e-9;
const ABS_TOL_POS = 1e-9;

function simulate(callerDt, input) {
  const calls = Math.round(DURATION_S / callerDt);
  let state = createState();
  for (let i = 0; i < calls; i += 1) {
    state = step(state, input, callerDt);
  }
  return state;
}

describe('fixed-step timestep independence', () => {
  it('matches speed and position for 120 Hz, 60 Hz and 30 Hz callers over the same duration', () => {
    const input = { throttle: 1, brake: 0 };
    const at120 = simulate(FIXED_DT_S, input);
    const at60 = simulate(1 / 60, input);
    const at30 = simulate(1 / 30, input);

    assert.ok(
      almostEqual(getSpeed(at120), getSpeed(at60), ABS_TOL_SPEED),
      `60 Hz speed ${getSpeed(at60)} vs 120 Hz ${getSpeed(at120)}`,
    );
    assert.ok(
      almostEqual(getSpeed(at120), getSpeed(at30), ABS_TOL_SPEED),
      `30 Hz speed ${getSpeed(at30)} vs 120 Hz ${getSpeed(at120)}`,
    );
    assert.ok(
      almostEqual(at120.position_m.x, at60.position_m.x, ABS_TOL_POS),
      `60 Hz x ${at60.position_m.x} vs 120 Hz ${at120.position_m.x}`,
    );
    assert.ok(
      almostEqual(at120.position_m.x, at30.position_m.x, ABS_TOL_POS),
      `30 Hz x ${at30.position_m.x} vs 120 Hz ${at120.position_m.x}`,
    );
    assert.ok(almostEqual(at120.time_s, DURATION_S, 1e-12));
    assert.ok(almostEqual(at60.time_s, DURATION_S, 1e-12));
    assert.ok(almostEqual(at30.time_s, DURATION_S, 1e-12));
  });

  it('advances the same number of physics ticks when caller dt equals two fixed steps', () => {
    const input = { throttle: 0.5, brake: 0 };
    let fine = createState();
    let coarse = createState();
    for (let i = 0; i < 40; i += 1) {
      fine = step(fine, input, FIXED_DT_S);
      fine = step(fine, input, FIXED_DT_S);
      coarse = step(coarse, input, 2 * FIXED_DT_S);
    }
    assert.equal(getSpeed(fine), getSpeed(coarse));
    assert.equal(fine.position_m.x, coarse.position_m.x);
    assert.equal(fine.time_s, coarse.time_s);
  });
});
