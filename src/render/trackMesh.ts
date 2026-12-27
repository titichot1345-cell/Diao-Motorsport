import * as THREE from "three";
import type { TrackLayout } from "../track/types";
import { clay, palette } from "./materials";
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
    const sample = samples[i % n];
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
  const matA = clay(palette.kerbA, 0.8);
  const matB = clay(palette.kerbB, 0.8);
  const n = track.samples.length;
  for (let i = 0; i < n; i += 1) {
    const sample = track.samples[i];
    if (!sample.kerb) continue;
    const next = track.samples[(i + 1) % n];
    const side = sample.curvature >= 0 ? 1 : -1;
    const inner = track.roadHalfWidthM;
    const outer = track.roadHalfWidthM + track.kerbWidthM;
    const a0 = toWorld(
      sample.position.x + sample.normal.x * side * inner,
      sample.position.y + sample.normal.y * side * inner,
      sample.elevationM + 0.03,
    );
    const a1 = toWorld(
      sample.position.x + sample.normal.x * side * outer,
      sample.position.y + sample.normal.y * side * outer,
      sample.elevationM + 0.03,
    );
    const b0 = toWorld(
      next.position.x + next.normal.x * side * inner,
      next.position.y + next.normal.y * side * inner,
      next.elevationM + 0.03,
    );
    const b1 = toWorld(
      next.position.x + next.normal.x * side * outer,
      next.position.y + next.normal.y * side * outer,
      next.elevationM + 0.03,
    );
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([a0.x, a0.y, a0.z, a1.x, a1.y, a1.z, b0.x, b0.y, b0.z, b1.x, b1.y, b1.z], 3),
    );
    geometry.setIndex([0, 1, 2, 1, 3, 2]);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, i % 2 === 0 ? matA : matB);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

function barrierWall(track: TrackLayout, side: 1 | -1): THREE.Mesh {
  const samples = track.samples;
  const n = samples.length;
  const lat = track.barrierOffsetM * side;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= n; i += 1) {
    const sample = samples[i % n];
    const base = toWorld(
      sample.position.x + sample.normal.x * lat,
      sample.position.y + sample.normal.y * lat,
      sample.elevationM,
    );
    const top = base.clone();
    top.y = sample.elevationM + 1.35;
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
  const mesh = new THREE.Mesh(geometry, clay(palette.barrier, 0.9));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function startLine(track: TrackLayout): THREE.Mesh {
  const gate = track.checkpoints[0];
  const half = track.roadHalfWidthM;
  const y = gate.elevationM + 0.04;
  const a = toWorld(gate.position.x + gate.normal.x * half, gate.position.y + gate.normal.y * half, y);
  const b = toWorld(gate.position.x - gate.normal.x * half, gate.position.y - gate.normal.y * half, y);
  const c = toWorld(
    gate.position.x + gate.tangent.x * 1.2 + gate.normal.x * half,
    gate.position.y + gate.tangent.y * 1.2 + gate.normal.y * half,
    y,
  );
  const d = toWorld(
    gate.position.x + gate.tangent.x * 1.2 - gate.normal.x * half,
    gate.position.y + gate.tangent.y * 1.2 - gate.normal.y * half,
    y,
  );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z], 3));
  geometry.setIndex([0, 1, 2, 1, 3, 2]);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, clay(palette.line, 0.7));
}

export function buildTrackMeshes(track: TrackLayout): THREE.Group {
  const group = new THREE.Group();
  group.name = `track_${track.id}`;
  const roadHalf = track.roadHalfWidthM;
  const runoff = track.barrierOffsetM;
  group.add(ribbon(track, runoff, -runoff, 0.005, clay(palette.grassDark, 0.95)));
  group.add(ribbon(track, roadHalf, -roadHalf, 0.02, clay(palette.asphalt, 0.92)));
  group.add(kerbMeshes(track));
  group.add(barrierWall(track, 1));
  group.add(barrierWall(track, -1));
  group.add(barrierPosts(track));
  group.add(startLine(track));
  return group;
}

function barrierPosts(track: TrackLayout): THREE.Group {
  const group = new THREE.Group();
  const material = clay(palette.barrierPost, 0.88);
  const step = Math.max(6, Math.round(track.samples.length / 180));
  for (let i = 0; i < track.samples.length; i += step) {
    const sample = track.samples[i];
    for (const side of [1, -1] as const) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.45, 7), material);
      const lat = track.barrierOffsetM * side;
      post.position.copy(
        toWorld(
          sample.position.x + sample.normal.x * lat,
          sample.position.y + sample.normal.y * lat,
          sample.elevationM + 0.72,
        ),
      );
      post.castShadow = true;
      group.add(post);
    }
  }
  return group;
}
