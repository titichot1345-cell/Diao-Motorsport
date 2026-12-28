import * as THREE from "three";
import type { VehicleState } from "../physics/types";
import type { TrackLayout } from "../track/types";
import { queryTrack } from "../track/query";
import { headingToYaw, toWorld } from "./coords";
import type { VehicleRigHandles } from "./rig";

export type CameraMode = "cockpit" | "hood" | "bumper" | "chase" | "tv" | "orbit";

export const CAMERA_MODES: readonly CameraMode[] = ["cockpit", "hood", "bumper", "chase", "tv", "orbit"];

export const CAMERA_FOV_DEG: Record<CameraMode, number> = {
  cockpit: 68,
  hood: 70,
  bumper: 72,
  chase: 62,
  tv: 22,
  orbit: 50,
};

export function nextCameraMode(mode: CameraMode): CameraMode {
  const index = CAMERA_MODES.indexOf(mode);
  return CAMERA_MODES[(index + 1) % CAMERA_MODES.length];
}

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  mode: CameraMode = "chase";
  private readonly chasePos = new THREE.Vector3();
  private readonly chaseLook = new THREE.Vector3();
  private readonly tvPos = new THREE.Vector3();
  private readonly tvLook = new THREE.Vector3();
  private track: TrackLayout | null = null;
  private carRoot: THREE.Object3D | null = null;
  private rig: VehicleRigHandles | null = null;
  orbitYawRad = 0.7;
  orbitPitchRad = 0.32;
  orbitRadiusM = 9.5;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG.chase, aspect, 0.08, 2400);
    this.camera.position.set(-8, 4, 6);
  }

  cycle(): CameraMode {
    this.mode = nextCameraMode(this.mode);
    return this.mode;
  }

  setMode(mode: CameraMode): void {
    this.mode = mode;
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
    this.tvPos.set(0, 0, 0);
    this.tvLook.set(0, 0, 0);
  }

  bindTrack(track: TrackLayout): void {
    this.track = track;
  }

  bindCar(root: THREE.Object3D, rig: VehicleRigHandles): void {
    this.carRoot = root;
    this.rig = rig;
  }

  update(state: VehicleState, dtS: number, elevationM = 0): void {
    const car = toWorld(state.xM, state.yM, elevationM);
    const yaw = headingToYaw(state.headingRad);
    const forward = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const speed = Math.hypot(state.uMs, state.vMs);

    if (this.mode === "cockpit" || this.mode === "hood" || this.mode === "bumper") {
      this.placeMountedCamera(this.mode, car, forward, elevationM);
      return;
    }

    if (this.mode === "tv") {
      this.updateTv(state, car, dtS, elevationM);
      return;
    }

    if (this.mode === "orbit") {
      this.updateOrbit(car, dtS, elevationM);
      return;
    }

    const fov = CAMERA_FOV_DEG.chase + Math.min(4, speed * 0.045);
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    const desired = car.clone().addScaledVector(forward, -8.5);
    desired.y = elevationM + 3.6;
    const look = car.clone().addScaledVector(forward, 10);
    look.y = elevationM + 1.1;
    const blend = 1 - Math.exp(-4.2 * Math.max(dtS, 1 / 120));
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

  private placeMountedCamera(
    mode: "cockpit" | "hood" | "bumper",
    car: THREE.Vector3,
    forward: THREE.Vector3,
    elevationM: number,
  ): void {
    this.camera.fov = CAMERA_FOV_DEG[mode];
    this.camera.updateProjectionMatrix();
    const mount = this.rig?.getCameraMount(mode);
    if (mount && this.carRoot) {
      this.carRoot.updateMatrixWorld(true);
      const world = new THREE.Vector3();
      mount.getWorldPosition(world);
      this.camera.position.copy(world);
      const carForward = new THREE.Vector3(1, 0, 0).applyQuaternion(this.carRoot.quaternion).normalize();
      const lookAhead = Number(mount.userData.look_ahead_m ?? 18);
      const look = world.clone().addScaledVector(carForward, lookAhead);
      look.y = world.y - 0.02;
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(look);
      return;
    }
    const fallback =
      mode === "cockpit" ? { ahead: 0.35, height: 1.05, look: 18 } : mode === "hood" ? { ahead: 1.6, height: 0.95, look: 22 } : { ahead: 2.2, height: 0.42, look: 24 };
    this.camera.position.copy(car).addScaledVector(forward, fallback.ahead);
    this.camera.position.y = elevationM + fallback.height;
    this.camera.lookAt(car.clone().addScaledVector(forward, fallback.look).setY(elevationM + 0.55));
  }

  nudgeOrbit(deltaYawRad: number, deltaPitchRad: number, deltaRadiusM = 0): void {
    this.orbitYawRad += deltaYawRad;
    this.orbitPitchRad = Math.max(0.08, Math.min(1.15, this.orbitPitchRad + deltaPitchRad));
    this.orbitRadiusM = Math.max(4.5, Math.min(28, this.orbitRadiusM + deltaRadiusM));
  }

  private updateOrbit(car: THREE.Vector3, dtS: number, elevationM: number): void {
    this.camera.fov = CAMERA_FOV_DEG.orbit;
    this.camera.updateProjectionMatrix();
    this.orbitYawRad += dtS * 0.18;
    const cp = Math.cos(this.orbitPitchRad);
    const desired = new THREE.Vector3(
      car.x + Math.cos(this.orbitYawRad) * this.orbitRadiusM * cp,
      elevationM + 1.1 + Math.sin(this.orbitPitchRad) * this.orbitRadiusM,
      car.z + Math.sin(this.orbitYawRad) * this.orbitRadiusM * cp,
    );
    this.camera.position.copy(desired);
    this.camera.lookAt(car.x, elevationM + 0.7, car.z);
  }

  private updateTv(state: VehicleState, car: THREE.Vector3, dtS: number, elevationM: number): void {
    this.camera.fov = CAMERA_FOV_DEG.tv;
    this.camera.updateProjectionMatrix();
    let camPos = car.clone().add(new THREE.Vector3(8, 1.1, 8));
    if (this.track) {
      const query = queryTrack(this.track, { x: state.xM, y: state.yM });
      const zone = Math.floor(query.s / 180);
      const lookS = this.track.closed === false ? Math.min(this.track.lengthM, query.s + 35) : (query.s + 35) % this.track.lengthM;
      const sample = this.track.samples[Math.min(this.track.samples.length - 1, Math.floor((lookS / this.track.lengthM) * this.track.samples.length))];
      const side = zone % 2 === 0 ? 1 : -1;
      const lat = this.track.barrierOffsetM + 4.2;
      camPos = toWorld(
        sample.position.x + sample.normal.x * side * lat,
        sample.position.y + sample.normal.y * side * lat,
        sample.elevationM + 1.05,
      );
    }
    const blend = 1 - Math.exp(-3.4 * Math.max(dtS, 1 / 120));
    if (this.tvPos.lengthSq() === 0) {
      this.tvPos.copy(camPos);
      this.tvLook.copy(car);
    } else {
      this.tvPos.lerp(camPos, blend * 0.35);
      this.tvLook.lerp(car.clone().setY(elevationM + 0.6), blend);
    }
    this.camera.position.copy(this.tvPos);
    this.camera.lookAt(this.tvLook);
  }
}
