# Spec: original minimal vertical slice

Status: authorized for implementation on 2026-12-27. Release remains blocked.

This spec covers the first original slice only: a browser page that can later host the sim, a fixed-step simulation boundary, and data provenance rules. It does not implement physics, UI, research records, or CI.

Technology named in `docs/agents/development-standards.md` is **proposed, not locked**. This slice prefers no new dependencies. Do not add Three.js, Vite, Rapier, or other packages for this slice.

## Problem

Phase 0 prepared research, skills, and checks. There is still no runtime seam that later physics, rendering, and data work can share. Without a published contract, independent slices will invent incompatible units, clocks, and data labels.

## Solution

Publish a small host-and-boundary design:

1. A static browser page that can later host the sim.
2. A physics module with a fixed-step API in SI units. Rendering does not own physics.
3. Research data that stays in `research/` and labels every value `measured`, `estimated`, or `unknown`.

The page remains usable when the physics module is absent on a given branch.

## Scope of this slice

In scope for later implementation by the owning slices:

- A browser host page (`index.html`, `src/ui/**`, `public/**`) that loads without a bundler.
- A physics module (`src/physics/**`) that advances state on a fixed physics tick.
- Provenance rules for any track or vehicle fact the sim later consumes.
- Clean degradation when physics is missing.

Out of scope for this slice:

- Playable race logic, AI, audio, multiplayer, or a full vehicle solver.
- Locking Three.js, WebGL2 art direction, Vite, or Rapier.
- Copying proprietary game code, assets, tracks, UI, or audio.
- Release, publishing, deployment, merge, or calling the security gate passed.
- Inventing survey geometry or labeling incomplete geometry accurate.

## Host page

The host page is a static document the browser can open. It may later contain a canvas, HUD, and input, but those belong to the UI slice.

Rules:

- Prefer browser-native HTML, CSS, and JavaScript ES modules.
- Do not require a bundler or a new package to load the page.
- The page may attempt to load the physics module. Absence is a supported state, not a crash.
- The page displays original content only. Placeholder geometry, if any, must be labeled incomplete or synthetic. It must not be labeled accurate.
- Visual scale and claymation art stay independent of physical scale. 1 world unit = 1 meter when world geometry is present.

## Fixed-step simulation boundary

Physics owns simulation time. Rendering observes state.

- Candidate physics tick: 120 Hz (`dt = 1/120` s). This rate is a candidate, not a locked constant. Tune later by stability and CPU measurement.
- The physics module exports a fixed-step API. Callers pass elapsed real time; the module decides how many ticks to run. The accepted exports and field names are in `docs/spec/team-interfaces.md`.
- Units at the boundary: meters, seconds, kilograms, radians, newtons.
- Rendering interpolates observed state. Rendering must not integrate vehicle motion or mutate physics internals.
- If frame time is long, the host bounds the number of physics ticks per frame and records that the budget was exceeded. The sim must not spiral.
- Deterministic replay is a later goal. Do not claim cross-device exact determinism without tests.

The public surface is defined in `docs/spec/team-interfaces.md`.

## Data provenance

Research facts stay in `research/`. Runtime code may later read reviewed records; it must not invent missing survey values.

Every consumed fact keeps:

- source URL or document identity, access date, license, and attribution
- `kind`: `measured`, `estimated`, or `unknown`
- SI unit, and uncertainty or `unknown`
- CRS and datum when the value is a coordinate or elevation

Rules:

- `measured`, `estimated`, and `unknown` are never interchangeable.
- Incomplete geometry must not be labeled accurate.
- Conflicting sources stay separate records. Do not average them in silence.
- A synthetic fixture used for tests must be labeled synthetic or estimated, never measured survey data.

## Acceptance for the architecture slice

This architecture slice is done when:

- this spec, the team contract, and the ADRs below exist
- `README.md` states that minimal-slice development has started and that release is still blocked by the security gate
- `AGENTS.md` records that original minimal-slice implementation is authorized and that release remains blocked

Later implementation slices must still meet their own tests. This spec does not claim those tests exist yet.

## Related decisions

- [ADR 0001](../adr/0001-authorize-minimal-slice.md)
- [ADR 0002](../adr/0002-native-browser-host-no-new-deps.md)
- [ADR 0003](../adr/0003-fixed-step-physics-boundary.md)
- [Team interfaces](team-interfaces.md)
