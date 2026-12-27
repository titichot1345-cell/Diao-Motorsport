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

## Coordinate transform

WEC-ported centrelines are converted into Diao SI with ADR-0004: `x_m = wec_x`, `y_m = -wec_z`, `heading_rad = wrapPi(π/2 − θ_cw_from_z)`.
