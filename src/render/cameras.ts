import * as THREE from "three";
import type { VehicleState } from "../physics/types";
import type { CameraMode } from "../ui/hud";
import { headingToYaw, toWorld } from "./coords";

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  mode: CameraMode = "chase";
  private readonly chasePos = new THREE.Vector3();
  private readonly chaseLook = new THREE.Vector3();

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 2400);
    this.camera.position.set(-8, 4, 6);
  }

  cycle(): CameraMode {
    this.mode = this.mode === "chase" ? "hood" : this.mode === "hood" ? "overhead" : "chase";
    return this.mode;
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  setFar(far: number): void {
    this.camera.far = far;
    this.camera.updateProjectionMatrix();
  }

  resetChase(): void {
    this.chasePos.set(0, 0, 0);
    this.chaseLook.set(0, 0, 0);
  }

  update(state: VehicleState, dtS: number, elevationM = 0): void {
    const car = toWorld(state.xM, state.yM, elevationM);
    const yaw = headingToYaw(state.headingRad);
    const forward = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

    if (this.mode === "hood") {
      this.camera.position.copy(car).addScaledVector(forward, 2.35);
      this.camera.position.y = elevationM + 0.92;
      this.camera.lookAt(car.clone().addScaledVector(forward, 22).setY(elevationM + 0.55));
      return;
    }

    if (this.mode === "overhead") {
      this.camera.position.set(car.x, elevationM + 42, car.z + 0.01);
      this.camera.lookAt(car.x, elevationM, car.z);
      return;
    }

    const desired = car.clone().addScaledVector(forward, -8.5);
    desired.y = elevationM + 3.6;
    const look = car.clone().addScaledVector(forward, 10);
    look.y = elevationM + 1.1;
    const blend = 1 - Math.exp(-4.2 * dtS);
    if (this.chasePos.lengthSq() === 0) {
      this.chasePos.copy(desired);
      this.chaseLook.copy(look);
    } else {
      this.chasePos.lerp(desired, blend);
      this.chaseLook.lerp(look, blend);
    }
    this.camera.position.copy(this.chasePos);
    this.camera.lookAt(this.chaseLook);
  }
}
