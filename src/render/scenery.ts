import * as THREE from "three";
import type { TrackLayout } from "../track/types";
import { layoutBrakeBoards } from "../track/brakeBoardLayout";
import { GANTRY_CLEARANCE_M } from "../track/environmentSpec";
import { pbr, palette } from "./materials";
import { toWorld } from "./coords";
import { crossSectionHeightM, sampleHalfWidthM } from "./roadProfile";
import { buildTerrainMesh, createContourSampler, type ContourScratch } from "./terrainField";

function makeTreeTexture(): THREE.CanvasTexture | THREE.DataTexture {
  if (typeof document === "undefined") {
    const data = new Uint8Array([36, 61, 34, 255]);
    const tex = new THREE.DataTexture(data, 1, 1);
    tex.needsUpdate = true;
    return tex;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const data = new Uint8Array([36, 61, 34, 255]);
    const tex = new THREE.DataTexture(data, 1, 1);
    tex.needsUpdate = true;
    return tex;
  }
  ctx.clearRect(0, 0, 64, 128);
  ctx.fillStyle = "#3a2a1c";
  ctx.fillRect(29, 78, 6, 50);
  ctx.fillStyle = "#243D22";
  ctx.beginPath();
  ctx.moveTo(32, 8);
  ctx.lineTo(58, 86);
  ctx.lineTo(6, 86);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#35522C";
  ctx.beginPath();
  ctx.moveTo(32, 22);
  ctx.lineTo(52, 78);
  ctx.lineTo(12, 78);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function instancedTrees(track: TrackLayout, sampleAt: (x: number, y: number, out: ContourScratch) => void): THREE.InstancedMesh {
  const texture = makeTreeTexture();
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.9,
    metalness: 0,
  });
  const geo = new THREE.PlaneGeometry(3.2, 7.4);
  const maxCount = Math.min(1800, Math.max(80, Math.round(track.lengthM / 4)));
  const mesh = new THREE.InstancedMesh(geo, material, maxCount);
  mesh.name = "treeline";
  mesh.castShadow = false;
  const dummy = new THREE.Object3D();
  const scratch: ContourScratch = { heightM: 0, distM: 0, lateralM: 0 };
  const n = track.samples.length;
  const step = Math.max(2, Math.round(n / Math.min(maxCount / 2, 700)));
  let count = 0;
  for (let i = 0; i < n && count < maxCount; i += step) {
    const sample = track.samples[i];
    for (const side of [1, -1] as const) {
      if (count >= maxCount) break;
      const lat = track.barrierOffsetM + 7 + ((i + side + 3) % 5);
      const x = sample.position.x + sample.normal.x * side * lat;
      const y = sample.position.y + sample.normal.y * side * lat;
      sampleAt(x, y, scratch);
      dummy.position.copy(toWorld(x, y, scratch.heightM + 3.7));
      dummy.rotation.set(0, Math.atan2(sample.tangent.x, sample.tangent.y) + (side > 0 ? 0.2 : -0.2), 0);
      dummy.scale.setScalar(0.85 + ((i + side) % 5) * 0.06);
      dummy.updateMatrix();
      mesh.setMatrixAt(count, dummy.matrix);
      count += 1;
    }
  }
  mesh.count = count;
  mesh.userData.instanceCount = count;
  return mesh;
}

function grandstand(x: number, y: number, elevationM: number, yaw: number): THREE.Group {
  const group = new THREE.Group();
  group.name = "grandstand";
  for (let i = 0; i < 6; i += 1) {
    const row = new THREE.Mesh(new THREE.BoxGeometry(22, 0.55, 1.5), pbr(palette.stand, 0.7, 0.12));
    row.position.set(0, 0.35 + i * 0.55, -i * 1.25);
    row.castShadow = true;
    row.receiveShadow = true;
    group.add(row);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(23, 0.16, 8.2), pbr(0x6d7278, 0.45, 0.35));
  roof.position.set(0, 4.1, -3.1);
  roof.castShadow = true;
  group.add(roof);
  group.position.copy(toWorld(x, y, elevationM));
  group.rotation.y = yaw;
  return group;
}

function startGantry(track: TrackLayout): THREE.Group {
  const group = new THREE.Group();
  group.name = "start_gantry";
  const start = track.samples[0];
  const half = sampleHalfWidthM(track, start) + 1.4;
  const leftH = crossSectionHeightM(start, half);
  const rightH = crossSectionHeightM(start, -half);
  const beamY = Math.max(leftH, rightH) + GANTRY_CLEARANCE_M;
  const postMat = pbr(0x6a7076, 0.4, 0.55);
  const feet = [
    { lat: half, ground: leftH },
    { lat: -half, ground: rightH },
  ];
  const worlds: THREE.Vector3[] = [];
  for (const foot of feet) {
    const world = toWorld(
      start.position.x + start.normal.x * foot.lat,
      start.position.y + start.normal.y * foot.lat,
      0,
    );
    const height = Math.max(0.4, beamY - foot.ground);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, height, 0.28), postMat);
    post.position.set(world.x, (foot.ground + beamY) * 0.5, world.z);
    post.castShadow = true;
    group.add(post);
    worlds.push(world);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 0.4, 0.35, 0.7), postMat);
  const mid = worlds[0].clone().add(worlds[1]).multiplyScalar(0.5);
  beam.position.set(mid.x, beamY, mid.z);
  beam.rotation.y = Math.atan2(start.tangent.x, start.tangent.y);
  beam.castShadow = true;
  group.add(beam);
  for (let i = 0; i < 5; i += 1) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.28, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x220808, emissive: 0xff2020, emissiveIntensity: 0.15, roughness: 0.35 }),
    );
    lamp.position.set(mid.x + (i - 2) * 0.55, beamY - 0.15, mid.z);
    group.add(lamp);
  }
  group.userData.clearanceM = GANTRY_CLEARANCE_M;
  return group;
}

function pitComplex(track: TrackLayout, sampleAt: (x: number, y: number, out: ContourScratch) => void): THREE.Group {
  const group = new THREE.Group();
  group.name = "pit_complex";
  const start = track.samples[0];
  const side = -1;
  const lat = track.roadHalfWidthM + 18;
  const x = start.position.x + start.normal.x * side * lat;
  const y = start.position.y + start.normal.y * side * lat;
  const scratch: ContourScratch = { heightM: 0, distM: 0, lateralM: 0 };
  sampleAt(x, y, scratch);
  const pit = new THREE.Mesh(new THREE.BoxGeometry(8, 0.04, 90), pbr(palette.pit, 0.86, 0.04));
  pit.position.copy(toWorld(x, y, scratch.heightM + 0.02));
  pit.rotation.y = Math.atan2(start.tangent.x, start.tangent.y);
  pit.receiveShadow = true;
  group.add(pit);

  const bx = start.position.x + start.normal.x * side * (lat + 12);
  const by = start.position.y + start.normal.y * side * (lat + 12);
  sampleAt(bx, by, scratch);
  const building = new THREE.Mesh(new THREE.BoxGeometry(10, 4.2, 36), pbr(palette.building, 0.62, 0.08));
  building.position.copy(toWorld(bx, by, scratch.heightM + 2.1));
  building.rotation.y = pit.rotation.y;
  building.castShadow = true;
  building.receiveShadow = true;
  group.add(building);
  return group;
}

function brakeBoards(track: TrackLayout): THREE.Group {
  const group = new THREE.Group();
  group.name = "brake_boards";
  const boards = layoutBrakeBoards(track);
  const postMat = pbr(0x4a4e52, 0.5, 0.3);
  for (const board of boards) {
    const side = board.side === "left" ? 1 : -1;
    const lat = sampleHalfWidthM(track, board.sample) + track.kerbWidthM + 1.6;
    const ground = crossSectionHeightM(board.sample, side * lat);
    const pos = toWorld(
      board.sample.position.x + board.sample.normal.x * side * lat,
      board.sample.position.y + board.sample.normal.y * side * lat,
      ground,
    );
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6), postMat);
    post.position.copy(pos);
    post.position.y += 0.55;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.7, 0.05), pbr(0xf4f4f4, 0.55, 0.02));
    plate.position.copy(pos);
    plate.position.y += 1.15;
    plate.rotation.y = Math.atan2(board.sample.tangent.x, board.sample.tangent.y) + (side > 0 ? 0.25 : -0.25);
    plate.userData.distanceM = board.distanceBeforeTurnInM;
    group.add(post, plate);
  }
  group.userData.boardCount = boards.length;
  return group;
}

export function buildScenery(track: TrackLayout): THREE.Group {
  const group = new THREE.Group();
  group.name = `scenery_${track.id}`;
  const sampleAt = createContourSampler(track);
  const terrain = buildTerrainMesh(track, sampleAt);
  group.add(terrain);
  const trees = instancedTrees(track, sampleAt);
  group.add(trees);
  group.userData.treeInstances = trees.userData.instanceCount ?? trees.count;

  const start = track.samples[Math.min(8, track.samples.length - 1)];
  const standX = start.position.x - start.normal.x * (track.barrierOffsetM + 12);
  const standY = start.position.y - start.normal.y * (track.barrierOffsetM + 12);
  const scratch: ContourScratch = { heightM: start.elevationM, distM: 0, lateralM: 0 };
  sampleAt(standX, standY, scratch);
  group.add(
    grandstand(
      standX,
      standY,
      scratch.heightM,
      Math.atan2(start.tangent.y, start.tangent.x) + Math.PI,
    ),
  );
  group.add(startGantry(track));
  group.add(pitComplex(track, sampleAt));
  const boards = brakeBoards(track);
  group.add(boards);
  group.userData.brakeBoards = boards.userData.boardCount ?? 0;
  return group;
}
