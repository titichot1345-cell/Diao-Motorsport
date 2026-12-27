# Physics owns a fixed-step SI boundary; rendering observes state

Vehicle motion advances only inside the physics module, on a fixed physics tick, using meters, seconds, kilograms, radians, and newtons. The candidate rate is 120 Hz. Rendering interpolates snapshots from `getReadout` and does not integrate pose.

The accepted public API is `createState`, `step(state, input, dt)`, `getSpeed`, and `getReadout`, as implemented on the physics slice. Callers pass elapsed seconds; the module runs whole 120 Hz ticks and drops extra ticks when the substep budget is exceeded. Draft names `createSimulation`, `stepSimulation`, and `readState` are withdrawn so UI and physics share one surface.

A render-owned clock would couple handling to frame rate and make independent UI and physics work diverge. The 120 Hz figure stays a candidate until stability and CPU measurements exist. Field names and the UI call pattern are listed in `docs/spec/team-interfaces.md`.
