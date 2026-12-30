# DIAO Motorsport — GT3 Prototype 0.1

A clean, original 3D Godot 4.8 project, starting with a fictional GT3-style car and short oval track. It is a working vertical slice, **not a validated motorsport simulator**.

## Run

Open project.godot in Godot 4.8 (Compatibility renderer) and run the main scene. On desktop use W/A/S/D or arrow keys; R resets the car or restarts a finished race. On mobile use the on-screen Left, Right, Throttle, Brake and Reset buttons (simultaneous touch supported). The race is three laps. The teal car is the player and orange is the AI rival.

## Implemented

- Original Blender-generated GLB car (generator in tools/build_car.py), procedural oval track and chase camera.
- Fixed-physics-step kinematic prototype model in race_sim.gd: acceleration, braking, speed-dependent steering, off-track drag, simplified fuel use, tyre wear and automatic gear indication.
- Ordered checkpoints with forward-crossing and road-width checks, lap counting and best lap time, race completion and safe reset/restart.
- AI steering and speed profile following the track, keyboard/touch input and HUD.

## Tests

```sh
godot --headless --editor --import --quit
godot --headless --script res://tests/sim_test.gd
godot --headless --script res://tests/scene_test.gd
godot --headless -- --smoke
```

Local cloud tests passed: 9 simulation checks, 10 scene checks, and 90-tick smoke test. These do not verify rendered image quality, real mobile FPS, multiplayer or real-world vehicle dynamics. The GitHub workflow attempts a reproducible web build with official matching export templates; check Actions for its actual result.

## Architecture

- race_sim.gd — vehicle state, simulation, checkpoints, timing and AI independent of rendering.
- race.gd — visual scene, track mesh, model loading, camera, HUD and input mapping.
- assets/gt3_prototype.glb — original model.
- tests/ — simulation and scene tests.
- tools/build_car.py — regenerate the original model using Blender 4.3.2 or compatible Blender.

## Roadmap (not implemented yet)

1. Independent wheel contact/suspension, grip/slip curves, collision and damage; establish braking and cornering benchmarks.
2. Pit lane and service, tyre compound/temperature, fuel strategy, setup data and telemetry export.
3. Track geometry with elevation and curbs, AI racecraft and overtaking, vehicle pack, audio and polish.
4. Timed race/endurance and multiclass, weather, replay, online networking and device performance validation.
5. Native Android and web distribution after real-device testing.

Inspired by general racing simulation design principles in Assetto Corsa Ultimate Edition and Le Mans Ultimate; no assets, source code or vehicle branding from those games are included.
