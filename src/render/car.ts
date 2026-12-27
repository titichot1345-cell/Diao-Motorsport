import * as THREE from "three";
import type { VehicleState } from "../physics/types";
import { getCarSpec, type CarId, type VehicleRigHandles } from "../ui/vehicles";
import { buildProceduralCar } from "../ui/vehicles/procedural-car-builder";

export interface CarView {
  rig: VehicleRigHandles;
  visualId: CarId;
  rainLight: THREE.Mesh;
  headLampL: THREE.SpotLight;
  headLampR: THREE.SpotLight;
}

export function createCarView(visualId: CarId): CarView {
  const rig = buildProceduralCar(getCarSpec(visualId), { lod: 0, castShadow: true, receiveShadow: false });
  const rainLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 10, 8),
    new THREE.MeshStandardMaterial({
      color: 0x5a1010,
      emissive: 0xff2a2a,
      emissiveIntensity: 0.05,
      roughness: 0.35,
    }),
  );
  rainLight.position.set(-2.15, 0.42, 0);
  rainLight.name = "rain_light";
  rig.root.add(rainLight);

  const makeLamp = (z: number) => {
    const lamp = new THREE.SpotLight(0xfff1d0, 0, 48, 0.48, 0.35, 1.1);
    lamp.position.set(1.7, 0.52, z);
    lamp.target.position.set(10, 0.1, z);
    rig.root.add(lamp, lamp.target);
    return lamp;
  };

  return { rig, visualId, rainLight, headLampL: makeLamp(-0.55), headLampR: makeLamp(0.55) };
}

export function syncCarView(
  view: CarView,
  state: VehicleState,
  dtS: number,
  elevationM: number,
  braking: boolean,
  lights: { headlightsOn: boolean; rainLightOn: boolean } = { headlightsOn: false, rainLightOn: false },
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
  view.rig.setHeadlightIntensity(lights.headlightsOn ? 1 : 0.08);
  const rainMat = view.rainLight.material as THREE.MeshStandardMaterial;
  rainMat.emissiveIntensity = lights.rainLightOn ? 3.2 : 0.04;
  view.headLampL.intensity = lights.headlightsOn ? 32 : 0;
  view.headLampR.intensity = lights.headlightsOn ? 32 : 0;
}

export function disposeCarView(view: CarView): void {
  view.rig.root.remove(view.rainLight, view.headLampL, view.headLampR, view.headLampL.target, view.headLampR.target);
  view.rainLight.geometry.dispose();
  (view.rainLight.material as THREE.Material).dispose();
  view.headLampL.dispose();
  view.headLampR.dispose();
  disposeCarViewRig(view);
}

function disposeCarViewRig(view: CarView): void {
  view.rig.dispose();
}
