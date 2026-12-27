import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIXED_DT_S,
  STANDARD_GRAVITY_M_S2,
  createState,
  step,
  getSpeed,
} from '../../src/physics/index.js';
import { almostEqual } from './helpers.js';

/**
 * Isolate Newton II: F = m a with drag, rolling resistance and friction
 * limit disabled or non-binding. Semi-implicit Euler then gives:
 *   v_n = a * n * dt
 *   x_n = a * dt^2 * n * (n + 1) / 2
 */
const MASS_KG = 800;
const DRIVE_N = 4000;
const TICKS = 120;
const DT = FIXED_DT_S;
const ACCEL = DRIVE_N / MASS_KG;

function frictionlessParams() {
  return {
    mass_kg: MASS_KG,
    drive_force_max_n: DRIVE_N,
    brake_force_max_n: 0,
    drag_coefficient: 0,
    frontal_area_m2: 0,
    rolling_resistance: 0,
    friction_coefficient: 100,
  };
}

describe('SI unit consistency', () => {
  it('uses standard gravity in m/s^2', () => {
    assert.equal(STANDARD_GRAVITY_M_S2, 9.80665);
  });

  it('converts newtons and kilograms into m/s and m under constant drive', () => {
    let state = createState({ params: frictionlessParams() });
    for (let i = 0; i < TICKS; i += 1) {
      state = step(state, { throttle: 1, brake: 0 }, DT);
    }

    const expectedSpeed = ACCEL * TICKS * DT;
    const expectedX = ACCEL * DT * DT * TICKS * (TICKS + 1) / 2;

    assert.ok(
      almostEqual(getSpeed(state), expectedSpeed, 1e-12),
      `speed ${getSpeed(state)} m/s != ${expectedSpeed} m/s`,
    );
    assert.ok(
      almostEqual(state.position_m.x, expectedX, 1e-12),
      `x ${state.position_m.x} m != ${expectedX} m`,
    );
    assert.ok(almostEqual(state.time_s, TICKS * DT, 1e-12));
    assert.equal(state.mass_kg, MASS_KG);
  });

  it('scales acceleration inversely with mass when force is unchanged', () => {
    const light = frictionlessParams();
    const heavy = { ...frictionlessParams(), mass_kg: MASS_KG * 2 };

    let a = createState({ params: light });
    let b = createState({ params: heavy });
    for (let i = 0; i < TICKS; i += 1) {
      a = step(a, { throttle: 1, brake: 0 }, DT);
      b = step(b, { throttle: 1, brake: 0 }, DT);
    }

    assert.ok(almostEqual(getSpeed(a), 2 * getSpeed(b), 1e-12));
  });

  it('caps longitudinal force with the provisional friction limit mu*m*g', () => {
    const mu = 0.5;
    const params = {
      ...frictionlessParams(),
      drive_force_max_n: 1e6,
      friction_coefficient: mu,
    };
    let state = createState({ params });
    state = step(state, { throttle: 1, brake: 0 }, DT);
    const expectedSpeed = mu * STANDARD_GRAVITY_M_S2 * DT;
    assert.ok(
      almostEqual(getSpeed(state), expectedSpeed, 1e-12),
      `friction-limited speed ${getSpeed(state)} != ${expectedSpeed}`,
    );
  });

  it('quadratic drag uses SI density, area and speed: 0.5*rho*Cd*A*v^2', () => {
    const rho = 1.225;
    const cd = 1.0;
    const area = 2.0;
    const mass = 1000;
    const v0 = 50;
    const params = {
      mass_kg: mass,
      drive_force_max_n: 0,
      brake_force_max_n: 0,
      drag_coefficient: cd,
      frontal_area_m2: area,
      air_density_kg_m3: rho,
      rolling_resistance: 0,
      friction_coefficient: 100,
    };
    const state = createState({ speed_m_s: v0, params });
    const next = step(state, { throttle: 0, brake: 0 }, DT);
    const dragN = 0.5 * rho * cd * area * v0 * v0;
    const expectedV = v0 - (dragN / mass) * DT;
    assert.ok(
      almostEqual(getSpeed(next), expectedV, 1e-12),
      `drag-integrated speed ${getSpeed(next)} != ${expectedV}`,
    );
  });
});
