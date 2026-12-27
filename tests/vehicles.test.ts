import { describe, expect, it } from "vitest";
import { CAR_ROSTER, getCarSpec } from "../src/ui/vehicles/roster";
import { buildProceduralCar, buildProceduralCarLOD } from "../src/ui/vehicles/procedural-car-builder";

describe("Car Designer procedural vehicles", () => {
  it("builds all four roster cars in Node without DOM canvas errors", () => {
    expect(CAR_ROSTER).toHaveLength(4);
    for (const spec of CAR_ROSTER) {
      const rig = buildProceduralCar(getCarSpec(spec.id), { lod: 0 });
      expect(rig.root.name).toBe("car_root");
      expect(rig.triangles).toBeGreaterThan(100);
      expect(rig.drawCalls).toBeGreaterThan(0);
      rig.applyPhysicsPose({ x_m: 12, y_m: -4, heading_rad: 0.3 });
      expect(rig.root.position.x).toBeCloseTo(12, 6);
      expect(rig.root.position.z).toBeCloseTo(4, 6);
      expect(rig.root.rotation.y).toBeCloseTo(0.3, 6);
      rig.updateWheels({ speed_mps: 20, dt_s: 0.016, steer_rad: 0.1 });
      rig.setBrakeIntensity(1);
      rig.dispose();
    }
  });

  it("builds LOD0/1/2 groups for every roster car", () => {
    for (const spec of CAR_ROSTER) {
      const lod = buildProceduralCarLOD(spec);
      expect(lod.levels).toHaveLength(3);
      expect(lod.levels[0].triangles).toBeGreaterThan(lod.levels[2].triangles);
      lod.dispose();
    }
  });
});
