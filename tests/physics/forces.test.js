import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIXED_DT_S,
  createState,
  step,
  getSpeed,
} from '../../src/physics/index.js';

const COAST_PARAMS = {
  drag_coefficient: 0.8,
  frontal_area_m2: 1.5,
  rolling_resistance: 0,
  drive_force_max_n: 6000,
  brake_force_max_n: 12000,
};

describe('longitudinal forces', () => {
  it('braking reduces speed after a drive phase', () => {
    let state = createState();
    for (let i = 0; i < 240; i += 1) {
      state = step(state, { throttle: 1, brake: 0 }, FIXED_DT_S);
    }
    const speedBeforeBrake = getSpeed(state);
    assert.ok(speedBeforeBrake > 5, `expected a moving car, got ${speedBeforeBrake} m/s`);

    for (let i = 0; i < 60; i += 1) {
      state = step(state, { throttle: 0, brake: 1 }, FIXED_DT_S);
    }
    const speedAfterBrake = getSpeed(state);
    assert.ok(
      speedAfterBrake < speedBeforeBrake,
      `braking should reduce speed: ${speedAfterBrake} vs ${speedBeforeBrake}`,
    );
    assert.ok(speedAfterBrake >= 0, 'brakes must not reverse the vehicle in this slice');
  });

  it('quadratic drag opposes forward motion while coasting', () => {
    let withDrag = createState({
      speed_m_s: 40,
      params: { ...COAST_PARAMS, drag_coefficient: 0.8 },
    });
    let noDrag = createState({
      speed_m_s: 40,
      params: { ...COAST_PARAMS, drag_coefficient: 0 },
    });

    for (let i = 0; i < 120; i += 1) {
      withDrag = step(withDrag, { throttle: 0, brake: 0 }, FIXED_DT_S);
      noDrag = step(noDrag, { throttle: 0, brake: 0 }, FIXED_DT_S);
    }

    assert.ok(getSpeed(withDrag) < 40, 'drag must slow a coasting vehicle');
    assert.ok(
      Math.abs(getSpeed(noDrag) - 40) < 1e-12,
      `with Cd=0 and Crr=0, coasting speed must stay constant, got ${getSpeed(noDrag)}`,
    );
    assert.ok(getSpeed(withDrag) < getSpeed(noDrag));
  });

  it('quadratic drag opposes reverse motion', () => {
    let state = createState({
      speed_m_s: -30,
      params: { ...COAST_PARAMS, rolling_resistance: 0 },
    });
    for (let i = 0; i < 120; i += 1) {
      state = step(state, { throttle: 0, brake: 0 }, FIXED_DT_S);
    }
    assert.ok(getSpeed(state) > -30, 'drag must reduce reverse speed magnitude');
    assert.ok(getSpeed(state) < 0, 'drag alone must not reverse the velocity sign in 1 s from -30 m/s');
  });

  it('drive increases forward speed from rest', () => {
    let state = createState();
    state = step(state, { throttle: 1, brake: 0 }, FIXED_DT_S);
    assert.ok(getSpeed(state) > 0);
    assert.ok(state.position_m.x > 0);
  });
});
