/**
 * Provisional point-mass parameters.
 *
 * None of these values are measured on a real vehicle. They exist so the
 * first physics slice can run. Do not treat them as correlated to any car.
 *
 * Status labels follow GLOSSARY.md: measured / estimated / unknown.
 */

export const STANDARD_GRAVITY_M_S2 = 9.80665;

export const UNITS = Object.freeze({
  length: 'm',
  time: 's',
  mass: 'kg',
  angle: 'rad',
  force: 'N',
  speed: 'm/s',
});

/** Candidate physics tick from the engineering standards. */
export const PHYSICS_HZ = 120;
export const FIXED_DT_S = 1 / PHYSICS_HZ;

/**
 * Maximum fixed ticks consumed in one `step` call.
 * At 120 Hz this is 16/120 s ≈ 0.133 s of simulated time.
 * Extra whole ticks are dropped so a slow caller cannot spiral.
 */
export const MAX_SUBSTEPS = 16;

export const DEFAULT_PARAMS = Object.freeze({
  mass_kg: 800,
  friction_coefficient: 1.0,
  drag_coefficient: 0.8,
  frontal_area_m2: 1.5,
  air_density_kg_m3: 1.225,
  drive_force_max_n: 6000,
  brake_force_max_n: 12000,
  rolling_resistance: 0.015,
});

/**
 * Provenance for DEFAULT_PARAMS and environment constants.
 * `standard_gravity_m_s2` is the conventional standard value, not a local measurement.
 */
export const PARAM_PROVENANCE = Object.freeze({
  mass_kg: {
    status: 'estimated',
    unit: 'kg',
    note: 'Placeholder point mass for the first slice; not a measured vehicle mass.',
  },
  friction_coefficient: {
    status: 'estimated',
    unit: '1',
    note: 'Provisional Coulomb limit mu; not a tire model and not measured.',
  },
  drag_coefficient: {
    status: 'estimated',
    unit: '1',
    note: 'Placeholder Cd for a bluff racing-like body; not wind-tunnel data.',
  },
  frontal_area_m2: {
    status: 'estimated',
    unit: 'm^2',
    note: 'Placeholder frontal area; not measured.',
  },
  air_density_kg_m3: {
    status: 'estimated',
    unit: 'kg/m^3',
    note: 'ISA sea-level 15 C reference density used as a generic-day estimate.',
  },
  drive_force_max_n: {
    status: 'estimated',
    unit: 'N',
    note: 'Placeholder peak drive force at the contact patch; no drivetrain map.',
  },
  brake_force_max_n: {
    status: 'estimated',
    unit: 'N',
    note: 'Placeholder peak brake force; no brake bias, ABS, or temperature model.',
  },
  rolling_resistance: {
    status: 'estimated',
    unit: '1',
    note: 'Placeholder Crr; not measured.',
  },
  standard_gravity_m_s2: {
    status: 'estimated',
    unit: 'm/s^2',
    note: 'Conventional standard gravity 9.80665 m/s^2; local g is unknown here.',
  },
});

const PARAM_KEYS = Object.keys(DEFAULT_PARAMS);

export function resolveParams(overrides = {}) {
  const params = { ...DEFAULT_PARAMS };
  if (overrides == null || typeof overrides !== 'object') {
    return params;
  }
  for (const key of PARAM_KEYS) {
    if (Object.prototype.hasOwnProperty.call(overrides, key) && overrides[key] != null) {
      const value = Number(overrides[key]);
      if (!Number.isFinite(value)) {
        throw new RangeError(`physics param ${key} must be a finite number`);
      }
      params[key] = value;
    }
  }
  if (!(params.mass_kg > 0)) {
    throw new RangeError('mass_kg must be > 0');
  }
  if (params.friction_coefficient < 0) {
    throw new RangeError('friction_coefficient must be >= 0');
  }
  if (params.drag_coefficient < 0 || params.frontal_area_m2 < 0 || params.air_density_kg_m3 < 0) {
    throw new RangeError('drag parameters must be >= 0');
  }
  if (params.drive_force_max_n < 0 || params.brake_force_max_n < 0) {
    throw new RangeError('drive and brake force limits must be >= 0');
  }
  if (params.rolling_resistance < 0) {
    throw new RangeError('rolling_resistance must be >= 0');
  }
  return params;
}
