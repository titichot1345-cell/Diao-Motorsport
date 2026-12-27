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

## Shared units and time

- Length: meter (`m`). 1 world unit = 1 meter.
- Time: second (`s`).
- Mass: kilogram (`kg`).
- Angle: radian (`rad`).
- Force: newton (`N`).
- Physics tick: fixed simulation increment, independent of rendering FPS.
- Candidate step: 120 Hz. Proposed, not locked.

## Physics module

Path: `src/physics/`. Entry: `src/physics/index.js` as a browser-native ES module.

The module exports a fixed-step API. Rendering must not own physics.

Required exports:

```js
export const PHYSICS_API_VERSION = 1;
export const CANDIDATE_STEP_HZ = 120; // candidate, not locked
export const CANDIDATE_DT_S = 1 / CANDIDATE_STEP_HZ;

export function createSimulation(config) {}
export function stepSimulation(sim, input, dtS) {}
export function readState(sim) {}
```

Contract:

- `createSimulation(config)` returns an opaque simulation handle. `config` may include a seed and documented vehicle or track parameters. Unknown fields are ignored or rejected with a clear error; they are not silently reinterpreted.
- `stepSimulation(sim, input, dtS)` advances the sim by one physics tick of `dtS` seconds. Callers must pass a positive finite `dtS`. The candidate value is `CANDIDATE_DT_S`.
- `input` uses SI or documented dimensionless ranges: `throttle` in `[0, 1]`, `brake` in `[0, 1]`, `steerRad` in radians. The physics slice documents the yaw sign convention next to the export.
- `readState(sim)` returns a plain snapshot. Required numeric fields use SI units, including at least `timeS`, position in meters, and orientation in radians. Extra fields are allowed if named with SI suffixes where a unit applies (`speedMps`, `yawRad`).
- The module does not read the DOM, `requestAnimationFrame`, or wall-clock time except through the `dtS` argument.
- The module does not import UI, research scrapers, or Python tooling.
- Internal integrator details stay private. Tests call the exported functions.

If the physics slice needs a different export list, it must keep a fixed-step SI boundary and record the change in its own report so architecture can revise this contract.

## UI and host page

Paths: `index.html`, `src/ui/**`, `public/**`.

- The UI may call the physics API if `src/physics/index.js` is present.
- Load physics with a dynamic `import()` (or equivalent feature detection). A missing module, failed load, or missing export must degrade cleanly: the page still opens, shows that physics is unavailable, and does not throw an uncaught error.
- The UI owns the render loop. It may accumulate real frame time, request whole physics ticks, interpolate the last two `readState` snapshots, and draw.
- The UI must not integrate vehicle pose, invent tire forces, or write physics internals.
- Bound the number of physics ticks per frame. If the budget is exceeded, keep the page responsive and surface that the sim fell behind.
- Input mapping stays in the UI. The physics module receives already-normalized `input`.
- Original visuals only. Do not copy proprietary HUD, tracks, or audio.
- If track or vehicle facts are shown, display the provenance label. Incomplete geometry must not be labeled accurate.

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
- `npm run release:check` and security audits remain release gates. A blocked or incomplete scan is not a pass.
- Do not add Three.js, Vite, or other runtime packages as part of this contract.

## Integration order

1. Architecture publishes this contract (this change).
2. Physics can land `src/physics/` against the API above.
3. UI can land the host page and degrade if physics is absent.
4. Research continues to fill `research/` with labeled facts.
5. Toolchain wires scripts and CI after the files exist.

A slice may land before its neighbours. Absence of a neighbour is a degraded but valid state.
