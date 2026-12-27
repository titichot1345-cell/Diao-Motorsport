# Diao-Motorsport

Phase 1 playable browser prototype. Drive an original claymation-style car around a **synthetic** closed circuit.

This layout is estimated prototype geometry. It is not a surveyed real circuit and is not labelled accurate. Vehicle numbers are estimated.

## Run

```sh
npm install
npm run dev
npm test
npm run build
npm run preview
```

`dev` and `preview` bind to `0.0.0.0` and use `PORT` when it is set (`5173` / `4173` otherwise). The production build writes to `dist/` with relative asset paths.

Desktop: WASD or arrows, Space handbrake, R reset, C camera. Mobile: on-screen steer, pedals, camera, and reset.

## Architecture

- `src/core` — SI helpers and 120 Hz fixed timestep with bounded substeps
- `src/input` — keyboard and touch
- `src/track` — metric centreline, surfaces, barriers, checkpoints
- `src/physics` — planar vehicle solver
- `src/race` — laps and timing
- `src/render` — Three.js WebGL2 claymation view
- `src/ui` — HUD

Physics owns simulation time. Rendering interpolates observed state.
