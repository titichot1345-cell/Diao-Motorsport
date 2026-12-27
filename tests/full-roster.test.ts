import { describe, expect, it } from "vitest";
import { FULL_CAR_ROSTER, FULL_PHASE_REQUIRED_NODES, buildFullPhaseCar, getFullPhaseCarSpec } from "../src/ui/vehicles";
import { SELECTABLE_CAR_IDS } from "../src/physics/params";

describe("Phase 4 full-phase 12-car roster and builder", () => {
  it("lists 12 original cars mapped to physics ids", () => {
    expect(FULL_CAR_ROSTER).toHaveLength(12);
    expect(FULL_CAR_ROSTER.map((car) => car.id)).toEqual([...SELECTABLE_CAR_IDS]);
  });

  it("builds every car at 1:1 with required camera, cockpit, light, and wheel nodes", () => {
    for (const spec of FULL_CAR_ROSTER) {
      const rig = buildFullPhaseCar(getFullPhaseCarSpec(spec.id), { lod: 0, textures: false });
      expect(rig.root.name).toBe("car_root");
      for (const node of FULL_PHASE_REQUIRED_NODES) {
        if (node === "wiper_arm_pivot" && !spec.cockpit.has_wiper) continue;
        expect(rig.root.getObjectByName(node), `${spec.id} missing ${node}`).toBeTruthy();
      }
      expect(rig.getCameraMount("cockpit").name).toBe("cam_cockpit");
      expect(rig.getCameraMount("hood").name).toBe("cam_hood");
      expect(rig.getCameraMount("chase").name).toBe("cam_chase");
      expect(rig.getCameraMount("bumper").name).toBe("cam_bumper");
      const shadow = rig.root.getObjectByName("contact_shadow");
      expect(shadow).toBeTruthy();
      rig.applyPhysicsPose({ x_m: 10, y_m: -3, heading_rad: 0.2 });
      expect(rig.root.position.x).toBeCloseTo(10, 6);
      expect(rig.root.position.z).toBeCloseTo(3, 6);
      rig.updateWheels({ speed_mps: 25, dt_s: 0.016, steer_rad: 0.12 });
      const pivot = rig.root.getObjectByName("steering_wheel_pivot");
      expect(pivot).toBeTruthy();
      rig.setBrakeIntensity(1);
      rig.setBrakeDiscHeat(0.8);
      rig.setHeadlightsEnabled(true);
      rig.updateRainLight(0.1, true);
      rig.dispose();
    }
  });
});
