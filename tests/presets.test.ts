import { describe, expect, it } from "vitest";
import { SELECTABLE_CAR_IDS, VEHICLE_PRESETS, getVehiclePreset, listVehiclePresets } from "../src/physics/params";
import { samplePerformance } from "../src/physics/performance";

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
  it("covers the 12-car Phase 4 roster and legacy WEC aliases", () => {
    expect(SELECTABLE_CAR_IDS).toHaveLength(12);
    expect(SELECTABLE_CAR_IDS).toEqual([
      "dm_f4_open",
      "dm_gt_coupe",
      "dm_proto",
      "dm_touring",
      "dm_hx01",
      "dm_lmdh_v8",
      "dm_p204",
      "dm_lmp2",
      "dm_gt07",
      "dm_lmgt3_rear",
      "dm_lmgt3_mid",
      "dm_formula_halo",
    ]);
    expect(getVehiclePreset("hx01").id).toBe("dm_hx01");
    expect(getVehiclePreset("p204").carClass).toMatch(/LMP2|Prototype/i);
    expect(getVehiclePreset("gt07").carClass).toMatch(/GT3|LMGT3/i);
    expect(VEHICLE_PRESETS.dm_hx01.carClass).toMatch(/Hypercar/i);
  });

  it("keeps SI parameters positive and gear ratios strictly descending", () => {
    for (const car of listVehiclePresets()) {
      for (const key of POSITIVE_KEYS) {
        expect(car[key], `${car.id}.${key}`).toBeGreaterThan(0);
      }
      expect(car.downforceClA).toBeGreaterThanOrEqual(0);
      expect(car.gearRatios.length).toBeGreaterThanOrEqual(6);
      for (let i = 1; i < car.gearRatios.length; i += 1) {
        expect(car.gearRatios[i]).toBeLessThan(car.gearRatios[i - 1]);
      }
      expect(car.frontAxleM + car.rearAxleM).toBeCloseTo(car.wheelbaseM, 6);
      expect(car.parameterStatus.length).toBeGreaterThan(0);
      expect(car.visualId).toBe(car.id);
    }
  });

  it("gives each car distinct acceleration and top-speed characteristics", () => {
    const samples = listVehiclePresets().map((car) => ({
      id: car.id,
      ...samplePerformance(car, 16),
    }));
    const tops = samples.map((sample) => Math.round(sample.topSpeedKmh));
    const accels = samples.map((sample) => Number(sample.accelTo100S.toFixed(2)));
    expect(new Set(tops).size).toBeGreaterThan(6);
    expect(new Set(accels).size).toBeGreaterThan(4);
    const hyper = samples.find((sample) => sample.id === "dm_hx01");
    const touring = samples.find((sample) => sample.id === "dm_touring");
    expect(hyper && touring).toBeTruthy();
    if (!hyper || !touring) return;
    expect(hyper.topSpeedKmh).toBeGreaterThan(touring.topSpeedKmh);
    expect(hyper.accelTo100S).toBeLessThan(touring.accelTo100S);
  });
});
