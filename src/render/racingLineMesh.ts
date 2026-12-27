import * as THREE from "three";
import { generateRacingLine, racingLineColor } from "../track/racingLine";
import type { TrackLayout } from "../track/types";
import { toWorld } from "./coords";

export function buildRacingLineMesh(track: TrackLayout): THREE.Group {
  const line = generateRacingLine(track);
  const group = new THREE.Group();
  group.name = "racing_line";
  const half = 0.18;
  for (let i = 0; i < line.points.length - (track.closed === false ? 1 : 0); i += 1) {
    const a = line.points[i];
    const b = line.points[(i + 1) % line.points.length];
    const dx = b.xM - a.xM;
    const dy = b.yM - a.yM;
    const len = Math.hypot(dx, dy);
    if (len < 0.05) continue;
    const geom = new THREE.PlaneGeometry(len, half * 2);
    const mat = new THREE.MeshBasicMaterial({
      color: racingLineColor(a.phase),
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geom, mat);
    const midX = (a.xM + b.xM) * 0.5;
    const midY = (a.yM + b.yM) * 0.5;
    const elev = (a.elevationM + b.elevationM) * 0.5;
    mesh.position.copy(toWorld(midX, midY, elev + 0.03));
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.atan2(dy, dx);
    group.add(mesh);
  }
  return group;
}
