/**
 * Minimal fixed-step vehicle physics for the first original vertical slice.
 *
 * Model: planar point mass, longitudinal drive/brake, quadratic drag,
 * provisional Coulomb friction limit. Independent of rendering and frame rate.
 *
 * This is not a correlated vehicle model. Default parameters are estimated.
 */

import {
  DEFAULT_PARAMS,
  FIXED_DT_S,
  MAX_SUBSTEPS,
  PARAM_PROVENANCE,
  PHYSICS_HZ,
  STANDARD_GRAVITY_M_S2,
  UNITS,
  resolveParams,
} from './params.js';
import { longitudinalForcesN, signOrZero } from './forces.js';

export {
  DEFAULT_PARAMS,
  FIXED_DT_S,
  MAX_SUBSTEPS,
  PARAM_PROVENANCE,
  PHYSICS_HZ,
  STANDARD_GRAVITY_M_S2,
  UNITS,
};

function finiteOr(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function copyParams(params) {
  return { ...params };
}

function copyState(state) {
  return {
    time_s: state.time_s,
    tick: state.tick,
    position_m: { x: state.position_m.x, y: state.position_m.y },
    heading_rad: state.heading_rad,
    speed_m_s: state.speed_m_s,
    mass_kg: state.mass_kg,
    accumulator_s: state.accumulator_s,
    dropped_time_s: state.dropped_time_s,
    step_budget_exceeded: state.step_budget_exceeded,
    params: copyParams(state.params),
  };
}

/**
 * @param {object} [options]
 * @param {number} [options.speed_m_s]
 * @param {number} [options.heading_rad]
 * @param {{x:number,y:number}} [options.position_m]
 * @param {object} [options.params]
 * @returns {object} SI state at rest unless overridden
 */
export function createState(options = {}) {
  const params = resolveParams({
    ...(options.params ?? {}),
    ...(options.mass_kg != null ? { mass_kg: options.mass_kg } : {}),
  });
  const position = options.position_m ?? {};
  return {
    time_s: 0,
    tick: 0,
    position_m: {
      x: finiteOr(position.x, 0),
      y: finiteOr(position.y, 0),
    },
    heading_rad: finiteOr(options.heading_rad, 0),
    speed_m_s: finiteOr(options.speed_m_s, 0),
    mass_kg: params.mass_kg,
    accumulator_s: 0,
    dropped_time_s: 0,
    step_budget_exceeded: false,
    params,
  };
}

export function getSpeed(state) {
  return state.speed_m_s;
}

export function getReadout(state) {
  return {
    time_s: state.time_s,
    tick: state.tick,
    speed_m_s: state.speed_m_s,
    heading_rad: state.heading_rad,
    position_m: { x: state.position_m.x, y: state.position_m.y },
    mass_kg: state.mass_kg,
  };
}

/**
 * Semi-implicit Euler tick at FIXED_DT_S:
 *   a = F_net / m
 *   v := v + a * dt
 *   x := x + v_new * dt
 *
 * Resistive forces may stop the mass; they do not reverse it in one tick.
 */
export function integrateTick(state, input) {
  const next = copyState(state);
  const params = next.params;
  const speed = next.speed_m_s;
  const forces = longitudinalForcesN(speed, input, params);
  const accel = forces.net_n / params.mass_kg;
  let nextSpeed = speed + accel * FIXED_DT_S;

  const throttle = Number(input?.throttle) || 0;
  const driveRequested = throttle > 0;
  if (!driveRequested && signOrZero(speed) !== 0 && signOrZero(nextSpeed) !== signOrZero(speed)) {
    nextSpeed = 0;
  }
  if (!driveRequested && speed === 0) {
    nextSpeed = 0;
  }

  next.speed_m_s = nextSpeed;
  next.position_m.x += nextSpeed * Math.cos(next.heading_rad) * FIXED_DT_S;
  next.position_m.y += nextSpeed * Math.sin(next.heading_rad) * FIXED_DT_S;
  next.tick += 1;
  next.time_s = next.tick * FIXED_DT_S;
  next.mass_kg = params.mass_kg;
  return next;
}

/**
 * Advance the simulation by caller dt seconds using a 120 Hz accumulator.
 * `state` is not mutated. Same state + input + dt always yields the same result.
 *
 * @param {object} state
 * @param {{throttle?: number, brake?: number}} input
 * @param {number} dt seconds
 */
export function step(state, input, dt) {
  if (!Number.isFinite(dt) || dt < 0) {
    throw new RangeError('dt must be a finite number of seconds >= 0');
  }

  let next = copyState(state);
  next.accumulator_s += dt;
  next.step_budget_exceeded = false;

  let substeps = 0;
  while (next.accumulator_s + 1e-15 >= FIXED_DT_S && substeps < MAX_SUBSTEPS) {
    next = integrateTick(next, input);
    next.accumulator_s = stateAccumulatorAfterTick(next.accumulator_s);
    substeps += 1;
  }

  if (next.accumulator_s + 1e-15 >= FIXED_DT_S) {
    const extraTicks = Math.floor((next.accumulator_s + 1e-15) / FIXED_DT_S);
    const dropped = extraTicks * FIXED_DT_S;
    next.accumulator_s -= dropped;
    next.dropped_time_s += dropped;
    next.step_budget_exceeded = extraTicks > 0;
  }

  if (next.accumulator_s < 0) {
    next.accumulator_s = 0;
  }
  return next;
}

function stateAccumulatorAfterTick(accumulator_s) {
  return accumulator_s - FIXED_DT_S;
}
