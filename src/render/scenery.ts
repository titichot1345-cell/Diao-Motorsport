import * as THREE from "three";
import type { TrackLayout } from "../track/types";
import { clay, palette } from "./materials";
import { toWorld } from "./coords";

function tree(x: number, y: number, elevationM: number, scale = 1): THREE.Group {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.3 * scale, 1.4 * scale, 7), clay(palette.treeTrunk));
  trunk.position.y = 0.7 * scale;
  trunk.castShadow = true;
  const crown = new THREE.Mesh(new THREE.SphereGeometry(1.15 * scale, 10, 8), clay(palette.treeLeaf, 0.92));
  crown.position.y = 1.9 * scale;
  crown.castShadow = true;
  group.add(trunk, crown);
  const pos = toWorld(x, y, elevationM);
  group.position.copy(pos);
  return group;
}

function grandstand(x: number, y: number, elevationM: number, yaw: number): THREE.Group {
  const group = new THREE.Group();
  for (let i = 0; i < 4; i += 1) {
    const row = new THREE.Mesh(new THREE.BoxGeometry(16, 0.7, 1.6), clay(palette.stand, 0.88));
    row.position.set(0, 0.4 + i * 0.7, -i * 1.3);
    row.castShadow = true;
    row.receiveShadow = true;
    group.add(row);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.18, 6.2), clay(palette.carAccent, 0.8));
  roof.position.set(0, 3.3, -2.2);
  roof.castShadow = true;
  group.add(roof);
  group.position.copy(toWorld(x, y, elevationM));
  group.rotation.y = yaw;
  return group;
}

export function buildScenery(track: TrackLayout): THREE.Group {
  const group = new THREE.Group();
  group.name = `scenery_${track.id}`;
  const n = track.samples.length;
  const step = Math.max(10, Math.round(n / 90));
  for (let i = 0; i < n; i += step) {
    const sample = track.samples[i];
    const side = i % (step * 2) === 0 ? 1 : -1;
    const lat = track.barrierOffsetM + 6 + (i % 3);
    group.add(
      tree(
        sample.position.x + sample.normal.x * side * lat,
        sample.position.y + sample.normal.y * side * lat,
        sample.elevationM,
        0.85 + (i % 5) * 0.08,
      ),
    );
  }

  const start = track.samples[Math.min(8, track.samples.length - 1)];
  group.add(
    grandstand(
      start.position.x - start.normal.x * (track.barrierOffsetM + 10),
      start.position.y - start.normal.y * (track.barrierOffsetM + 10),
      start.elevationM,
      Math.atan2(start.tangent.y, start.tangent.x) + Math.PI,
    ),
  );

  const spanX = track.bounds.maxX - track.bounds.minX;
  const spanY = track.bounds.maxY - track.bounds.minY;
  const radius = Math.max(620, Math.hypot(spanX, spanY) * 0.75 + track.barrierOffsetM + 80);
  const cx = (track.bounds.minX + track.bounds.maxX) / 2;
  const cy = (track.bounds.minY + track.bounds.maxY) / 2;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), clay(palette.grass, 0.96));
  ground.rotation.x = -Math.PI / 2;
  const groundPos = toWorld(cx, cy, track.bounds.minElevationM - 0.08);
  ground.position.copy(groundPos);
  ground.receiveShadow = true;
  group.add(ground);
  return group;
}
