import type { VehicleState } from "../physics/types";
import { attachGlbCar, createPlaceholderCar, releaseCarCache, type GlbCarView } from "./glbCar";
import * as THREE from "three";

export interface CarView {
  rig: GlbCarView;
  visualId: string;
  headLampL: THREE.SpotLight;
  headLampR: THREE.SpotLight;
  brakeGlowL: THREE.Mesh;
  brakeGlowR: THREE.Mesh;
}

function makeBrakeGlow(name: string, x: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 8),
    new THREE.MeshBasicMaterial({
      color: 0xff2a22,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
  );
  mesh.name = name;
  mesh.position.set(x, 0.48, z);
  mesh.renderOrder = 2;
  return mesh;
}

function placeHeadlampsFromGlb(view: CarView): void {
  const bumper = view.rig.root.getObjectByName("Camera_Bumper");
  if (!bumper) return;
  view.rig.root.updateMatrixWorld(true);
  const world = new THREE.Vector3();
  bumper.getWorldPosition(world);
  view.rig.root.worldToLocal(world);
  const y = Math.max(0.28, world.y);
  const x = world.x + 0.04;
  view.headLampL.position.set(x, y, -0.55);
  view.headLampR.position.set(x, y, 0.55);
  view.headLampL.target.position.set(x + 10, 0.1, -0.55);
  view.headLampR.target.position.set(x + 10, 0.1, 0.55);
}

function placeBrakeGlowsFromGlb(view: CarView): void {
  view.rig.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(view.rig.root);
  if (box.isEmpty()) return;
  const rear = new THREE.Vector3(box.min.x + 0.08, Math.max(0.32, box.min.y + (box.max.y - box.min.y) * 0.42), 0);
  view.rig.root.worldToLocal(rear);
  const half = Math.max(0.38, (box.max.z - box.min.z) * 0.28);
  view.brakeGlowL.position.set(rear.x, rear.y, -half);
  view.brakeGlowR.position.set(rear.x, rear.y, half);
}

export function createCarView(visualId: string, _lod: 0 | 1 | 2 = 0): CarView {
  const rig = createPlaceholderCar(visualId);
  const makeLamp = (name: string, x: number, z: number) => {
    const lamp = new THREE.SpotLight(0xfff2cc, 0, 48, 0.48, 0.35, 1.1);
    lamp.position.set(x, 0.52, z);
    lamp.target.position.set(x + 10, 0.1, z);
    lamp.name = name;
    lamp.target.name = `${name}_target`;
    rig.root.add(lamp, lamp.target);
    return lamp;
  };
  const brakeGlowL = makeBrakeGlow("brake_glow_l", -1.85, -0.55);
  const brakeGlowR = makeBrakeGlow("brake_glow_r", -1.85, 0.55);
  rig.root.add(brakeGlowL, brakeGlowR);
  const view: CarView = {
    rig,
    visualId,
    headLampL: makeLamp("headlamp_l", 1.7, -0.55),
    headLampR: makeLamp("headlamp_r", 1.7, 0.55),
    brakeGlowL,
    brakeGlowR,
  };
  void attachGlbCar(rig, visualId).then(() => {
    if (!view.headLampL.parent) view.rig.root.add(view.headLampL, view.headLampL.target);
    if (!view.headLampR.parent) view.rig.root.add(view.headLampR, view.headLampR.target);
    if (!view.brakeGlowL.parent) view.rig.root.add(view.brakeGlowL, view.brakeGlowR);
    placeHeadlampsFromGlb(view);
    placeBrakeGlowsFromGlb(view);
  });
  return view;
}

export function setCockpitBodyVisible(view: CarView, visible: boolean): void {
  view.rig.root.traverse((node) => {
    if (node === view.rig.root) return;
    if (/Camera_|Wheel_|Headlamp|headlamp|brake_glow/i.test(node.name)) return;
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh && /Cockpit|HALO|windscreen|Glass/i.test(node.name)) {
      mesh.visible = true;
      return;
    }
    if (mesh.isMesh) mesh.visible = visible || /Cockpit|Glass/i.test(node.name);
  });
}

function setBrakeGlow(mesh: THREE.Mesh, braking: boolean): void {
  const mat = mesh.material as THREE.MeshBasicMaterial;
  mat.opacity = braking ? 0.92 : 0.16;
  mat.color.setHex(braking ? 0xff3a28 : 0x6a1210);
  mesh.scale.setScalar(braking ? 1.55 : 1);
}

export function syncCarView(
  view: CarView,
  state: VehicleState,
  dtS: number,
  elevationM: number,
  braking: boolean,
  lights: { headlightsOn: boolean; rainLightOn: boolean; wet: boolean } = {
    headlightsOn: false,
    rainLightOn: false,
    wet: false,
  },
): void {
  view.rig.applyPhysicsPose({
    x_m: state.xM,
    y_m: state.yM,
    heading_rad: state.headingRad,
    z_m: state.zM || elevationM,
    qx: state.qx,
    qy: state.qy,
    qz: state.qz,
    qw: state.qw,
  });
  const speed = Math.hypot(state.uMs, state.vMs);
  const stepS = Number.isFinite(dtS) && dtS > 0 ? dtS : 0;
  view.rig.updateWheels({
    speed_mps: speed,
    dt_s: stepS,
    steer_rad: state.steerRad,
    wheel_omega_rad_s: state.wheelOmegaRadS,
    compression_m: {
      fl: state.wheels?.fl.compressionM ?? 0,
      fr: state.wheels?.fr.compressionM ?? 0,
      rl: state.wheels?.rl.compressionM ?? 0,
      rr: state.wheels?.rr.compressionM ?? 0,
    },
  });
  view.rig.setBrakeIntensity(braking ? 1 : 0);
  view.rig.setDrsActive?.(Boolean(state.drsActive));
  view.rig.setHeadlightsEnabled?.(lights.headlightsOn);
  view.rig.updateRainLight?.(state.timeS, lights.rainLightOn || lights.wet);
  const intensity = lights.headlightsOn ? 2.4 : 0;
  view.headLampL.intensity = intensity;
  view.headLampR.intensity = intensity;
  setBrakeGlow(view.brakeGlowL, braking);
  setBrakeGlow(view.brakeGlowR, braking);
}

export function setCarGhostOpacity(view: CarView, opacity: number): void {
  const clamped = Math.max(0.08, Math.min(1, opacity));
  const ghost = clamped < 0.999;
  view.rig.root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!material) continue;
      material.transparent = ghost || material.transparent;
      material.opacity = ghost ? clamped : 1;
      material.depthWrite = !ghost;
      material.needsUpdate = true;
    }
  });
  view.headLampL.intensity = ghost ? 0 : view.headLampL.intensity;
  view.headLampR.intensity = ghost ? 0 : view.headLampR.intensity;
}

export function disposeCarView(view: CarView): void {
  releaseCarCache(view.visualId);
  view.rig.dispose();
}
