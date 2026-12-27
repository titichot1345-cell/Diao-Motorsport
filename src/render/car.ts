import * as THREE from "three";
import type { VehicleState } from "../physics/types";
import { clay, palette } from "./materials";
import { headingToYaw, toWorld } from "./coords";

export interface CarView {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheels: THREE.Object3D[];
  wheelAngleRad: number;
}

function wheelMesh(): THREE.Group {
  const group = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.28, 14), clay(palette.wheel, 0.78));
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 10), clay(palette.rim, 0.55));
  rim.rotation.z = Math.PI / 2;
  group.add(tire, rim);
  return group;
}

export function createCarView(): CarView {
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.72, 2.5, 6, 12), clay(palette.carBody, 0.72));
  body.rotation.z = Math.PI / 2;
  body.scale.set(1, 1, 1.15);
  body.position.set(0.05, 0.52, 0);
  body.castShadow = true;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), clay(palette.carAccent, 0.7));
  nose.scale.set(1.35, 0.55, 1.05);
  nose.position.set(1.7, 0.4, 0);
  nose.castShadow = true;
  const cabin = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), clay(palette.carDark, 0.65));
  cabin.scale.set(1.15, 0.7, 0.95);
  cabin.position.set(-0.15, 0.95, 0);
  cabin.castShadow = true;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 1.55), clay(palette.carAccent, 0.7));
  wing.position.set(-1.85, 0.95, 0);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.42), clay(palette.carDark, 0.6));
  plate.position.set(-1.7, 0.78, 0);

  const wheels: THREE.Object3D[] = [];
  const frontWheels: THREE.Object3D[] = [];
  const placements: Array<[number, number, boolean]> = [
    [1.28, 0.82, true],
    [1.28, -0.82, true],
    [-1.34, 0.82, false],
    [-1.34, -0.82, false],
  ];
  for (const [x, z, front] of placements) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.33, z);
    const spin = wheelMesh();
    pivot.add(spin);
    root.add(pivot);
    wheels.push(spin);
    if (front) frontWheels.push(pivot);
  }

  root.add(body, nose, cabin, wing, plate);
  return { root, wheels, frontWheels, wheelAngleRad: 0 };
}

export function syncCarView(view: CarView, state: VehicleState, dtS: number): void {
  const pos = toWorld(state.xM, state.yM, 0);
  view.root.position.copy(pos);
  view.root.rotation.y = headingToYaw(state.headingRad);
  for (const pivot of view.frontWheels) {
    pivot.rotation.y = state.steerRad;
  }
  const stepS = Number.isFinite(dtS) && dtS > 0 ? dtS : 0;
  view.wheelAngleRad -= state.wheelOmegaRadS * stepS;
  for (const wheel of view.wheels) {
    wheel.rotation.x = view.wheelAngleRad;
  }
}
