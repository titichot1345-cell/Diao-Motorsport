import type { VehicleState } from "../physics/types";
import { getCarSpec, type CarId, type VehicleRigHandles } from "../ui/vehicles";
import { buildProceduralCar } from "../ui/vehicles/procedural-car-builder";

export interface CarView {
  rig: VehicleRigHandles;
  visualId: CarId;
}

export function createCarView(visualId: CarId): CarView {
  const rig = buildProceduralCar(getCarSpec(visualId), { lod: 0, castShadow: true, receiveShadow: false });
  return { rig, visualId };
}

export function syncCarView(
  view: CarView,
  state: VehicleState,
  dtS: number,
  elevationM: number,
  braking: boolean,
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
}

export function disposeCarView(view: CarView): void {
  view.rig.dispose();
}
