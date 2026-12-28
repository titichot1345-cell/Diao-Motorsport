import { describe, expect, it } from "vitest";
import { SELECTABLE_CAR_IDS, VEHICLE_PRESETS, getVehiclePreset, listVehiclePresets } from "../src/physics/params";
import { samplePerformance } from "../src/physics/performance";
import { EXPECTED_SUBCLASS_COUNTS, subclassCounts } from "../src/data/cars/catalog";
import { CLASS_PHYSICS_PROFILES } from "../src/physics/classProfiles";

const POSITIVE_KEYS = [
  "massKg",
  "powerKw",
  "yawInertiaKgM2",
  "wheelbaseM",
  "frontAxleM",
  "rearAxleM",
  "halfWidthM",
  "halfLengthM",
  "wheelRadiusM",
  "dragCdA",
  "brakeForceN",
  "peakEngineTorqueNm",
  "finalDrive",
  "tireGrip",
  "fuelCapacityL",
] as const;

describe("vehicle physics presets", () => {
  it("covers the 77 GLB cars and legacy aliases", () => {
    expect(SELECTABLE_CAR_IDS).toHaveLength(77);
    expect(getVehiclePreset("F01").carClass).toBe("Formula");
    expect(getVehiclePreset("hx01").id).toBe("H01");
    expect(getVehiclePreset("p204").carClass).toMatch(/LMP2/i);
    expect(getVehiclePreset("gt07").carClass).toMatch(/LMGT3/i);
    expect(VEHICLE_PRESETS.H01.carClass).toMatch(/Hypercar/i);
    expect(subclassCounts()).toEqual(EXPECTED_SUBCLASS_COUNTS);
  });

  it("keeps SI parameters positive and gear ratios strictly descending", () => {
    for (const car of listVehiclePresets()) {
      for (const key of POSITIVE_KEYS) {
        expect(car[key], `${car.id}.${key}`).toBeGreaterThan(0);
      }
      expect(car.downforceClA).toBeGreaterThanOrEqual(0);
      expect(car.gearRatios.length).toBeGreaterThanOrEqual(4);
      for (let i = 1; i < car.gearRatios.length; i += 1) {
        expect(car.gearRatios[i]).toBeLessThan(car.gearRatios[i - 1]);
      }
      expect(car.frontAxleM + car.rearAxleM).toBeCloseTo(car.wheelbaseM, 6);
      expect(car.parameterStatus.length).toBeGreaterThan(0);
      expect(car.visualId).toBe(car.id);
      expect(car.inertiaRollKgM2).toBeGreaterThan(0);
      expect(car.inertiaPitchKgM2).toBeGreaterThan(0);
    }
  });

  it("gives distinct class profiles and performance samples", () => {
    expect(CLASS_PHYSICS_PROFILES.formula.massKg).toBeLessThan(CLASS_PHYSICS_PROFILES.truck.massKg);
    expect(CLASS_PHYSICS_PROFILES.formula.downforceClA).toBeGreaterThan(CLASS_PHYSICS_PROFILES.rally5.downforceClA);
    expect(CLASS_PHYSICS_PROFILES.formula.gearRatios).toHaveLength(8);
    expect(CLASS_PHYSICS_PROFILES.truck.gearRatios.length).toBeLessThanOrEqual(5);
    const samples = listVehiclePresets().map((car) => ({
      id: car.id,
      ...samplePerformance(car, 10),
    }));
    const tops = samples.map((sample) => Math.round(sample.topSpeedKmh));
    expect(new Set(tops).size).toBeGreaterThan(6);
    const formula = samples.find((sample) => sample.id === "F01");
    const truck = samples.find((sample) => sample.id === "N07");
    expect(formula && truck).toBeTruthy();
    if (!formula || !truck) return;
    expect(formula.topSpeedKmh).toBeGreaterThan(truck.topSpeedKmh * 0.9);
  }, 15_000);
});
