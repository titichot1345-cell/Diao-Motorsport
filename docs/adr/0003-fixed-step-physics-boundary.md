# Physics owns a fixed-step SI boundary; rendering observes state

Vehicle motion advances only inside the physics module, on a fixed physics tick, using meters, seconds, kilograms, radians, and newtons. The candidate rate is 120 Hz. Rendering interpolates snapshots from `readState` and does not integrate pose.

A render-owned clock would couple handling to frame rate and make independent UI and physics work diverge. The 120 Hz figure stays a candidate until stability and CPU measurements exist. The public exports are listed in `docs/spec/team-interfaces.md`.
