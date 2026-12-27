/** Shared helpers for physics unit tests. SI units only. */

export function almostEqual(actual, expected, absTol, relTol = 0) {
  const diff = Math.abs(actual - expected);
  const scale = Math.max(Math.abs(actual), Math.abs(expected));
  return diff <= absTol + relTol * scale;
}

export function runForTicks(physics, state, input, ticks, dt) {
  let next = state;
  for (let i = 0; i < ticks; i += 1) {
    next = physics.step(next, input, dt);
  }
  return next;
}

export function clonePlain(value) {
  return JSON.parse(JSON.stringify(value));
}
