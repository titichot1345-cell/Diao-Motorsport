import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { steerFromGamepadAxis } from "../src/input/gamepad.ts";
import { applyAbs, applyTractionControl, nextManualGear } from "../src/physics/assists.ts";

describe("controls and driving assists", () => {
  it("maps gamepad axis so stick right is negative Diao steer", () => {
    assert.equal(steerFromGamepadAxis(0), 0);
    assert.ok((steerFromGamepadAxis(1)) < (0));
    assert.ok((steerFromGamepadAxis(-1)) > (0));
    assert.equal(Math.abs(steerFromGamepadAxis(0.02)), 0);
  });

  it("ABS and TC reduce demand when grip is exceeded", () => {
    const abs = applyAbs(1, 20000, 8000, "high");
    assert.equal(abs.active, true);
    assert.ok((abs.brake) < (1));
    const off = applyAbs(1, 20000, 8000, "off");
    assert.equal(off.brake, 1);
    const tc = applyTractionControl(1, 20000, 6000, 5);
    assert.equal(tc.active, true);
    assert.ok((tc.throttle) < (1));
  });

  it("manual gearbox shifts only on requested edges", () => {
    assert.equal(nextManualGear(2, 6, true, false), 3);
    assert.equal(nextManualGear(2, 6, false, true), 1);
  });
});
