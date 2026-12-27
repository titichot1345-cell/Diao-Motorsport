import * as THREE from "three";
import type { TrackLayout } from "../track/types";
import { EDGE_LINE_WIDTH_M, KERB_HEIGHT_M, KERB_STRIPE_M } from "../track/environmentSpec";
import { pitSideSign, synthesizePitLane } from "../track/pitLane";
import { pbr, palette } from "./materials";
import { toWorld } from "./coords";

function ribbon(
  track: TrackLayout,
  innerLat: number,
  outerLat: number,
  yOffset: number,
  material: THREE.Material,
): THREE.Mesh {
  const samples = track.samples;
  const n = samples.length;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i += 1) {
    const sample = samples[track.closed === false ? Math.min(i, n - 1) : i % n];
    const y = sample.elevationM + yOffset;
    const inner = toWorld(
      sample.position.x + sample.normal.x * innerLat,
      sample.position.y + sample.normal.y * innerLat,
      y,
    );
    const outer = toWorld(
      sample.position.x + sample.normal.x * outerLat,
      sample.position.y + sample.normal.y * outerLat,
      y,
    );
    positions.push(inner.x, inner.y, inner.z, outer.x, outer.y, outer.z);
    normals.push(0, 1, 0, 0, 1, 0);
    const u = i / n;
    uvs.push(0, u, 1, u);
  }

  for (let i = 0; i < n; i += 1) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

function kerbMeshes(track: TrackLayout): THREE.Group {
  const group = new THREE.Group();
  group.name = "kerbs_3d";
  const matA = pbr(palette.kerbA, 0.62, 0.04);
  const matB = pbr(palette.kerbB, 0.58, 0.04);
  const n = track.samples.length;
  const stripeEvery = Math.max(1, Math.round(KERB_STRIPE_M / Math.max(0.4, track.lengthM / n)));
  for (let i = 0; i < n; i += 1) {
    const sample = track.samples[i];
    if (!sample.kerb) continue;
    if (track.closed === false && i === n - 1) continue;
    const next = track.samples[(i + 1) % n];
    const side = sample.curvature >= 0 ? 1 : -1;
    const inner = track.roadHalfWidthM;
    const outer = track.roadHalfWidthM + track.kerbWidthM;
    const y0 = sample.elevationM;
    const y1 = next.elevationM;
    const a0 = toWorld(sample.position.x + sample.normal.x * side * inner, sample.position.y + sample.normal.y * side * inner, y0);
    const a1 = toWorld(sample.position.x + sample.normal.x * side * outer, sample.position.y + sample.normal.y * side * outer, y0 + KERB_HEIGHT_M);
    const b0 = toWorld(next.position.x + next.normal.x * side * inner, next.position.y + next.normal.y * side * inner, y1);
    const b1 = toWorld(next.position.x + next.normal.x * side * outer, next.position.y + next.normal.y * side * outer, y1 + KERB_HEIGHT_M);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([a0.x, a0.y, a0.z, a1.x, a1.y, a1.z, b0.x, b0.y, b0.z, b1.x, b1.y, b1.z], 3),
    );
    geometry.setIndex([0, 1, 2, 1, 3, 2]);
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
  const samples = track.samples;
  const n = samples.length;
  const lat = track.barrierOffsetM * side;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= n; i += 1) {
    const sample = samples[track.closed === false ? Math.min(i, n - 1) : i % n];
    const base = toWorld(
      sample.position.x + sample.normal.x * lat,
      sample.position.y + sample.normal.y * lat,
      sample.elevationM + 0.28,
    );
    const top = base.clone();
    top.y = sample.elevationM + 0.78;
    positions.push(base.x, base.y, base.z, top.x, top.y, top.z);
  }
  for (let i = 0; i < n; i += 1) {
    const a = i * 2;
    if (side > 0) indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    else indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, pbr(palette.barrier, 0.38, 0.62));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  const postMat = pbr(palette.barrierPost, 0.45, 0.55);
  const step = Math.max(4, Math.round(track.samples.length / 220));
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.07, 0.85, 6), postMat, Math.ceil(n / step));
  const dummy = new THREE.Object3D();
  let count = 0;
  for (let i = 0; i < n; i += step) {
    const sample = track.samples[i];
    dummy.position.copy(
      toWorld(
        sample.position.x + sample.normal.x * lat,
        sample.position.y + sample.normal.y * lat,
        sample.elevationM + 0.42,
      ),
    );
    dummy.updateMatrix();
    posts.setMatrixAt(count, dummy.matrix);
    count += 1;
  }
  posts.count = count;
  posts.castShadow = true;
  group.add(posts);
  return group;
}

function startLine(track: TrackLayout): THREE.Mesh {
  const gate = track.checkpoints[0];
  const half = track.roadHalfWidthM;
  const y = gate.elevationM + 0.025;
  const a = toWorld(gate.position.x + gate.normal.x * half, gate.position.y + gate.normal.y * half, y);
  const b = toWorld(gate.position.x - gate.normal.x * half, gate.position.y - gate.normal.y * half, y);
  const c = toWorld(
    gate.position.x + gate.tangent.x * 1.0 + gate.normal.x * half,
    gate.position.y + gate.tangent.y * 1.0 + gate.normal.y * half,
    y,
  );
  const d = toWorld(
    gate.position.x + gate.tangent.x * 1.0 - gate.normal.x * half,
    gate.position.y + gate.tangent.y * 1.0 - gate.normal.y * half,
    y,
  );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z], 3));
  geometry.setIndex([0, 1, 2, 1, 3, 2]);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, pbr(palette.line, 0.55, 0.02));
}

export function buildTrackMeshes(track: TrackLayout): THREE.Group {
  const group = new THREE.Group();
  group.name = `track_${track.id}`;
  const roadHalf = track.roadHalfWidthM;
  const runoff = track.barrierOffsetM;
  group.add(ribbon(track, runoff, -runoff, 0.004, pbr(palette.grass, 0.94, 0.02)));
  group.add(ribbon(track, roadHalf, -roadHalf, 0.018, pbr(palette.asphalt, 0.88, 0.04)));
  group.add(ribbon(track, 1.15, -1.15, 0.02, pbr(palette.racingLine, 0.9, 0.03)));
  const line = EDGE_LINE_WIDTH_M;
  group.add(ribbon(track, roadHalf, roadHalf - line, 0.022, pbr(palette.line, 0.5, 0.02)));
  group.add(ribbon(track, -(roadHalf - line), -roadHalf, 0.022, pbr(palette.line, 0.5, 0.02)));
  group.add(kerbMeshes(track));
  group.add(armco(track, 1));
  group.add(armco(track, -1));
  group.add(startLine(track));
  if (track.closed !== false) group.add(pitLaneMesh(track));
  return group;
}

function pitLaneMesh(track: TrackLayout): THREE.Mesh {
  const pit = synthesizePitLane(track);
  const sign = pitSideSign(pit.side);
  const inner = sign * (track.roadHalfWidthM + 0.4);
  const outer = sign * (pit.laneOffsetM + pit.laneHalfWidthM);
  return ribbon(track, inner, outer, 0.016, pbr(0x3a3f48, 0.86, 0.04));
}
