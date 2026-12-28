# Credits

## Real race-car engine recordings

The hybrid WebAudio engine uses modified excerpts of real recordings from Wikimedia Commons. Full clip notes, hashes, and source URLs are in [`public/audio/engines/ATTRIBUTION.md`](public/audio/engines/ATTRIBUTION.md) and [`public/audio/engines/ATTRIBUTION.json`](public/audio/engines/ATTRIBUTION.json).

| Class | Recording | Author | License |
|---|---|---|---|
| `formula` | Ferrari F60 (2009) | Edvvc | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| `gt3_porsche` | Porsche 997 GT3 RS | Edvvc | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| `prototype` | Porsche 956B (1984) | Edvvc | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| `gt_v8` | Ferrari F430 GT (2010) | Edvvc | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| `rally_turbo` | Audi Sport Quattro S1 (1985) | Edvvc | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| `street_drift` | 2002 Honda F20C | Tyler Riddle | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0) |

Modifications: trimmed, downmixed to mono, filtered, leveled, loudness-normalized, peak-limited, crossfaded into loops, and encoded as Ogg Vorbis and/or MP3. Each modified clip stays under the source license. CC BY-SA derivatives remain CC BY-SA 3.0.

The Formula loop is a 2009 Ferrari F60 V8 recording, not a 2026 Formula One car. Most clips are outdoor hillclimb pass-bys, so some ambient sound remains. Pitch, crossfade, and exhaust-filter curves in the runtime are estimated mappings from RPM and throttle, not measured dyno traces.

Track and dataset credits remain in [`ATTRIBUTION.md`](ATTRIBUTION.md).
