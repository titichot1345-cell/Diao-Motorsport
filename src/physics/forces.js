/**
 * Longitudinal force laws for the provisional point-mass slice.
 *
 * Drive and brake are requested as forces then clipped by a Coulomb bound.
 * Aerodynamic drag is applied to the body and is not clipped by that bound.
 */

import { STANDARD_GRAVITY_M_S2 } from './params.js';

export function clampUnit(value) {
  if (!Number.isFinite(value)) {
    return 0;
  }
  if (value <= 0) {
    return 0;
  }
  if (value >= 1) {
    return 1;
  }
  return value;
}

export function signOrZero(value) {
  if (value > 0) {
    return 1;
  }
  if (value < 0) {
    return -1;
  }
  return 0;
}

/**
 * Quadratic drag opposing velocity:
 *   F_d = -0.5 * rho * Cd * A * v * |v|
 */
export function dragForceN(speed_m_s, params) {
  return (
    -0.5 *
    params.air_density_kg_m3 *
    params.drag_coefficient *
    params.frontal_area_m2 *
    speed_m_s *
    Math.abs(speed_m_s)
  );
}

export function rollingResistanceN(speed_m_s, params) {
  const direction = signOrZero(speed_m_s);
  if (direction === 0) {
    return 0;
  }
  return -direction * params.rolling_resistance * params.mass_kg * STANDARD_GRAVITY_M_S2;
}

export function frictionLimitN(params) {
  return params.friction_coefficient * params.mass_kg * STANDARD_GRAVITY_M_S2;
}

/**
 * Requested longitudinal contact force before the friction clip.
 * Drive acts along +heading. Brake opposes current velocity and does not
 * reverse the vehicle by itself.
 */
export function requestedContactForceN(speed_m_s, input, params) {
  const throttle = clampUnit(input?.throttle);
  const brake = clampUnit(input?.brake);
  const driveN = throttle * params.drive_force_max_n;
  let brakeN = 0;
  const direction = signOrZero(speed_m_s);
  if (direction !== 0) {
    brakeN = -direction * brake * params.brake_force_max_n;
  }
  return driveN + brakeN;
}

export function clipContactForceN(forceN, params) {
  const limit = frictionLimitN(params);
  if (forceN > limit) {
    return limit;
  }
  if (forceN < -limit) {
    return -limit;
  }
  return forceN;
}

export function longitudinalForcesN(speed_m_s, input, params) {
  const contactRequestN = requestedContactForceN(speed_m_s, input, params);
  const contactN = clipContactForceN(contactRequestN, params);
  const dragN = dragForceN(speed_m_s, params);
  const rollingN = rollingResistanceN(speed_m_s, params);
  return {
    contact_n: contactN,
    drag_n: dragN,
    rolling_n: rollingN,
    net_n: contactN + dragN + rollingN,
  };
}
