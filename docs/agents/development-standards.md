# Motorsport engineering standards

## Product / technology (proposed, not locked)
Browser-first, PC & mobile; JavaScript ES modules, Three.js/WebGL2, Vite, custom vehicle solver with possible Rapier integration, Web Audio; Python scientific tooling for offline analysis. Benchmark before choosing solver/dependency versions. This technology list stays proposed, not locked, unless an ADR locks it. Implementation of the original minimal slice is authorized as of 2026-12-27; release remains blocked.

## Architecture and data
- Planned boundaries: core/time and input → vehicle/track physics → race simulation → renderer/audio/UI; telemetry observes state without changing simulation. Fixed step starting candidate 120 Hz, tune by stability and CPU measurement; rendering interpolates independent state. Deterministic regression when practical; explicit PRNG seeds, stable ordering and SI units. Never claim cross-device exact determinism without tests.
- Track data: factual centerline, widths L/R, elevation, grade, banking, kerbs, runoff, barriers, pits and historical layout versions. Work in a suitable local projected metric CRS. Each geometry feature has source URL/version, license, confidence, measured/estimated status and uncertainty (or unknown). Do not reproduce assets or game levels; independently generate geometry from authorized geographical data. Do not label incomplete geometry accurate.
- Vehicle physics: mass and inertia, load transfer/suspension, longitudinal/lateral tire forces, combined slip, temperature and wear, drivetrain/gear ratios, brakes/ABS/TC, drag and downforce. Use verified equations and parameter provenance; numerical stability and conservation where appropriate; calibration against documented data, not another game's protected files.
- Claymation art: original stylized vehicles and environment; roadside trees/buildings/grandstands/crowd may be 2D or low-poly according to visual distance. Physical collision road-to-barrier scale independent of art; mesh/index integrity, no overlap/gaps or grass on road.
- Performance: use measurable budgets and profiling on named devices, not assumptions. Initial targets PC 60 FPS and mobile 30 FPS, aspirational higher modes only after benchmarks. Fixed time step must not spiral on low FPS; bounded substeps and clear behavior when budget is exceeded. Track chunking, LOD, instancing, compressed textures and worker/WASM only if justified.
- Audio: original/licensed recordings and synthesis; map RPM/load/gears via measured data, avoid taking protected assets from games.
- UI/accessibility: keyboard, touch, controller where practical; readable HUD, contrast, touch targets, focus, landscape/portrait strategy; distinguish visual art from real-scale geometry.
- Multiplayer and online: server-authoritative race state and validated inputs are candidate design; security and latency testing required before activation. No external service provisioning yet.

## Testing contract (future game acceptance; not implemented now)
| Layer | Required test examples |
|---|---|
| Units | SI conversions, gear ratios, tire force signs/limits, elevation interpolation, stable track normals |
| Integration | road surface queries, collisions with barriers, no grass-on-road, physics tick vs render tick, pit lane/race state, restart |
| Data | source fields, schema, CRS conversion, measured length/width/elevation compared with source tolerance; estimated fields clearly flagged |
| Regression | reproduce every fixed bug with a test, seeded reference scenario and tolerance documented |
| Browser | load, controls, resizing, WebGL2 fallback, errors, HUD and storage |
| Performance | real desktop/mobile hardware, frame time percentiles, memory, render draw calls, physics cost; CPU software smoke test is not performance evidence |
| Security | dependency audit, licenses, input validation, multiplayer abuse resistance, no secrets; block release if incomplete |

Do not define universal geometry tolerances without measurement accuracy. Record acceptance thresholds per source and discipline. New features require tests for public behavior and edge cases; no placeholder test that simply returns success.
