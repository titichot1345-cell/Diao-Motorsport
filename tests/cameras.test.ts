import { describe, expect, it } from "vitest";
import { CAMERA_MODES, CameraRig, nextCameraMode } from "../src/render/cameras";
import { loadTrack } from "../src/track/catalog";
import { createVehicleState } from "../src/physics/vehicle";
import { VEHICLE_PRESETS } from "../src/physics/params";

describe("camera suite", () => {
  it("cycles cockpit → hood → bumper → chase → tv → orbit", () => {
    expect(CAMERA_MODES).toEqual(["cockpit", "hood", "bumper", "chase", "tv", "orbit"]);
    expect(nextCameraMode("cockpit")).toBe("hood");
    expect(nextCameraMode("hood")).toBe("bumper");
    expect(nextCameraMode("bumper")).toBe("chase");
    expect(nextCameraMode("chase")).toBe("tv");
    expect(nextCameraMode("tv")).toBe("orbit");
    expect(nextCameraMode("orbit")).toBe("cockpit");
  });

  it("updates chase and TV cameras without NaN poses", () => {
    const track = loadTrack("clayridge");
    const state = createVehicleState(track, VEHICLE_PRESETS.dm_f4_open);
    const rig = new CameraRig(16 / 9);
    rig.bindTrack(track);
    for (const mode of CAMERA_MODES) {
      rig.setMode(mode);
      rig.update({ ...state, uMs: 30 }, 0.016, 0);
      expect(Number.isFinite(rig.camera.position.x)).toBe(true);
      expect(Number.isFinite(rig.camera.position.y)).toBe(true);
      expect(Number.isFinite(rig.camera.fov)).toBe(true);
    }
  });
});
