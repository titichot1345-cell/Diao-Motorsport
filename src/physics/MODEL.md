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

### 6DOF tuning notes (estimated)

- Rest ride height includes static spring sag `m g / (4 k)` so the chassis is not kinematically pulled back to the unloaded pose.
- Quasi-static load transfer uses CG height, wheelbase, and track width (`loads.ts`). This is a playable approximation, not a correlated multibody model.
- Downforce is split by estimated aero balance.
- Surface tables in `src/track/surface.ts` scale peak grip, slip stiffness, rolling resistance, and damper response for asphalt, gravel, dirt, snow, ice, wet water film, and mixed rally patches.
- Mixed rally stages (`surfaceProfile: "mixed"`) use a deterministic estimated patch map; they are not surveyed surface logs.
- Roll/pitch/yaw rates are clamped for 120 Hz stability on kerbs, camber, and standing starts.
- AI skill tiers use pace scales 0.60–1.20 matching 60–120% skill. AI remains a kinematic line follower, not a second 6DOF solver.

### Clock and units

- Fixed tick: 120 Hz
- SI units: m, s, kg, rad, N
- Heading `0` rad points along `+x`. Positive heading is counter-clockwise.

### Forces

- Automatic 6-speed gearbox with an estimated torque curve
- Longitudinal drive and brake, quadratic drag, rolling resistance
- Bicycle-model slip angles and linear cornering stiffness, clipped to a surface-dependent friction circle
- Surface grip, slip stiffness, rolling resistance, and damping: asphalt, concrete, kerb, gravel, dirt, grass, snow, ice, plus wet water film
- Barrier response projects the car back inside the track envelope and damps outward velocity

### Limits

The 6DOF solver uses estimated spring-damper contacts, quasi-static load transfer, and a lite combined-slip tyre. It is not a Pacejka or homologation model. A light ride-height constraint keeps the chassis near static sag at 120 Hz. Parameters remain estimated or estimated-fictional.

## Phase 3 realism layer

Original estimated models, inspired only by public endurance-racing behaviour:

- `tires.ts` — four independent corners, compounds `slick|intermediate|wet` plus legacy slick-family `soft|medium|hard`, temperature °C, wear 0–100%, grip multiplier
- `energy.ts` — fuel kg/L, live mass, Virtual Energy stint budget, hybrid ERS maps `off|build|balanced|attack`, brake regen, limp on empty fuel or VE
- `aero.ts` — `0.5 * rho * CdA * v^2` drag and `0.5 * rho * ClA * v^2` downforce split by estimated aero balance
- `environment.ts` — weather `clear|overcast|light_rain|heavy_rain` with track wetness 0–1, optional dynamic rain, time-of-day clock
- `realroad.ts` — rubber 0–1 and water depth mm along the lap, surface grip multiplier

These numbers are labelled estimated. They are not correlated to a real tyre, hybrid system, or weather model.
