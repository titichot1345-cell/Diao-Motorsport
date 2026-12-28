# Spec: Time Trial ghost, input replay, and garage car setup

Status: implementation authorized as part of the original playable prototype. Release remains blocked.

This slice adds three original systems on top of the existing 120 Hz 6DOF solver, Time Trial records, 24 Hz pose replay, and PR #35 wet-grip tire model. It does not add dependencies. Setup, pressure, and ghost interpolation numbers are **estimated**.

## Problem

Time Trial currently stores lap times only. Instant replay stores 24 Hz poses, so a lap cannot be re-simulated from driver inputs. Garage and Race Setup expose compound and assists, but not SI suspension, aero, brake, gearing, or tire-pressure parameters that the 120 Hz solver already consumes.

## Solution

1. **Input-based replay** — record quantized driver inputs every 120 Hz physics tick, plus run metadata (track, car, setup, weather, compound, physics version, start snapshot). Compact RLE/delta encoding keeps a long lap JSON-serializable for `localStorage`.
2. **Deterministic playback** — re-simulate the car from the recorded input stream at `dt = 1/120` s. A checksum plus final lap time and distance must match within floating-point tolerance.
3. **Time Trial ghost** — persist the personal-best valid lap per `(trackId, carId)` with the input stream and pose keyframes. Render a semi-transparent ghost and show a live `+/- 0.000 s` delta with an On/Off toggle.
4. **Replay viewer** — Watch Replay after a lap or from Time Trial results, with Play/Pause, scrub, speeds `0.25x / 0.5x / 1x / 2x / 4x`, telemetry bars, and Chase / Trackside TV / Onboard / Orbit cameras.
5. **Garage setup** — SI tuning for suspension, ride height, anti-roll balance, front/rear downforce, brake bias/pressure, final drive, compound, and tire pressure. Presets: Balanced, High Downforce, Low Drag, Wet. Persist per car and embed in replay metadata.

## Units and provenance

- Length m, time s, stiffness N/m, pressure kPa, angles rad. 1 world unit = 1 meter.
- Physics tick remains 120 Hz and independent of render FPS.
- Setup ranges, pressure-grip curve, ghost opacity, and camera stations are estimated original values, not homologation data.
- Incomplete track geometry stays labeled incomplete.

## Replay encoding

- Analog channels quantized: throttle/brake `0..255`, steer `-127..127`.
- Discrete flags: handbrake, shift up, shift down, DRS, ERS mode, pit limiter.
- Consecutive identical ticks collapse with run-length encoding.
- Metadata includes `physicsVersion`, `trackId`, `carId`, setup, weather, compound, assists, and a start snapshot so playback can rebuild the same 120 Hz state.

## Ghost

- A valid Time Trial lap faster than the stored PB replaces the ghost for that track and car.
- Pose keyframes sample at 20 Hz and interpolate for drawing.
- Live delta is `playerLapTimeS - ghostTimeAtPlayerProgressS` (negative means ahead of the ghost).
- Ghost On/Off is a HUD and Time Trial menu toggle.

## Setup bounds (relative to the car default unless noted)

| Parameter | SI | Bound |
|---|---|---|
| Spring rate | N/m | 0.60–1.60 × default |
| Ride height | m | default ± 0.025, clamped 0.015–0.120 |
| ARB front/rear | N/m | 0.50–1.80 × default |
| Front/rear downforce | scale | 0.70–1.40 |
| Brake bias front | 1 | 0.48–0.68 |
| Brake pressure | scale | 0.70–1.15 |
| Final drive | 1 | 0.82–1.22 × default |
| Tire pressure | kPa | 140–230 |
| Compound | id | slick / intermediate / wet |

## Out of scope

- Online ghosts, anti-cheat, or cross-device bit-identical replay claims
- New packages, proprietary HUD/art, merge, publish, or deploy

## Acceptance

- Vitest covers replay serialize/re-sim parity, ghost sampling and live delta, replay viewer play/scrub/camera state, and setup bounds plus 120 Hz physics effects (downforce, gearing, brake bias, compound).
- `npm run build`, `npm run test:physics`, `npm run test:web`, and `npm run test:browser` pass.
- Screenshots: ghost on track, replay viewer with TV camera, garage setup panel.
