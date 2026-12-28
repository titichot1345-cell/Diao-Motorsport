import { beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildSamples, computeBounds, startPoseFromSamples } from "../src/track/geometry";
import type { TrackLayout } from "../src/track/types";
import { queryTrack } from "../src/track/query";
import { FORMULA_PACK_TRACK_IDS, loadTrack, preloadAllPackTracks } from "../src/track/catalog";
import { KERB_HEIGHT_M } from "../src/track/environmentSpec";
import { buildTrackMeshes } from "../src/render/trackMesh";
import { buildScenery } from "../src/render/scenery";
import { disposeObject3D } from "../src/render/dispose";
import {
  BARRIER_RAIL_BASE_M,
  ROAD_SURFACE_OFFSET_M,
  bankingAngleRad,
  crossSectionHeightM,
  sampleHalfWidthM,
  segmentGrade,
  steepestStationIndex,
} from "../src/render/roadProfile";
import { applyRoadWetness, paintChequerAlbedo, paintRoadMaps, roadRoughnessFactor } from "../src/render/roadMaterial";
import {
  TERRAIN_CLEARANCE_M,
  buildTerrainMesh,
  createContourSampler,
  terrainGridSpec,
  terrainThemeId,
  terrainVertexColor,
  type ContourScratch,
} from "../src/render/terrainField";

beforeAll(async () => {
  await preloadAllPackTracks();
}, 60_000);

function makeTrack(bank: number, closed = true): TrackLayout {
  const points = [
    { x: 0, y: 0, elevationM: 0 },
    { x: 20, y: 0, elevationM: 2 },
    { x: 40, y: 0, elevationM: 4 },
    { x: 60, y: 0, elevationM: 5 },
  ];
  const { samples, lengthM } = buildSamples(points, closed);
  for (const sample of samples) {
    sample.bankSlope = bank;
    sample.halfWidthM = 5;
    sample.kerb = false;
  }
  samples[1].kerb = true;
  return {
    id: closed ? "bank-grade" : "bank-open",
    name: "Bank grade",
    country: "Test",
    provenance: "synthetic-estimated",
    accurate: false,
    accuracyNote: "Synthetic ribbon parity fixture",
    source: "test",
    license: "test",
    attribution: "test",
    officialLengthM: lengthM,
    generatedLengthM: lengthM,
    lengthM,
    widthM: 10,
    widthNote: "fixture",
    roadHalfWidthM: 5,
    kerbWidthM: 1.2,
    runoffWidthM: 3.8,
    barrierOffsetM: 10,
    samples,
    checkpoints: [],
    startPose: startPoseFromSamples(samples, 0),
    bounds: computeBounds(samples),
    elevationStatus: "fixture",
    geometryStatus: "fixture",
    closed,
  };
}

function meshY(mesh: THREE.Mesh, index: number): number {
  return mesh.geometry.getAttribute("position").getY(index);
}

describe("road ribbon elevation and banking parity", () => {
  it("matches physics height, grade, and bank slope on a straight slope", () => {
    const track = makeTrack(0.12, true);
    const group = buildTrackMeshes(track);
    const asphalt = group.getObjectByName("road_asphalt") as THREE.Mesh;
    const verge = group.getObjectByName("road_verge_left") as THREE.Mesh;
    const pos = asphalt.geometry.getAttribute("position");
    const normal = asphalt.geometry.getAttribute("normal");
    expect(normal.getY(0)).toBeGreaterThan(0.5);

    const sample = track.samples[1];
    const half = 5;
    const left = pos.getY(2);
    const right = pos.getY(3);
    expect(left).toBeCloseTo(crossSectionHeightM(sample, half, ROAD_SURFACE_OFFSET_M), 4);
    expect(right).toBeCloseTo(crossSectionHeightM(sample, -half, ROAD_SURFACE_OFFSET_M), 4);
    expect((left - right) / (2 * half)).toBeCloseTo(0.12, 4);
    expect(bankingAngleRad(0.12)).toBeCloseTo(Math.atan(0.12), 6);

    const grade = segmentGrade(track.samples[0], track.samples[1], track.lengthM, true);
    expect(grade).toBeCloseTo(0.1, 5);
    const y0 = (pos.getY(0) + pos.getY(1)) / 2;
    const y1 = (pos.getY(2) + pos.getY(3)) / 2;
    expect((y1 - y0) / 20).toBeCloseTo(grade, 4);

    const queried = queryTrack(track, {
      x: sample.position.x + sample.normal.x * half,
      y: sample.position.y + sample.normal.y * half,
    });
    expect(left - ROAD_SURFACE_OFFSET_M).toBeCloseTo(queried.elevationM, 3);
    expect(queried.bankSlope).toBeCloseTo(0.12, 5);

    expect(meshY(verge, 3)).toBeCloseTo(left - ROAD_SURFACE_OFFSET_M, 4);
    const kerb = (group.getObjectByName("kerbs_3d") as THREE.Group).children[0] as THREE.Mesh;
    const kerbPos = kerb.geometry.getAttribute("position");
    expect(kerbPos.getY(0)).toBeCloseTo(left, 4);
    expect(kerbPos.getY(1) - kerbPos.getY(0)).toBeCloseTo(KERB_HEIGHT_M + track.kerbWidthM * 0.12, 4);

    const rail = group.getObjectByName("barrier_left_rail") as THREE.Mesh;
    expect(meshY(rail, 0)).toBeCloseTo(crossSectionHeightM(track.samples[0], track.barrierOffsetM, BARRIER_RAIL_BASE_M), 4);
    expect(Math.abs(meshY(rail, 0) - (track.samples[0].elevationM + BARRIER_RAIL_BASE_M))).toBeGreaterThan(0.5);

    const material = group.userData.roadMaterial as THREE.MeshStandardMaterial;
    expect(material.name).toBe("asphalt_pbr");
    expect(material.map).toBeTruthy();
    expect(material.normalMap).toBeTruthy();
    expect(material.roughnessMap).toBeTruthy();
    applyRoadWetness(group, 1);
    expect(material.roughness).toBeCloseTo(roadRoughnessFactor(1), 5);
    disposeObject3D(group);
  });

  it("keeps an open centreline ribbon from wrapping", () => {
    const track = makeTrack(0.05, false);
    const group = buildTrackMeshes(track);
    const asphalt = group.getObjectByName("road_asphalt") as THREE.Mesh;
    expect(asphalt.geometry.getAttribute("position").count).toBe(track.samples.length * 2);
    expect(group.getObjectByName("pit_lane")).toBeUndefined();
    disposeObject3D(group);
  });

  it("paints aggregate, a darker rubber line, edge lines, and a start chequer", () => {
    const width = 128;
    const maps = paintRoadMaps(width, width);
    const at = (data: Uint8Array, x: number, y: number, channel: number) => data[(y * width + x) * 4 + channel];
    const edge = at(maps.albedo, 1, 20, 0);
    const shoulder = at(maps.albedo, Math.floor(width * 0.22), 20, 0);
    const rubber = at(maps.albedo, Math.floor(width * 0.46), 20, 0);
    expect(edge).toBeGreaterThan(200);
    expect(rubber).toBeLessThan(shoulder - 8);
    expect(at(maps.roughness, Math.floor(width * 0.46), 20, 1)).toBeLessThan(at(maps.roughness, Math.floor(width * 0.22), 20, 1));
    let minN = 255;
    let maxN = 0;
    for (let i = 0; i < maps.normal.length; i += 16) {
      minN = Math.min(minN, maps.normal[i]);
      maxN = Math.max(maxN, maps.normal[i]);
    }
    expect(maxN - minN).toBeGreaterThan(4);
    expect(roadRoughnessFactor(0)).toBeCloseTo(1, 5);
    expect(roadRoughnessFactor(1)).toBeCloseTo(0.28, 5);

    const chequer = paintChequerAlbedo(64, 32);
    expect(Math.abs(chequer[0] - chequer[8 * 4])).toBeGreaterThan(100);
  });
});

describe("contoured terrain from the SI centreline", () => {
  it("follows the centreline hills and the banked corridor without a flat disc", () => {
    const track = makeTrack(0.12, true);
    const sampleAt = createContourSampler(track);
    const scratch: ContourScratch = { heightM: 0, distM: 0, lateralM: 0 };
    sampleAt(0, 0, scratch);
    expect(scratch.heightM).toBeCloseTo(0 - TERRAIN_CLEARANCE_M, 2);
    sampleAt(20, 3, scratch);
    expect(scratch.heightM).toBeCloseTo(2 + 3 * 0.12 - TERRAIN_CLEARANCE_M, 2);
    sampleAt(0, 25, scratch);
    const low = scratch.heightM;
    sampleAt(60, 25, scratch);
    expect(scratch.heightM - low).toBeGreaterThan(3);

    const scenery = buildScenery(track);
    const terrain = scenery.getObjectByName("terrain") as THREE.Mesh;
    expect(terrain).toBeTruthy();
    expect(terrain.userData.elevationSpanM).toBeGreaterThan(3);
    let circle = false;
    scenery.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry?.type === "CircleGeometry") circle = true;
    });
    expect(circle).toBe(false);
    expect(terrainThemeId("nordschleife")).toBe("eifel");
    expect(terrainThemeId("spa-2026")).toBe("forest");
    expect(terrainThemeId("monaco")).toBe("urban");
    expect(terrainThemeId("cota")).toBe("alpine");
    const grass = terrainVertexColor("eifel", 0.02, 40, 0);
    const rock = terrainVertexColor("eifel", 0.4, 40, 0);
    const gravel = terrainVertexColor("eifel", 0.02, 1, 0);
    expect(grass.g).toBeGreaterThan(grass.r);
    expect(Math.abs(rock.r - rock.g)).toBeLessThan(0.08);
    expect(gravel.r).toBeGreaterThan(grass.r);
    const fine = terrainGridSpec(1000, 800);
    const coarse = terrainGridSpec(6000, 5000);
    expect(fine.cellM).toBeLessThanOrEqual(coarse.cellM);
    expect(coarse.cols * coarse.rows).toBeLessThanOrEqual(110_000);
    disposeObject3D(scenery);
  });

  it("keeps Nürburgring and Spa ribbon heights on the physics cross-section and a contoured span", () => {
    for (const id of ["nurburgring-gp", "nordschleife", "spa-2026"] as const) {
      const track = loadTrack(id);
      const group = buildTrackMeshes(track);
      const asphalt = group.getObjectByName("road_asphalt") as THREE.Mesh;
      const pos = asphalt.geometry.getAttribute("position");
      const stations = [0, Math.floor(track.samples.length / 3), steepestStationIndex(track)];
      for (const index of stations) {
        const sample = track.samples[index];
        const half = sampleHalfWidthM(track, sample);
        const left = pos.getY(index * 2);
        expect(left).toBeCloseTo(crossSectionHeightM(sample, half, ROAD_SURFACE_OFFSET_M), 3);
        const queried = queryTrack(track, {
          x: sample.position.x + sample.normal.x * half,
          y: sample.position.y + sample.normal.y * half,
        });
        expect(Math.abs(left - ROAD_SURFACE_OFFSET_M - queried.elevationM)).toBeLessThan(0.15);
      }
      const a = track.samples[40];
      const b = track.samples[41];
      const grade = segmentGrade(a, b, track.lengthM, true);
      const y0 = (pos.getY(80) + pos.getY(81)) / 2;
      const y1 = (pos.getY(82) + pos.getY(83)) / 2;
      const chord = Math.hypot(b.position.x - a.position.x, b.position.y - a.position.y);
      expect(Math.abs((y1 - y0) / chord - grade)).toBeLessThan(0.004);
      disposeObject3D(group);

      const range = track.bounds.maxElevationM - track.bounds.minElevationM;
      if (id === "nordschleife") expect(range).toBeGreaterThan(250);
      if (id === "spa-2026") expect(range).toBeGreaterThan(80);
      const terrain = buildTerrainMesh(track, createContourSampler(track));
      expect(terrain.userData.elevationSpanM).toBeGreaterThan(range * 0.7);
      expect(terrain.userData.theme).toBe(id === "spa-2026" ? "forest" : "eifel");
      disposeObject3D(terrain);
    }
  }, 30_000);

  it("matches every 2026 Formula Circuits pack track at centre, mid, and the steepest station", () => {
    expect(FORMULA_PACK_TRACK_IDS).toHaveLength(27);
    for (const id of FORMULA_PACK_TRACK_IDS) {
      const track = loadTrack(id);
      const group = buildTrackMeshes(track);
      const asphalt = group.getObjectByName("road_asphalt") as THREE.Mesh;
      const pos = asphalt.geometry.getAttribute("position");
      const stations = [0, Math.floor(track.samples.length / 2), steepestStationIndex(track)];
      for (const index of stations) {
        const sample = track.samples[index];
        const half = sampleHalfWidthM(track, sample);
        expect(pos.getY(index * 2), `${id} left ${index}`).toBeCloseTo(crossSectionHeightM(sample, half, ROAD_SURFACE_OFFSET_M), 3);
        expect(pos.getY(index * 2 + 1), `${id} right ${index}`).toBeCloseTo(crossSectionHeightM(sample, -half, ROAD_SURFACE_OFFSET_M), 3);
      }
      disposeObject3D(group);
    }
  });
});
