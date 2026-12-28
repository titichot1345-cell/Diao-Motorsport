import type { VehicleState } from "../physics/types";
import { attachGlbCar, createPlaceholderCar, releaseCarCache, type GlbCarView } from "./glbCar";
import * as THREE from "three";

export interface CarView {
  rig: GlbCarView;
  visualId: string;
  headLampL: THREE.SpotLight;
  headLampR: THREE.SpotLight;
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
  const view: CarView = {
    rig,
    visualId,
    headLampL: makeLamp("headlamp_l", 1.7, -0.55),
    headLampR: makeLamp("headlamp_r", 1.7, 0.55),
  };
  void attachGlbCar(rig, visualId).then(() => {
    if (!view.headLampL.parent) view.rig.root.add(view.headLampL, view.headLampL.target);
    if (!view.headLampR.parent) view.rig.root.add(view.headLampR, view.headLampR.target);
    placeHeadlampsFromGlb(view);
  });
  return view;
}

export function setCockpitBodyVisible(view: CarView, visible: boolean): void {
  view.rig.root.traverse((node) => {
    if (node === view.rig.root) return;
    if (/Camera_|Wheel_|Headlamp|headlamp/i.test(node.name)) return;
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh && /Cockpit|HALO|windscreen|Glass/i.test(node.name)) {
      mesh.visible = true;
      return;
    }
    if (mesh.isMesh) mesh.visible = visible || /Cockpit|Glass/i.test(node.name);
  });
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
}

export function disposeCarView(view: CarView): void {
  releaseCarCache(view.visualId);
  view.rig.dispose();
}
