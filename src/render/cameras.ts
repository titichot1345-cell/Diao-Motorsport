import * as THREE from "three";
import type { VehicleState } from "../physics/types";
import type { TrackLayout } from "../track/types";
import { queryTrack, stationIndex } from "../track/query";
import { headingToYaw, toWorld } from "./coords";
import { segmentGrade } from "./roadProfile";
import { createChaseCameraState, stepChaseCamera, type ChaseCameraState } from "./chaseCamera";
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
  private chaseState: ChaseCameraState = createChaseCameraState();
  private readonly tvPos = new THREE.Vector3();
  private readonly tvLook = new THREE.Vector3();
  private track: TrackLayout | null = null;
  private carRoot: THREE.Object3D | null = null;
  private rig: VehicleRigHandles | null = null;
  orbitYawRad = 0.7;
  orbitPitchRad = 0.32;
  orbitRadiusM = 9.5;
  private groundHeightM: ((xM: number, yM: number) => number) | null = null;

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
    this.chaseState = createChaseCameraState();
    this.tvPos.set(0, 0, 0);
    this.tvLook.set(0, 0, 0);
    this.camera.up.set(0, 1, 0);
  }

  bindTrack(track: TrackLayout): void {
    this.track = track;
  }

  bindCar(root: THREE.Object3D, rig: VehicleRigHandles): void {
    this.carRoot = root;
    this.rig = rig;
  }

  bindGround(sample: ((xM: number, yM: number) => number) | null): void {
    this.groundHeightM = sample;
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
      this.camera.up.set(0, 1, 0);
      this.updateTv(state, car, dtS, elevationM);
      return;
    }

    if (this.mode === "orbit") {
      this.camera.up.set(0, 1, 0);
      this.updateOrbit(car, dtS, elevationM);
      return;
    }

    const attitude = this.trackAttitude(state.xM, state.yM);
    const ground = this.groundHeightM ?? (() => -1e6);
    const stepped = stepChaseCamera(this.chaseState, {
      xM: state.xM,
      yM: state.yM,
      elevationM,
      headingRad: state.headingRad,
      speedMs: speed,
      yawRateRadS: state.yawRateRadS,
      lateralMs: state.vMs,
      grade: attitude.grade,
      bankSlope: attitude.bankSlope,
      dtS,
      groundHeightM: ground,
    });
    this.chaseState = stepped.state;
    const pose = stepped.pose;
    this.camera.fov = pose.fovDeg;
    this.camera.updateProjectionMatrix();
    this.camera.up.set(pose.upX, pose.upY, pose.upZ);
    this.camera.position.set(pose.positionX, pose.positionY, pose.positionZ);
    this.camera.lookAt(pose.lookX, pose.lookY, pose.lookZ);
  }

  private trackAttitude(xM: number, yM: number): { grade: number; bankSlope: number } {
    if (!this.track || this.track.samples.length < 2) return { grade: 0, bankSlope: 0 };
    const query = queryTrack(this.track, { x: xM, y: yM });
    const index = stationIndex(this.track, query.s);
    const closed = this.track.closed !== false;
    const nextIndex = closed ? (index + 1) % this.track.samples.length : Math.min(this.track.samples.length - 1, index + 1);
    const grade = segmentGrade(this.track.samples[index], this.track.samples[nextIndex], this.track.lengthM, closed);
    return { grade, bankSlope: query.bankSlope ?? 0 };
  }

  private placeMountedCamera(
    mode: "cockpit" | "hood" | "bumper",
    car: THREE.Vector3,
    forward: THREE.Vector3,
    elevationM: number,
  ): void {
    this.camera.fov = CAMERA_FOV_DEG[mode];
    this.camera.up.set(0, 1, 0);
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
