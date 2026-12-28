import * as THREE from "three";
import type { TrackLayout, TrackSample } from "../track/types";
import { EDGE_LINE_WIDTH_M, KERB_HEIGHT_M, KERB_STRIPE_M } from "../track/environmentSpec";
import { pitSideSign, synthesizePitLane } from "../track/pitLane";
import { pbr, palette } from "./materials";
import {
  BARRIER_POST_HEIGHT_M,
  BARRIER_RAIL_BASE_M,
  BARRIER_RAIL_TOP_M,
  EDGE_RAISE_M,
  ROAD_SURFACE_OFFSET_M,
  ROAD_TILE_M,
  START_FINISH_OFFSET_M,
  corridorHeightM,
  crossSectionHeightM,
  crossSectionPoint,
  sampleHalfWidthM,
} from "./roadProfile";
import { createRoadMaterial, createStartFinishMaterial } from "./roadMaterial";

type LatPair = readonly [number, number];

function sectionCount(track: TrackLayout): number {
  const n = track.samples.length;
  if (n < 2) return 0;
  return track.closed === false ? n : n + 1;
}

function sectionSample(track: TrackLayout, section: number): { sample: TrackSample; sUv: number } {
  const n = track.samples.length;
  const closed = track.closed !== false;
  if (closed && section === n) return { sample: track.samples[0], sUv: track.lengthM };
  return { sample: track.samples[section], sUv: track.samples[section].s };
}

function buildRibbon(
  track: TrackLayout,
  latOf: (sample: TrackSample) => LatPair,
  heightAt: (sample: TrackSample, lateralM: number) => number,
  material: THREE.Material,
  name: string,
): THREE.Mesh {
  const sections = sectionCount(track);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let flip = false;
  for (let i = 0; i < sections; i += 1) {
    const { sample, sUv } = sectionSample(track, i);
    const [lat0, lat1] = latOf(sample);
    if (i === 0) flip = lat0 < lat1;
    const a = crossSectionPoint(sample, lat0, 0);
    const b = crossSectionPoint(sample, lat1, 0);
    a.y = heightAt(sample, lat0);
    b.y = heightAt(sample, lat1);
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    const v = sUv / ROAD_TILE_M;
    uvs.push(0, v, 1, v);
  }
  const segments = Math.max(0, sections - 1);
  for (let i = 0; i < segments; i += 1) {
    const a = i * 2;
    if (!flip) indices.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
    else indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}

function kerbMeshes(track: TrackLayout): THREE.Group {
  const group = new THREE.Group();
  group.name = "kerbs_3d";
  const matA = pbr(palette.kerbA, 0.62, 0.04);
  const matB = pbr(palette.kerbB, 0.58, 0.04);
  const n = track.samples.length;
  const closed = track.closed !== false;
  const segments = closed ? n : Math.max(0, n - 1);
  const stripeEvery = Math.max(1, Math.round(KERB_STRIPE_M / Math.max(0.4, track.lengthM / Math.max(1, n))));
  for (let i = 0; i < segments; i += 1) {
    const sample = track.samples[i];
    if (!sample.kerb) continue;
    const next = track.samples[(i + 1) % n];
    const side = sample.curvature >= 0 ? 1 : -1;
    const innerA = side * sampleHalfWidthM(track, sample);
    const outerA = side * (sampleHalfWidthM(track, sample) + track.kerbWidthM);
    const innerB = side * sampleHalfWidthM(track, next);
    const outerB = side * (sampleHalfWidthM(track, next) + track.kerbWidthM);
    const a0 = crossSectionPoint(sample, innerA, ROAD_SURFACE_OFFSET_M);
    const a1 = crossSectionPoint(sample, outerA, ROAD_SURFACE_OFFSET_M + KERB_HEIGHT_M);
    const b0 = crossSectionPoint(next, innerB, ROAD_SURFACE_OFFSET_M);
    const b1 = crossSectionPoint(next, outerB, ROAD_SURFACE_OFFSET_M + KERB_HEIGHT_M);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([a0.x, a0.y, a0.z, a1.x, a1.y, a1.z, b0.x, b0.y, b0.z, b1.x, b1.y, b1.z], 3),
    );
    const flip = innerA < outerA;
    geometry.setIndex(flip ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 2, 3, 1]);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, Math.floor(i / stripeEvery) % 2 === 0 ? matA : matB);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

function armco(track: TrackLayout, side: 1 | -1): THREE.Group {
  const group = new THREE.Group();
  group.name = side > 0 ? "barrier_left" : "barrier_right";
  const sections = sectionCount(track);
  const lat = track.barrierOffsetM * side;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < sections; i += 1) {
    const { sample } = sectionSample(track, i);
    const ground = crossSectionPoint(sample, lat, 0);
    positions.push(ground.x, ground.y + BARRIER_RAIL_BASE_M, ground.z, ground.x, ground.y + BARRIER_RAIL_TOP_M, ground.z);
  }
  const segments = Math.max(0, sections - 1);
  for (let i = 0; i < segments; i += 1) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const rail = new THREE.Mesh(geometry, pbr(palette.barrier, 0.38, 0.62));
  rail.name = side > 0 ? "barrier_left_rail" : "barrier_right_rail";
  rail.castShadow = true;
  rail.receiveShadow = true;
  group.add(rail);

  const n = track.samples.length;
  const postMat = pbr(palette.barrierPost, 0.45, 0.55);
  const step = Math.max(4, Math.round(n / 220));
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.07, BARRIER_POST_HEIGHT_M, 6), postMat, Math.ceil(n / step));
  posts.name = side > 0 ? "barrier_left_posts" : "barrier_right_posts";
  const dummy = new THREE.Object3D();
  let count = 0;
  for (let i = 0; i < n; i += step) {
    const sample = track.samples[i];
    const ground = crossSectionPoint(sample, lat, BARRIER_POST_HEIGHT_M * 0.5);
    dummy.position.set(ground.x, ground.y, ground.z);
    dummy.updateMatrix();
    posts.setMatrixAt(count, dummy.matrix);
    count += 1;
  }
  posts.count = count;
  posts.castShadow = true;
  group.add(posts);
  return group;
}

function startFinish(track: TrackLayout): THREE.Mesh {
  const a = track.samples[0];
  const b = track.samples[Math.min(1, track.samples.length - 1)];
  const halfA = sampleHalfWidthM(track, a);
  const halfB = sampleHalfWidthM(track, b);
  const aL = crossSectionPoint(a, halfA, START_FINISH_OFFSET_M);
  const aR = crossSectionPoint(a, -halfA, START_FINISH_OFFSET_M);
  const bL = crossSectionPoint(b, halfB, START_FINISH_OFFSET_M);
  const bR = crossSectionPoint(b, -halfB, START_FINISH_OFFSET_M);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([aL.x, aL.y, aL.z, aR.x, aR.y, aR.z, bL.x, bL.y, bL.z, bR.x, bR.y, bR.z], 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  geometry.setIndex([0, 2, 1, 2, 3, 1]);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, createStartFinishMaterial());
  mesh.name = "start_finish";
  mesh.receiveShadow = true;
  return mesh;
}

function edgeMaterial(): THREE.MeshStandardMaterial {
  const material = pbr(palette.line, 0.48, 0.02);
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.polygonOffsetUnits = -2;
  return material;
}

export function buildTrackMeshes(track: TrackLayout): THREE.Group {
  const group = new THREE.Group();
  group.name = `track_${track.id}`;
  const road = createRoadMaterial();
  group.userData.roadMaterial = road;
  group.userData.roadSurfaceOffsetM = ROAD_SURFACE_OFFSET_M;
  const verge = pbr(0x6e6a62, 0.96, 0.02);
  const edge = edgeMaterial();
  const vergeOuter = track.barrierOffsetM + 12;
  const vergeHeight = (sample: TrackSample, lateralM: number) => corridorHeightM(sample, lateralM, track.barrierOffsetM, 0);
  const roadHeight = (sample: TrackSample, lateralM: number) => crossSectionHeightM(sample, lateralM, ROAD_SURFACE_OFFSET_M);
  const lineHeight = (sample: TrackSample, lateralM: number) => crossSectionHeightM(sample, lateralM, ROAD_SURFACE_OFFSET_M + EDGE_RAISE_M);
  group.add(buildRibbon(track, (sample) => {
    const half = sampleHalfWidthM(track, sample);
    return [vergeOuter, half];
  }, vergeHeight, verge, "road_verge_left"));
  group.add(buildRibbon(track, (sample) => {
    const half = sampleHalfWidthM(track, sample);
    return [-half, -vergeOuter];
  }, vergeHeight, verge, "road_verge_right"));
  group.add(buildRibbon(track, (sample) => {
    const half = sampleHalfWidthM(track, sample);
    return [half, -half];
  }, roadHeight, road, "road_asphalt"));
  group.add(buildRibbon(track, (sample) => {
    const half = sampleHalfWidthM(track, sample);
    return [half, half - EDGE_LINE_WIDTH_M];
  }, lineHeight, edge, "road_edge_left"));
  group.add(buildRibbon(track, (sample) => {
    const half = sampleHalfWidthM(track, sample);
    return [-(half - EDGE_LINE_WIDTH_M), -half];
  }, lineHeight, edge, "road_edge_right"));
  group.add(kerbMeshes(track));
  group.add(armco(track, 1));
  group.add(armco(track, -1));
  if (track.samples.length >= 2) group.add(startFinish(track));
  if (track.closed !== false && track.samples.length >= 2) group.add(pitLaneMesh(track));
  return group;
}

function pitLaneMesh(track: TrackLayout): THREE.Mesh {
  const pit = synthesizePitLane(track);
  const sign = pitSideSign(pit.side);
  const inner = sign * (track.roadHalfWidthM + 0.4);
  const outer = sign * (pit.laneOffsetM + pit.laneHalfWidthM);
  const lat0 = Math.max(inner, outer);
  const lat1 = Math.min(inner, outer);
  return buildRibbon(
    track,
    () => [lat0, lat1],
    (sample, lateralM) => crossSectionHeightM(sample, lateralM, ROAD_SURFACE_OFFSET_M),
    pbr(0x3a3f48, 0.86, 0.04),
    "pit_lane",
  );
}
