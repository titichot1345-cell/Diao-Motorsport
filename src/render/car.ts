import * as THREE from "three";
import type { VehicleState } from "../physics/types";
import {
  buildFullPhaseCar,
  getFullPhaseCarSpec,
  type FullPhaseCarId,
  type FullPhaseVehicleRigHandles,
} from "../ui/vehicles";

export interface CarView {
  rig: FullPhaseVehicleRigHandles;
  visualId: FullPhaseCarId;
  headLampL: THREE.SpotLight;
  headLampR: THREE.SpotLight;
}

export function createCarView(visualId: FullPhaseCarId, lod: 0 | 1 | 2 = 0): CarView {
  const spec = getFullPhaseCarSpec(visualId);
  const rig = buildFullPhaseCar(spec, {
    lod,
    castShadow: lod === 0,
    receiveShadow: false,
    contactShadow: true,
  });
  const headColor = spec.lighting.light_head_l.color;
  const makeLamp = (name: string, x: number, z: number) => {
    const lamp = new THREE.SpotLight(headColor, 0, 48, 0.48, 0.35, 1.1);
    lamp.position.set(x, 0.52, z);
    lamp.target.position.set(x + 10, 0.1, z);
    lamp.name = name;
    rig.root.add(lamp, lamp.target);
    return lamp;
  };
  return {
    rig,
    visualId,
    headLampL: makeLamp("headlamp_l", 1.7, -0.55),
    headLampR: makeLamp("headlamp_r", 1.7, 0.55),
  };
}

export function setCockpitBodyVisible(view: CarView, visible: boolean): void {
  const body = view.rig.root.getObjectByName("body");
  if (!body) return;
  body.traverse((node) => {
    if (node === body) return;
    if (node.name === "cockpit_root") {
      node.visible = true;
      return;
    }
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh && node.parent === body) {
      mesh.visible = visible;
    }
  });
  const cockpit = view.rig.root.getObjectByName("cockpit_root");
  if (cockpit) cockpit.visible = true;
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
  });
  view.rig.root.position.y = elevationM;
  const speed = Math.hypot(state.uMs, state.vMs);
  const stepS = Number.isFinite(dtS) && dtS > 0 ? dtS : 0;
  view.rig.updateWheels({
    speed_mps: speed,
    dt_s: stepS,
    steer_rad: state.steerRad,
  });
  view.rig.setBrakeIntensity(braking ? 1 : 0);
  const heat = Math.min(1, Math.max(state.tires.fl.tempC, state.tires.fr.tempC, state.tires.rl.tempC, state.tires.rr.tempC) / 700);
  view.rig.setBrakeDiscHeat(braking ? Math.max(0.35, heat) : heat * 0.4);
  view.rig.setHeadlightsEnabled(lights.headlightsOn);
  view.rig.updateRainLight(state.timeS, lights.rainLightOn || lights.wet);
  view.rig.updateWiper(state.timeS, lights.wet);
  view.rig.setNightLightsEnabled(lights.headlightsOn);
  const leds = view.rig.root.getObjectByName("shift_leds");
  if (leds) {
    const rpmRatio = Math.min(1, state.rpm / 8000);
    leds.scale.setScalar(0.85 + rpmRatio * 0.3);
  }
  view.headLampL.intensity = lights.headlightsOn ? 32 : 0;
  view.headLampR.intensity = lights.headlightsOn ? 32 : 0;
}

export function disposeCarView(view: CarView): void {
  view.rig.root.remove(view.headLampL, view.headLampR, view.headLampL.target, view.headLampR.target);
  view.headLampL.dispose();
  view.headLampR.dispose();
  view.rig.dispose();
}
