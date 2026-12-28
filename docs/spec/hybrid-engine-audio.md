# Spec: hybrid real-sample engine audio

Status: implementation requested 2026-12-28. Release remains blocked.

## Goal

Upgrade the six-family procedural WebAudio engine so the active car can play licensed real engine loops, while procedural layers stay available as fallback and as supporting SFX.

## Assets

- Store 16 OGG/MP3 loops in `public/audio/engines/`.
- Prefer OGG; if OGG fetch or decode fails, try MP3.
- Keep CC BY 3.0 / CC BY-SA 3.0 attribution in `CREDITS.md` and `public/audio/engines/ATTRIBUTION.md`.

## Class mapping

| Sample class | Recording | Cars |
|---|---|---|
| `formula` | Ferrari F60 V8 | Formula / open-wheel |
| `gt3_porsche` | Porsche 997 GT3 RS flat-6 | E09 Eldrynn G92 and other `gtrear` Porsche-like GT cars |
| `prototype` | Porsche 956B | Hypercar and LMP2 |
| `gt_v8` | Ferrari F430 GT V8 | Remaining LMGT3, Super GT, stock, truck |
| `rally_turbo` | Audi Sport Quattro S1 | Rally1–Rally5 |
| `street_drift` | Honda F20C | Street/drift override; no current roster car uses this class |

## Runtime

- Crossfade idle and high-RPM loops where both exist (`formula`, `prototype`, `rally_turbo`, `street_drift`).
- Pitch the loop with normalized RPM (`playbackRate`) and modulate a resonant exhaust filter with throttle.
- Keep gearshift thump/cut, turbo/hybrid whine, tire scrub, gravel/dirt, kerb, wind, and limiter/start tones.
- If assets are loading, missing, or fail to decode, keep the existing procedural engine synth. Node/unit tests stay on this fallback.

## Acceptance

- Unit tests cover class mapping, on-disk manifest hashes, OGG→MP3 fallback, and procedural fallback.
- `npm run build`, `npm run test:physics`, `npm run test:web`, and `npm run test:browser` pass.
