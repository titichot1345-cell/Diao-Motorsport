# Team interfaces — original minimal vertical slice

These contracts keep independent slices compatible. Stay inside the owning paths. English identifiers and SI units only.

Base branch for this work: `phase-0/preparation`. `main` currently holds only a README.

Release, publishing, deployment, merging, and calling the security gate passed remain forbidden. `docs/agents/security-status.md` currently says security review is blocked.

## Ownership

| Slice | Owns | Must not edit |
|---|---|---|
| Architecture | `docs/adr/**`, `docs/spec/**`, `README.md`, `AGENTS.md` | physics, UI, research records, toolchain |
| Research | `research/**` | physics, UI, toolchain, architecture docs |
| Physics | `src/physics/**`, `tests/physics/**` | UI, research records, package scripts, CI |
| UI | `src/ui/**`, `public/**`, `tests/ui/**`, `index.html` | physics internals, research records, package scripts, CI |
| Toolchain | `package.json`, `package-lock.json`, `.github/**`, `scripts/**`, `evidence/**`, `tests/**` except slice-owned test dirs above, `.ci/**`, `.tools/**`, `requirements.txt` | physics and UI implementation |

If a needed file sits outside your paths, describe the required change in your report. Do not take another slice's files.

`tests/physics/**` and `tests/ui/**` are implemented by those slices. The toolchain slice owns the test runner, package scripts, and CI that execute them.

Architecture aligned `docs/agents/skill-workflow.md` and `docs/agents/development-standards.md` with the 2026-12-27 authorization. Those two files stay policy docs; later wording changes still need an explicit assignment.

## Shared units and time

- Length: meter (`m`). 1 world unit = 1 meter.
- Time: second (`s`).
- Mass: kilogram (`kg`).
- Angle: radian (`rad`).
- Force: newton (`N`).
- Physics tick: fixed simulation increment, independent of rendering FPS.
- Candidate step: 120 Hz. Proposed, not locked.
- Public physics field names use SI suffixes with underscores: `time_s`, `speed_m_s`, `heading_rad`, `position_m`, `mass_kg`.

## Physics module

Path: `src/physics/`. Entry: `src/physics/index.js` as a browser-native ES module.

The implemented API on `cursor/physics-minimal-slice-fbc0` is accepted. It keeps a fixed-step SI boundary and can support the UI contract. Rendering must not own physics.

Required exports:

```js
export const PHYSICS_HZ = 120; // candidate, not locked
export const FIXED_DT_S = 1 / PHYSICS_HZ;
export const MAX_SUBSTEPS = 16;
export const UNITS = { length: 'm', time: 's', mass: 'kg', angle: 'rad', force: 'N', speed: 'm/s' };

export function createState(options) {}
export function step(state, input, dt) {}
export function getSpeed(state) {}
export function getReadout(state) {}
```

The module may also re-export `DEFAULT_PARAMS`, `PARAM_PROVENANCE`, and `STANDARD_GRAVITY_M_S2`. `integrateTick` may exist for physics tests. UI callers use `createState`, `step`, `getSpeed`, and `getReadout`.

Contract:

- `createState(options)` returns a plain SI state. Optional fields: `speed_m_s`, `heading_rad`, `position_m` (`{x, y}` in meters), `mass_kg`, and `params`. Defaults are at rest. Default vehicle numbers are estimated placeholders, not measured survey or manufacturer data.
- `step(state, input, dt)` accepts caller time `dt` in seconds, accumulates it, and integrates only in `FIXED_DT_S` ticks. It returns a new state and does not mutate the previous one. `dt` must be finite and `>= 0`.
- At most `MAX_SUBSTEPS` ticks run in one `step` call. Extra whole ticks are dropped. The returned state records `dropped_time_s` and `step_budget_exceeded`.
- `input.throttle` and `input.brake` are dimensionless values in `[0, 1]`. This slice has no steer model. Heading stays at the `createState` value. World heading `0` rad points along `+x`. Positive heading is counter-clockwise.
- `getSpeed(state)` returns `speed_m_s` in m/s.
- `getReadout(state)` returns a plain snapshot with `time_s`, `tick`, `speed_m_s`, `heading_rad`, `position_m`, and `mass_kg`.
- The live state also carries `accumulator_s`, `dropped_time_s`, `step_budget_exceeded`, and `params`. UI drawing uses `getReadout` or those SI fields. UI must not write them.
- The module does not read the DOM, `requestAnimationFrame`, or wall-clock time except through the `dt` argument.
- The module does not import UI, research scrapers, or Python tooling.
- Internal integrator details stay private except for the documented exports. Tests call the exported functions.

The earlier draft names `createSimulation`, `stepSimulation`, and `readState` are withdrawn. Do not implement both APIs.

## UI and host page

Paths: `index.html`, `src/ui/**`, `public/**`.

- The UI may call the physics API if `src/physics/index.js` is present.
- Load physics with a dynamic `import()` (or equivalent feature detection). A missing module, failed load, or missing `createState` / `step` / `getReadout` export must degrade cleanly: the page still opens, shows that physics is unavailable, and does not throw an uncaught error.
- The UI owns the render loop. It keeps the current physics state, calls `step(state, input, frameDtS)` with elapsed real time, reads `getReadout`, interpolates the last two readouts for drawing, and may show `getSpeed`.
- The UI must not integrate vehicle pose, invent tire forces, or write physics internals.
- If `step_budget_exceeded` is true, keep the page responsive and surface that the sim fell behind.
- Input mapping stays in the UI. The physics module receives already-normalized `throttle` and `brake`. Steer may be collected by the UI; this physics slice does not consume it.
- Original visuals only. Do not copy proprietary HUD, tracks, or audio.
- If track or vehicle facts are shown, display the provenance label. Incomplete geometry must not be labeled accurate. Default physics parameters are estimated.

## Research data

Path: `research/**`.

- Research data stays in `research/`. Do not copy records into UI or physics as unlabeled constants.
- Every record labels `kind` as `measured`, `estimated`, or `unknown`.
- `unknown` values stay `null`. Do not fill them with guesses and keep a measured label.
- Incomplete geometry must not be labeled accurate.
- Keep source, license, attribution, method, unit, uncertainty, and confidence with the value.
- Runtime slices may later consume reviewed records. Until a record is reviewed, treat it as pending evidence, not as a locked sim parameter.
- Do not copy proprietary game files, extracted level geometry, or unlicensed datasets into `research/`.

## Toolchain

The toolchain slice owns package scripts and CI.

- Other slices do not edit `package.json`, lockfiles, `.github/**`, or `scripts/**`.
- New test commands, browser runners, or dependency changes go through the toolchain slice.
- Prefer no new dependencies for this slice. Any later package needs a concrete need, license check, reviewed lock, and fresh security audit.
- `npm test` currently expects `.venv`. Restore the documented environment before treating a missing interpreter as a product failure.
- `tests/test_toolchain.py` still asserts the old AGENTS.md sentence `Do not create or change playable game code`. Toolchain owns that test and should update it to the authorized-slice wording.
- `npm run release:check` and security audits remain release gates. A blocked or incomplete scan is not a pass.
- Do not add Three.js, Vite, or other runtime packages as part of this contract.

## Integration order

1. Architecture publishes this contract.
2. Physics lands `src/physics/` against the accepted API above.
3. UI lands the host page, calls the accepted API when present, and degrades if physics is absent.
4. Research continues to fill `research/` with labeled facts.
5. Toolchain wires scripts and CI after the files exist.

A slice may land before its neighbours. Absence of a neighbour is a degraded but valid state.
