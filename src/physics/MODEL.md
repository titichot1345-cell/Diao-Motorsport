# Physics model notes

This folder holds two related original solvers. Neither is correlated to a real car, and neither uses proprietary game physics, code, or parameter files.

## Phase 0 minimal slice (`index.js`)

Point-mass first slice used by `tests/physics/*.test.js`.

### Candidate tick

- Fixed physics rate: **120 Hz** (`PHYSICS_HZ`)
- Fixed step: `FIXED_DT_S = 1/120` s
- `step(state, input, dt)` accumulates caller time and integrates only in 120 Hz ticks
- At most `MAX_SUBSTEPS = 16` ticks run in one call; extra whole ticks are dropped and recorded on `dropped_time_s`

### Units

meters, seconds, kilograms, radians, newtons. Speed readout is m/s.

World heading `0` rad points along `+x`. Positive heading is counter-clockwise.

### Equations

Point mass on a flat, level plane. Heading is constant in this slice.

1. Newton II: `a = F_net / m`
2. Quadratic drag: `F_d = -0.5 * rho * Cd * A * v * |v|`
3. Rolling resistance: `F_rr = -sign(v) * Crr * m * g` when `v ≠ 0`
4. Drive request: `F_drive = throttle * F_drive_max` with throttle in `[0, 1]`
5. Brake request: `F_brake = -sign(v) * brake * F_brake_max` with brake in `[0, 1]`
6. Provisional friction clip: `|F_contact| ≤ mu * m * g`
7. `F_net = F_contact + F_d + F_rr`

Integrator: semi-implicit Euler at 120 Hz.

Standard gravity is the conventional `9.80665 m/s²`.

### Assumptions

- Point mass; no yaw inertia, load transfer, suspension, or combined slip
- Flat ground: grade = 0, banking = 0
- No steer model; heading stays at the value given to `createState`
- Coulomb `mu` is a provisional friction cap, **not** a tire model
- No downforce, ABS, traction control, gearbox, or engine map
- Brakes and resistive forces may bring speed to 0; they do not reverse the mass
- Drive is forward-only in this slice

### Parameter status

Every default vehicle/environment number in `DEFAULT_PARAMS` is **estimated**. See `PARAM_PROVENANCE`. Local air density, local `g`, and any real-car values are **unknown**.

### API

- `createState(options?)`
- `step(state, input, dt)` — returns a new state; does not mutate the previous one
- `getSpeed(state)` — m/s
- `getReadout(state)` — time, pose, speed

## 6DOF playable solver (`vehicle.ts`)

The browser game uses a 6DOF rigid-body chassis: world position, quaternion orientation, surge/sway/heave, roll/pitch/yaw, four-corner suspension, combined-slip tyres, class presets, and auto/manual gears including reverse and neutral. Parameters in `params.ts` and `classProfiles.ts` are **estimated**. Fixed tick remains 120 Hz.

### Clock and units

- Fixed tick: 120 Hz
- SI units: m, s, kg, rad, N
- Heading `0` rad points along `+x`. Positive heading is counter-clockwise.

### Forces

- Automatic 6-speed gearbox with an estimated torque curve
- Longitudinal drive and brake, quadratic drag, rolling resistance
- Bicycle-model slip angles and linear cornering stiffness, clipped to a surface-dependent friction circle
- Surface grip: asphalt, kerb, grass
- Barrier response projects the car back inside the track envelope and damps outward velocity

### Limits

No suspension, tyre temperature, or ABS. Combined slip is a friction-circle clip, not a full Pacejka model. Phase 2 adds estimated downforce as extra vertical load and per-car tyre grip. Parameters remain estimated or estimated-fictional; they are not correlated homologation values.

## Phase 3 realism layer

Original estimated models, inspired only by public endurance-racing behaviour:

- `tires.ts` — four independent corners, compounds `soft|medium|hard|wet`, temperature °C, wear 0–100%, grip multiplier
- `energy.ts` — fuel kg/L, live mass, Virtual Energy stint budget, hybrid ERS maps `off|build|balanced|attack`, brake regen, limp on empty fuel or VE
- `aero.ts` — `0.5 * rho * CdA * v^2` drag and `0.5 * rho * ClA * v^2` downforce split by estimated aero balance
- `environment.ts` — weather `dry|damp|rain|storm`, optional dynamic rain, time-of-day clock
- `realroad.ts` — rubber 0–1 and water depth mm along the lap, surface grip multiplier

These numbers are labelled estimated. They are not correlated to a real tyre, hybrid system, or weather model.
