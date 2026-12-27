# Sources and attribution
## Calendar and reference lap lengths
- Formula 1 official 2026 calendar (23 actual rounds): https://www.formula1.com/en/racing/2026
- Original 24-round 2026 announcement: https://www.formula1.com/en/latest/article/2026-f1-calendar-in-full-formula-1-reveals-race-schedule-for-2026-season.YctbMZWqBvrgyddrnauo8
- Sepang replacement race: https://www.formula1.com/en/racing/2026/bahrain
- Official revised Madrid 5.414 km: https://www.formula1.com/en/racing/2026/spain
- Madrid clockwise direction: https://www.fia.com/system/files/decision-document/2026_spanish_grand_prix_-_competition_visa.pdf
- Lusail 5.419 km: https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-lusail-international-circuit.5QWk6JkgFRrObe3OR2mROI
- Nürburgring official standalone layouts: https://nuerburgring.de/info/nuerburgring/race-tracks?locale=en
- Reference approximate elevation spans: https://www.formula1.com/en/latest/article/highs-and-lows-which-f1-track-has-the-most-elevation-changes-.7I9JEcBw3R2AqXbnJ6hyvc (2016; legacy reference used only to reject excessive DEM artefacts, not survey)
- Nordschleife grade/elevation general reference: https://www.nuerburgring-langstrecken-serie.de/language/en/the-nurburgring/

## Geographic source data (retrieved 2026-12-27)
- Tomislav Bacinger, f1-circuits, https://github.com/bacinger/f1-circuits, MIT (full notice in source/LICENSE_Bacinger.txt).
  Geographic centerline from f1-circuits.geojson; smoothed, resampled, centered, oriented and length-normalized. Madrid available as preliminary outline; updated reference distance applied.
- Track geometry © OpenTrackData, derived from © OpenStreetMap contributors (ODbL 1.0). Elevation: AWS Terrain Tiles (Terrarium), https://registry.opendata.aws/terrain-tiles/. https://github.com/chendo/opentrackdata.
  Compact extracts containing source line vertices/width properties, pit segments, lap profiles and annotations supplied as source/<slug>.json.
  ODbL: https://opendatacommons.org/licenses/odbl/1-0/ ; https://www.openstreetmap.org/copyright ; see source/ATTRIBUTION_OpenTrackData.md and source/LICENSE_OpenTrackData_DATA.txt.
- Track Atlas, https://github.com/tobi/track-atlas ; geometry/OSM factual points under ODbL and software MIT. Compact extracted point layers in source/atlas; URL recorded in each extract. Attribution: © OpenStreetMap contributors; Tobi/Track Atlas. https://www.openstreetmap.org/copyright
- TUMFTM, Technical University of Munich, https://github.com/TUMFTM/racetrack-database, LGPL-3.0 source files in source/tum; satellite-derived historical widths are used only when the geometry fit is sufficiently close, and not claimed to be current measurements. Original notice in source/LICENSE_TUM_LGPL.txt.
- The ODbL-derived geospatial database (track.json waypoint data and the compact GIS extracts) is provided under ODbL 1.0; retain attribution when redistributed. Produced stylized 3D meshes are generated separately by the included original generator. No copyrighted racing game track assets, textures, photographs, or satellite imagery are copied into these assets. Real-world circuit names are identifiers and not a license or endorsement.

## Modeling decisions
The source visualizations, annotations, track widths and elevations have varying accuracy. The exact model lap-distance match is obtained by normalizing geometry to reference lap length; accuracy cannot be inferred from the numerical rounding error. No representation is an official licensed track, homologation drawing, survey or scan.
