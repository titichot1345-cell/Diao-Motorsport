import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PHYSICS_HZ,
  FIXED_DT_S,
  UNITS,
  createState,
  step,
  getSpeed,
} from '../../src/physics/index.js';

describe('physics public API', () => {
  it('exports a 120 Hz candidate step and SI unit labels', () => {
    assert.equal(PHYSICS_HZ, 120);
    assert.equal(FIXED_DT_S, 1 / 120);
    assert.deepEqual(UNITS, {
      length: 'm',
      time: 's',
      mass: 'kg',
      angle: 'rad',
      force: 'N',
      speed: 'm/s',
    });
  });

  it('createState returns a rest state with SI fields the UI can read', () => {
    const state = createState();
    assert.equal(state.time_s, 0);
    assert.equal(state.speed_m_s, 0);
    assert.equal(getSpeed(state), 0);
    assert.equal(state.heading_rad, 0);
    assert.equal(state.position_m.x, 0);
    assert.equal(state.position_m.y, 0);
    assert.equal(typeof state.mass_kg, 'number');
    assert.ok(state.mass_kg > 0);
  });

  it('step does not mutate the previous state', () => {
    const state = createState({ speed_m_s: 10 });
    const before = JSON.stringify(state);
    const next = step(state, { throttle: 1, brake: 0 }, FIXED_DT_S);
    assert.equal(JSON.stringify(state), before);
    assert.notEqual(next, state);
    assert.ok(next.time_s > state.time_s);
  });

  it('is deterministic for the same inputs', () => {
    const input = { throttle: 0.7, brake: 0 };
    let a = createState();
    let b = createState();
    for (let i = 0; i < 50; i += 1) {
      a = step(a, input, FIXED_DT_S);
      b = step(b, input, FIXED_DT_S);
    }
    assert.deepEqual(a, b);
  });
});
