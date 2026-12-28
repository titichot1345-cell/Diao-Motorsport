# Spec: weather, day/night lighting, wet-track grip, garage and cockpit polish

Status: implementation authorized as part of the original playable prototype. Release remains blocked.

This slice extends the existing Phase 3 environment, tire, lighting, and VFX modules. It does not add dependencies. All numeric weather, grip, lighting, and VFX values are **estimated**.

## Problem

Race Setup still uses internal weather ids (`dry` / `damp` / `rain` / `storm`) and dry compounds (`soft` / `medium` / `hard`). Painted PBR GLB cars look dark in the garage, single-mesh cars have no cockpit interior, and GLB brake lights do not react unless a named lamp mesh exists. Rain is a point cloud rather than streaks plus spray.

## Solution

1. Canonical weather presets: `clear`, `overcast`, `light_rain`, `heavy_rain`, each with `trackWetness` in `0..1`.
2. Canonical time-of-day presets: `day`, `sunset`, `night`.
3. Race Setup and Settings expose labeled selectors without changing garage search or tuning layout.
4. Tire compounds used by the player: `slick`, `intermediate`, `wet`. Legacy `soft` / `medium` / `hard` remain valid slick-family ids for existing tests and pit data.
5. Wet-track grip, rolling resistance, and braking distance scale with `trackWetness` and compound at the 120 Hz 6DOF step.
6. Lighting, fog, rain streaks, water spray, headlamps, and pooled rear brake-light glows follow the selected presets.
7. Garage preview uses brighter key + fill + rim studio lighting. Cockpit camera shows a procedural dashboard/steering overlay.

## Weather and time of day

| Preset | Rain intensity | Starting water | Track wetness (approx.) |
|---|---|---|---|
| Clear | 0 | 0 mm | 0 |
| Overcast | 0 | ~0.1 mm | ~0.02 |
| Light Rain | 0.48 | ~1.8 mm | ~0.43 |
| Heavy Rain | 1 | ~4.2 mm | 1 |

Legacy aliases remain accepted at the environment boundary: `dry`→`clear`, `damp`→`light_rain`, `rain`→`light_rain`, `storm`→`heavy_rain`, `dusk`→`sunset`.

Time-of-day hours (estimated): Day 13.0 h, Sunset 18.4 h, Night 22.5 h.

## Wet-track physics

- `trackWetness01` is derived from standing water depth in millimetres.
- Slicks keep peak dry grip and lose a large share of `μ` as wetness approaches Heavy Rain.
- Intermediates sit between slicks and wets on damp / light-rain surfaces.
- Wet tyres have lower dry `μ`, higher wet `μ`, and heat/wear faster on a dry track.
- Rolling resistance rises with wetness; slick-family tyres pay an extra wet rolling penalty.
- Surface wet adjustment is compound-aware so wet tyres are not double-penalised by a generic water grip cut.
- Physics remains independent of render FPS. Values stay SI.

## Visuals

- Sky, fog, hemisphere, and directional lights follow time of day and weather, including overcast dimming without rain.
- Headlamps auto-enable at Night and Heavy Rain, and stay toggleable with `H`.
- Every car view owns two pooled rear brake-light glow meshes. Intensity follows braking, including AI cars whose speed is falling.
- Rain uses preallocated line-segment streaks. Spray reuses the existing pooled surface VFX `mist` layer. Hot loops do not allocate.
- Garage preview: brighter hemisphere/key/fill/rim and a lighter studio clear colour.
- Cockpit overlay: original procedural dash, wheel, and readout; wheel rotation follows `steerRad`.

## Acceptance

- Unit tests cover preset mapping, wetness `0..1`, slick vs wet vs intermediate grip, dry overheating of wet tyres, rolling/brake scaling, lighting bounds, rain streak buffers, and headlamp auto-on.
- `npm run build`, `npm run test:physics`, `npm run test:web`, and `npm run test:browser` pass.
- Screenshots: brighter garage (E09), night race with headlamps and brake lights, rain race with streaks/spray.
- No merge, publish, or deploy.

## Out of scope

- New packages, surveyed weather data, copied commercial HUD/art, release.
