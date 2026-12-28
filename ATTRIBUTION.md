# Attribution

Diao-Motorsport Phase 2 ports estimated circuit centrelines from the WEC multi-track catalog. Real-world layouts below remain **estimated**, not surveyed, and are not labelled accurate.

## Open Database License (ODbL 1.0)

The following circuits include OpenStreetMap-derived centreline geometry and AWS Terrain Tiles elevation, as recorded in the upstream WEC catalog:

| Circuit | License | Attribution | Source |
|---|---|---|---|
| Laguna Seca | ODbL 1.0 | © OpenTrackData, © OpenStreetMap contributors (ODbL 1.0); elevation: AWS Terrain Tiles | https://github.com/chendo/opentrackdata/blob/main/data/tracks/laguna-seca.geojson |
| Spa-Francorchamps | ODbL 1.0 | © OpenTrackData, © OpenStreetMap contributors (ODbL 1.0); elevation: AWS Terrain Tiles | https://github.com/chendo/opentrackdata/blob/main/data/tracks/spa.geojson |
| Le Mans | ODbL 1.0 | © OpenTrackData, © OpenStreetMap contributors (ODbL 1.0); elevation: AWS Terrain Tiles | https://github.com/chendo/opentrackdata/blob/main/data/tracks/le-mans.geojson |
| Fuji Speedway | ODbL 1.0 | © OpenTrackData, © OpenStreetMap contributors (ODbL 1.0); elevation: AWS Terrain Tiles | https://github.com/chendo/opentrackdata/blob/main/data/tracks/fuji.geojson |
| Portimão | ODbL 1.0 | © OpenTrackData, © OpenStreetMap contributors (ODbL 1.0); elevation: AWS Terrain Tiles | https://github.com/chendo/opentrackdata/blob/main/data/tracks/portimao.geojson |
| Barcelona-Catalunya | ODbL 1.0 | © OpenTrackData, © OpenStreetMap contributors (ODbL 1.0); elevation: AWS Terrain Tiles | https://github.com/chendo/opentrackdata/blob/main/data/tracks/catalunya.geojson |

ODbL 1.0: https://opendatacommons.org/licenses/odbl/1-0/

OpenStreetMap copyright: https://www.openstreetmap.org/copyright

These derived databases are offered under ODbL 1.0. Attribution is also stored on each track JSON file and surfaced in the garage track metadata.

## Original / non-ODbL layouts

- **Clayridge Training Circuit** — original fictional WEC project geometry. License: Original WEC project.
- **Chang International Circuit (Buriram)** — original estimated prototype geometry for Diao-Motorsport, scaled to the FIA published 4554 m lap. Not OSM-derived and not a survey.
- **Diao Park** — Phase 1 synthetic prototype circuit, retained for unit tests.

## Diao-Formula-Circuits-2026 pack (T01–T27)

All 27 Formula Circuits pack layouts are estimated GIS models, not surveys. Complete catalog metadata is stored in `public/models/tracks/catalog.json` and `public/models/tracks/Circuit_Catalog.csv`.

- Calendar / lap lengths: Nürburgring official standalone layouts, https://nuerburgring.de/info/nuerburgring/race-tracks?locale=en
- Geographic centreline: Tomislav Bacinger, f1-circuits, https://github.com/bacinger/f1-circuits, MIT. Full notice: `docs/licenses/nurburgring/LICENSE_Bacinger.txt`
- Track geometry © OpenTrackData, derived from © OpenStreetMap contributors (ODbL 1.0). Elevation: AWS Terrain Tiles. https://github.com/chendo/opentrackdata
- Track Atlas, https://github.com/tobi/track-atlas ; OSM factual points under ODbL and software MIT
- TUMFTM racetrack-database, https://github.com/TUMFTM/racetrack-database, LGPL-3.0. Notice: `docs/licenses/nurburgring/LICENSE_TUM_LGPL.txt`

ODbL-derived `track.json` waypoint databases remain under ODbL 1.0. See `docs/licenses/formula-circuits-2026/Sources.md` and `docs/licenses/nurburgring/Sources.md`.

## Track Expansion 02 (Batches 1 and 2)

All 59 additional estimated circuits (36 from Batch 1 and 23 from Batch 2) from `Diao-Motorsport-Track-Expansion-02` are stored under `public/models/tracks-expansion-02`. Full catalog metadata is in `Catalog.json`, `Catalog.csv`, and `Series_Index.json`. Rally batches A, B and C add 85 playable point-to-point stages (40, 26 and 19, respectively) under the same directory; metadata for the remaining 48 rally stages is retained for later batches. See `docs/licenses/track-expansion-02/Sources.md`.

## Real race-car engine recordings

Licensed Wikimedia Commons engine loops used by the hybrid WebAudio engine are listed in [`CREDITS.md`](CREDITS.md) and [`public/audio/engines/ATTRIBUTION.md`](public/audio/engines/ATTRIBUTION.md). Five Edvvc recordings are CC BY-SA 3.0; the Honda F20C recording by Tyler Riddle is CC BY 3.0.

## Coordinate transform

WEC-ported centrelines are converted into Diao SI with ADR-0004: `x_m = wec_x`, `y_m = -wec_z`, `heading_rad = wrapPi(π/2 − θ_cw_from_z)`.
