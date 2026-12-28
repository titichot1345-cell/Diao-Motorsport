import * as THREE from "three";
import type { TrackLayout, TrackSample } from "../track/types";
import { layoutBrakeBoards } from "../track/brakeBoardLayout";
import { GANTRY_CLEARANCE_M } from "../track/environmentSpec";
import { stationIndex } from "../track/query";
import { pbr, palette } from "./materials";
import { toWorld } from "./coords";
import { crossSectionHeightM, sampleHalfWidthM } from "./roadProfile";
import { buildTerrainMesh, createContourSampler, type ContourScratch } from "./terrainField";
import {
  QUALITY_PROFILES,
  type LodBands,
} from "./qualityScaler";
import {
  anchorsOfKind,
  planTracksideAnchors,
  resolveAnchorTier,
  type SceneryAnchor,
  type TreeVariant,
} from "./sceneryPlan";
import {
  grandstandGeometry,
  grassGeometry,
  marshalGeometry,
  sceneryMaterial,
  treeGeometry,
  type MeshTier,
} from "./sceneryGeometry";

const TREE_VARIANTS: readonly TreeVariant[] = ["conifer", "deciduous", "palm", "urban"];

interface LodBatch {
  anchors: SceneryAnchor[];
  near: THREE.InstancedMesh;
  mid: THREE.InstancedMesh;
  far: THREE.InstancedMesh;
  faceFar: boolean;
  densityKind: boolean;
}

export interface SceneryLodHandle {
  update(cameraX: number, cameraTrackY: number, bands: LodBands, foliageDensity: number): void;
}

function makeInstanced(geometry: THREE.BufferGeometry, capacity: number, castShadow: boolean): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, sceneryMaterial(), Math.max(1, capacity));
  mesh.count = 0;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

class SceneryLod implements SceneryLodHandle {
  private readonly batches: LodBatch[] = [];
  private readonly position = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3(1, 1, 1);
  private readonly matrix = new THREE.Matrix4();
  private readonly axisY = new THREE.Vector3(0, 1, 0);

  add(parent: THREE.Object3D, name: string, anchors: SceneryAnchor[], geometryFor: (tier: MeshTier) => THREE.BufferGeometry, faceFar: boolean, densityKind: boolean, castNear: boolean): void {
    if (anchors.length === 0) return;
    const group = new THREE.Group();
    group.name = name;
    const batch: LodBatch = {
      anchors,
      near: makeInstanced(geometryFor("near"), anchors.length, castNear),
      mid: makeInstanced(geometryFor("mid"), anchors.length, false),
      far: makeInstanced(geometryFor("far"), anchors.length, false),
      faceFar,
      densityKind,
    };
    batch.near.name = `${name}_near`;
    batch.mid.name = `${name}_mid`;
    batch.far.name = `${name}_far`;
    group.add(batch.near, batch.mid, batch.far);
    parent.add(group);
    this.batches.push(batch);
  }

  update(cameraX: number, cameraTrackY: number, bands: LodBands, foliageDensity: number): void {
    const cameraZ = -cameraTrackY;
    for (const batch of this.batches) {
      let nearCount = 0;
      let midCount = 0;
      let farCount = 0;
      const density = batch.densityKind ? foliageDensity : 1;
      for (let i = 0; i < batch.anchors.length; i += 1) {
        const anchor = batch.anchors[i];
        const tier = resolveAnchorTier(i, anchor.xM, anchor.yM, cameraX, cameraTrackY, bands, density);
        if (tier === "culled") continue;
        const yaw = tier === "far" && batch.faceFar
          ? Math.atan2(cameraX - anchor.xM, cameraZ + anchor.yM)
          : anchor.yawRad;
        if (tier === "near") {
          this.write(batch.near, nearCount, anchor, yaw);
          nearCount += 1;
        } else if (tier === "mid") {
          this.write(batch.mid, midCount, anchor, yaw);
          midCount += 1;
        } else {
          this.write(batch.far, farCount, anchor, yaw);
          farCount += 1;
        }
      }
      this.commit(batch.near, nearCount);
      this.commit(batch.mid, midCount);
      this.commit(batch.far, farCount);
    }
  }

  private write(mesh: THREE.InstancedMesh, index: number, anchor: SceneryAnchor, yaw: number): void {
    this.position.set(anchor.xM, anchor.heightM, -anchor.yM);
    this.quaternion.setFromAxisAngle(this.axisY, yaw);
    this.scale.setScalar(anchor.scale);
    this.matrix.compose(this.position, this.quaternion, this.scale);
    mesh.setMatrixAt(index, this.matrix);
  }

  private commit(mesh: THREE.InstancedMesh, count: number): void {
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
  }
}

function gantryAt(track: TrackLayout, start: TrackSample, name: string): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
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

function timingGantries(track: TrackLayout): THREE.Group {
  const group = new THREE.Group();
  group.name = "timing_gantries";
  if (track.lengthM < 1800 || track.samples.length < 4) return group;
  for (const fraction of [0.34, 0.67]) {
    const sample = track.samples[stationIndex(track, track.lengthM * fraction)];
    if (!sample) continue;
    group.add(gantryAt(track, sample, `timing_gantry_${Math.round(fraction * 100)}`));
  }
  return group;
}

function pitComplex(
  anchor: SceneryAnchor,
  sampleAt: (x: number, y: number, out: ContourScratch) => void,
): THREE.Group {
  const group = new THREE.Group();
  group.name = "pit_complex";
  const pit = new THREE.Mesh(new THREE.BoxGeometry(8, 0.04, 90), pbr(palette.pit, 0.86, 0.04));
  pit.position.copy(toWorld(anchor.xM, anchor.yM, anchor.heightM + 0.02));
  pit.rotation.y = anchor.yawRad;
  pit.receiveShadow = true;
  group.add(pit);

  const bx = anchor.xM + anchor.outXM * 12;
  const by = anchor.yM + anchor.outYM * 12;
  const scratch: ContourScratch = { heightM: anchor.heightM, distM: 0, lateralM: 0 };
  sampleAt(bx, by, scratch);
  const building = new THREE.Mesh(new THREE.BoxGeometry(10, 4.2, 36), pbr(palette.building, 0.62, 0.08));
  building.position.copy(toWorld(bx, by, scratch.heightM + 2.1));
  building.rotation.y = anchor.yawRad;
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
  group.add(buildTerrainMesh(track, sampleAt));
  const anchors = planTracksideAnchors(track, sampleAt);
  const lod = new SceneryLod();

  const treeline = new THREE.Group();
  treeline.name = "treeline";
  group.add(treeline);
  for (const variant of TREE_VARIANTS) {
    const trees = anchors.filter((anchor) => anchor.kind === "tree" && anchor.variant === variant);
    lod.add(treeline, `treeline_${variant}`, trees, (tier) => treeGeometry(variant, tier), true, true, true);
  }

  const grass = anchorsOfKind(anchors, "grass");
  lod.add(group, "grass", grass, grassGeometry, true, true, false);
  lod.add(group, "grandstand", anchorsOfKind(anchors, "grandstand"), grandstandGeometry, true, false, true);
  lod.add(group, "marshal_posts", anchorsOfKind(anchors, "marshal"), marshalGeometry, true, false, true);

  const pit = anchors.find((anchor) => anchor.kind === "pit");
  if (pit) group.add(pitComplex(pit, sampleAt));
  group.add(gantryAt(track, track.samples[0], "start_gantry"));
  group.add(timingGantries(track));
  const boards = brakeBoards(track);
  group.add(boards);

  const start = track.startPose.position;
  const high = QUALITY_PROFILES.high;
  lod.update(start.x, start.y, { nearM: high.lodNearM, midM: high.lodMidM, farM: high.lodFarM }, high.foliageDensity);

  group.userData.lod = lod;
  group.userData.treeInstances = anchors.filter((anchor) => anchor.kind === "tree").length;
  group.userData.grassInstances = grass.length;
  group.userData.brakeBoards = boards.userData.boardCount ?? 0;
  return group;
}
