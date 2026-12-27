# Diao-Motorsport

Phase 2 playable browser prototype. Pick a circuit and car in the garage, then drive an original claymation-style vehicle around an estimated metric layout.

Track geometry and vehicle numbers are estimated. Real-circuit approximations are not surveyed and are not labelled accurate. Buriram uses original estimated geometry scaled to the published 4554 m lap.

## Run

```sh
npm install
npm run dev
npm test
npm run build
npm run preview
```

`dev` and `preview` bind to `0.0.0.0` and use `PORT` when it is set (`5173` / `4173` otherwise). The production build writes to `dist/` with relative asset paths.

Desktop: WASD or arrows, Space handbrake, R reset, C camera, G or Esc garage. Mobile: on-screen steer, pedals, camera, reset, and garage.

## Architecture

- `src/core` — SI helpers and 120 Hz fixed timestep with bounded substeps
- `src/input` — keyboard and touch
- `src/data/tracks` — 7 WEC catalog circuits plus estimated Buriram
- `src/track` — metric centreline loader, surfaces, barriers, checkpoints
- `src/physics` — planar vehicle solver and selectable SI presets
- `src/race` — laps and timing
- `src/ui/vehicles` — Car Designer procedural claymation rigs
- `src/render` — Three.js WebGL2 claymation view
- `src/ui` — HUD and garage / race setup overlay

Physics owns simulation time. Rendering interpolates observed state. Switching track or car disposes the previous Three.js meshes and resets the session.

WEC-ported tracks are converted into Diao SI with `x_m = wec_x`, `y_m = -wec_z`. Real-world OSM/DEM approximations keep their ODbL attribution in `ATTRIBUTION.md` and in the garage.
