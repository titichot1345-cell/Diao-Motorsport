import { describe, expect, it } from "vitest";
import { FIXED_DT_S } from "../src/core/timestep";
import { emptyDriveInput } from "../src/input/types";
import { steerFromGamepadAxis } from "../src/input/gamepad";
import { applyAbs, applyTractionControl, nextManualGear } from "../src/physics/assists";
import { createVehicleState, integrateVehicle } from "../src/physics/vehicle";
import { VEHICLE_PRESETS } from "../src/physics/params";
import { createPrototypeCircuit } from "../src/track/circuit";

describe("controls and driving assists", () => {
  it("maps gamepad axis so stick right is negative Diao steer", () => {
    expect(steerFromGamepadAxis(0)).toBe(0);
    expect(steerFromGamepadAxis(1)).toBeLessThan(0);
    expect(steerFromGamepadAxis(-1)).toBeGreaterThan(0);
    expect(Math.abs(steerFromGamepadAxis(0.02))).toBe(0);
  });

  it("ABS and TC reduce demand when grip is exceeded", () => {
    const abs = applyAbs(1, 20000, 8000, "high");
    expect(abs.active).toBe(true);
    expect(abs.brake).toBeLessThan(1);
    const off = applyAbs(1, 20000, 8000, "off");
    expect(off.brake).toBe(1);
    const tc = applyTractionControl(1, 20000, 6000, 5);
    expect(tc.active).toBe(true);
    expect(tc.throttle).toBeLessThan(1);
  });

  it("manual gearbox shifts only on requested edges", () => {
    expect(nextManualGear(2, 6, true, false)).toBe(3);
    expect(nextManualGear(2, 6, false, true)).toBe(1);
    const track = createPrototypeCircuit();
    const car = VEHICLE_PRESETS.dm_f4_open;
    let state = createVehicleState(track, car);
    for (let i = 0; i < 240; i += 1) {
      state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 1 }, FIXED_DT_S, track, car, {
        assists: { abs: "off", tc: 0, gearbox: "manual", stability01: 0 },
      });
    }
    expect(state.gear).toBe(1);
    state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 1, shiftUp: true }, FIXED_DT_S, track, car, {
      assists: { abs: "off", tc: 0, gearbox: "manual", stability01: 0 },
    });
    expect(state.gear).toBe(2);
  });
});
