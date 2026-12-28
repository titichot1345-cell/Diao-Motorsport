import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIXED_DT_S } from "../src/core/timestep.ts";
import { aeroForces, availableGripN } from "../src/physics/aero.ts";
import { createEnvironmentState, stepEnvironment } from "../src/physics/environment.ts";
import { createRealRoadState, sampleRealRoad, stepRealRoad } from "../src/physics/realroad.ts";
import { lightingAtHour, lightingChannelsInBounds } from "../src/render/lighting.ts";
describe("phase 3 aero, RealRoad, and day-night", () => {
  it("scales downforce with v^2 and raises available lateral and braking grip", () => {
    const car = { massKg: 1000, dragCdA: 1, downforceClA: 2, aeroBalanceFront01: 0.45 };
    const slow = aeroForces(20, car);
    const fast = aeroForces(40, car);
    assert.ok(Math.abs((fast.downforceN / slow.downforceN) - (4)) < 0.5 * 10 ** -6);
    assert.ok(Math.abs((fast.dragN / slow.dragN) - (4)) < 0.5 * 10 ** -6);
    assert.ok(Math.abs((fast.downforceFrontN + fast.downforceRearN) - (fast.downforceN)) < 0.5 * 10 ** -6);

    const mu = 1.4;
    const slowGrip = availableGripN(car.massKg * 9.80665 + slow.downforceN, mu);
    const fastGrip = availableGripN(car.massKg * 9.80665 + fast.downforceN, mu);
    assert.ok((fastGrip) > (slowGrip));

  });
  it("evolves RealRoad rubber and water and changes surface grip", () => {
    let env = createEnvironmentState({ weather: "dry", timeScale: 0 });
    let road = createRealRoadState(1200, "dry", 0.2);
    const start = sampleRealRoad(road, 40);
    for (let i = 0; i < 240; i += 1) {
      env = stepEnvironment(env, FIXED_DT_S);
      road = stepRealRoad(road, env, FIXED_DT_S, 40, true);
    }
    const rubbered = sampleRealRoad(road, 40);
    assert.ok((rubbered.rubber01) > (start.rubber01));
    assert.ok((rubbered.gripMul) > (start.gripMul));

    env = createEnvironmentState({ weather: "storm", timeScale: 0 });
    for (let i = 0; i < 360; i += 1) {
      env = stepEnvironment(env, FIXED_DT_S);
      road = stepRealRoad(road, env, FIXED_DT_S, 40, true);
    }
    const wet = sampleRealRoad(road, 40);
    assert.ok((wet.waterDepthMm) > (rubbered.waterDepthMm));
    assert.ok((wet.gripMul) < (rubbered.gripMul));
  });

  it("keeps day-night lighting interpolation inside finite bounds", () => {
    for (let hour = 0; hour <= 24; hour += 0.25) {
      const dry = lightingAtHour(hour, 0, 320);
      const rain = lightingAtHour(hour, 0.8, 320);
      assert.equal(lightingChannelsInBounds(dry), true);
      assert.equal(lightingChannelsInBounds(rain), true);
      assert.ok((dry.sunIntensity) >= (0));
      assert.ok((rain.fogFarM) < (dry.fogFarM + 1e-6));
    }
    const noon = lightingAtHour(12, 0, 320);
    const midnight = lightingAtHour(0, 0, 320);
    assert.ok((noon.sunIntensity) > (midnight.sunIntensity));
    assert.ok((midnight.night01) > (noon.night01));
    assert.ok((midnight.ambientIntensity) > (0.2));
    assert.ok((midnight.exposure) > (0.8));
  });
});

