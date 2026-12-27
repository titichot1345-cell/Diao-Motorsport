import { describe, expect, it } from "vitest";
import { FIXED_DT_S } from "../src/core/timestep";
import { emptyDriveInput } from "../src/input/types";
import { aeroForces, availableGripN } from "../src/physics/aero";
import { createEnvironmentState, stepEnvironment } from "../src/physics/environment";
import { VEHICLE_PRESETS } from "../src/physics/params";
import { createRealRoadState, sampleRealRoad, stepRealRoad } from "../src/physics/realroad";
import { createVehicleState, integrateVehicle } from "../src/physics/vehicle";
import { lightingAtHour, lightingChannelsInBounds } from "../src/render/lighting";
import { createPrototypeCircuit } from "../src/track/circuit";

describe("phase 3 aero, RealRoad, and day-night", () => {
  it("scales downforce with v^2 and raises available lateral and braking grip", () => {
    const car = VEHICLE_PRESETS.dm_hx01;
    const slow = aeroForces(20, car);
    const fast = aeroForces(40, car);
    expect(fast.downforceN / slow.downforceN).toBeCloseTo(4, 6);
    expect(fast.dragN / slow.dragN).toBeCloseTo(4, 6);
    expect(fast.downforceFrontN + fast.downforceRearN).toBeCloseTo(fast.downforceN, 6);

    const mu = 1.4;
    const slowGrip = availableGripN(car.massKg * 9.80665 + slow.downforceN, mu);
    const fastGrip = availableGripN(car.massKg * 9.80665 + fast.downforceN, mu);
    expect(fastGrip).toBeGreaterThan(slowGrip);

    const track = createPrototypeCircuit();
    let slowCar = createVehicleState(track, car);
    let fastCar = createVehicleState(track, car);
    slowCar = { ...slowCar, uMs: 18 };
    fastCar = { ...fastCar, uMs: 42 };
    slowCar = integrateVehicle(slowCar, { ...emptyDriveInput(), brake: 1 }, FIXED_DT_S, track, car);
    fastCar = integrateVehicle(fastCar, { ...emptyDriveInput(), brake: 1 }, FIXED_DT_S, track, car);
    expect(fastCar.lastDownforceN).toBeGreaterThan(slowCar.lastDownforceN);
    expect(fastCar.lastGripN).toBeGreaterThan(slowCar.lastGripN);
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
    expect(rubbered.rubber01).toBeGreaterThan(start.rubber01);
    expect(rubbered.gripMul).toBeGreaterThan(start.gripMul);

    env = createEnvironmentState({ weather: "storm", timeScale: 0 });
    for (let i = 0; i < 360; i += 1) {
      env = stepEnvironment(env, FIXED_DT_S);
      road = stepRealRoad(road, env, FIXED_DT_S, 40, true);
    }
    const wet = sampleRealRoad(road, 40);
    expect(wet.waterDepthMm).toBeGreaterThan(rubbered.waterDepthMm);
    expect(wet.gripMul).toBeLessThan(rubbered.gripMul);
  });

  it("keeps day-night lighting interpolation inside finite bounds", () => {
    for (let hour = 0; hour <= 24; hour += 0.25) {
      const dry = lightingAtHour(hour, 0, 320);
      const rain = lightingAtHour(hour, 0.8, 320);
      expect(lightingChannelsInBounds(dry)).toBe(true);
      expect(lightingChannelsInBounds(rain)).toBe(true);
      expect(dry.sunIntensity).toBeGreaterThanOrEqual(0);
      expect(rain.fogFarM).toBeLessThan(dry.fogFarM + 1e-6);
    }
    const noon = lightingAtHour(12, 0, 320);
    const midnight = lightingAtHour(0, 0, 320);
    expect(noon.sunIntensity).toBeGreaterThan(midnight.sunIntensity);
    expect(midnight.night01).toBeGreaterThan(noon.night01);
    expect(midnight.ambientIntensity).toBeGreaterThan(0.2);
    expect(midnight.exposure).toBeGreaterThan(0.8);
  });
});
