# Tickets: weather, lighting, wet grip, garage/cockpit polish

Local markdown tracker. Do not publish.

## WX-1 Weather and time-of-day presets

- Canonical ids and labels for Clear / Overcast / Light Rain / Heavy Rain and Day / Sunset / Night.
- `trackWetness` `0..1` on environment state.
- Race Setup and Settings selectors.
- Legacy aliases for existing tests.

## WX-2 Wet-track tire physics

- Add `slick` and `intermediate` compounds.
- Scale grip, rolling resistance, and braking distance by wetness and compound.
- Wet tyres overheat and wear faster on a dry track.

## WX-3 Lighting, rain VFX, car lights

- Overcast-aware sky/fog/lights.
- Auto headlamps at night / heavy rain, `H` toggle.
- Pooled rear brake-light glows on every car.
- Preallocated rain streaks and spray.

## WX-4 Garage and cockpit polish

- Brighter studio lighting for painted GLBs, including E09.
- Procedural cockpit overlay for single-mesh cars.
