import { describe, expect, it } from "vitest";
import {
  compoundBrakeDistanceMul,
  compoundRollingMul,
  compoundSurfaceMu,
  createTireCorner,
  createTireSet,
  stepTireCorner,
  stepTireSet,
  tireGripMultiplier,
} from "../src/physics/tires";

describe("phase 3 tires", () => {
  it("heats under slip energy and cools toward ambient when unloaded", () => {
    const start = createTireCorner("medium", 0, 70);
    const heated = stepTireCorner(start, {
      slipEnergyJ: 18000,
      speedMs: 40,
      ambientTempC: 27,
      waterDepthMm: 0,
      dtS: 0.5,
    });
    expect(heated.tempC).toBeGreaterThan(start.tempC);

    const cooled = stepTireCorner({ ...heated, tempC: 110 }, {
      slipEnergyJ: 0,
      speedMs: 50,
      ambientTempC: 27,
      waterDepthMm: 0,
      dtS: 1.2,
    });
    expect(cooled.tempC).toBeLessThan(110);
    expect(cooled.tempC).toBeGreaterThan(27);
  });

  it("wears monotonically and never repairs during a stint", () => {
    let tire = createTireCorner("soft");
    let previous = tire.wearPct;
    for (let i = 0; i < 40; i += 1) {
      tire = stepTireCorner(tire, {
        slipEnergyJ: 9000,
        speedMs: 35,
        ambientTempC: 26,
        waterDepthMm: 0,
        dtS: 1 / 120,
      });
      expect(tire.wearPct).toBeGreaterThanOrEqual(previous);
      previous = tire.wearPct;
    }
    expect(tire.wearPct).toBeGreaterThan(0);
  });

  it("crosses dry vs wet grip between slicks and wet compound", () => {
    const drySlick = compoundSurfaceMu("medium", 0);
    const dryWet = compoundSurfaceMu("wet", 0);
    const soakedSlick = compoundSurfaceMu("medium", 3.6);
    const soakedWet = compoundSurfaceMu("wet", 3.6);
    expect(drySlick).toBeGreaterThan(dryWet);
    expect(soakedWet).toBeGreaterThan(soakedSlick);
  });

  it("makes slicks lose heavy-rain grip while wets and intermediates keep more", () => {
    const drySlick = compoundSurfaceMu("slick", 0);
    const rainSlick = compoundSurfaceMu("slick", 4.2);
    const rainInter = compoundSurfaceMu("intermediate", 1.8);
    const rainWet = compoundSurfaceMu("wet", 4.2);
    const slickInter = compoundSurfaceMu("slick", 1.8);
    expect(rainSlick).toBeLessThan(drySlick * 0.62);
    expect(rainWet).toBeGreaterThan(rainSlick);
    expect(rainInter).toBeGreaterThan(slickInter);
    expect(compoundRollingMul("slick", 4.2)).toBeGreaterThan(compoundRollingMul("slick", 0));
    expect(compoundBrakeDistanceMul("slick", 4.2)).toBeGreaterThan(compoundBrakeDistanceMul("wet", 4.2));
  });

  it("overheats wet tyres faster on a dry track than on standing water", () => {
    const dry = stepTireCorner(createTireCorner("wet", 0, 60), {
      slipEnergyJ: 14000,
      speedMs: 42,
      ambientTempC: 28,
      waterDepthMm: 0,
      dtS: 0.8,
    });
    const wet = stepTireCorner(createTireCorner("wet", 3.5, 60), {
      slipEnergyJ: 14000,
      speedMs: 42,
      ambientTempC: 19,
      waterDepthMm: 3.5,
      dtS: 0.8,
    });
    expect(dry.tempC).toBeGreaterThan(wet.tempC);
  });

  it("wears wet tyres faster on a dry track than in standing water", () => {
    let dry = createTireCorner("wet", 0, 60);
    let soaked = createTireCorner("wet", 3.6, 60);
    for (let i = 0; i < 80; i += 1) {
      dry = stepTireCorner(dry, {
        slipEnergyJ: 14000,
        speedMs: 42,
        ambientTempC: 28,
        waterDepthMm: 0,
        dtS: 1 / 120,
      });
      soaked = stepTireCorner(soaked, {
        slipEnergyJ: 14000,
        speedMs: 42,
        ambientTempC: 19,
        waterDepthMm: 3.6,
        dtS: 1 / 120,
      });
    }
    expect(dry.wearPct).toBeGreaterThan(soaked.wearPct);
    expect(dry.tempC).toBeGreaterThan(soaked.tempC);
  });

  it("updates all four corners independently", () => {
    const set = createTireSet("hard");
    const next = stepTireSet(
      set,
      {
        fl: { slipEnergyJ: 20000, speedMs: 30 },
        fr: { slipEnergyJ: 2000, speedMs: 30 },
        rl: { slipEnergyJ: 12000, speedMs: 30 },
        rr: { slipEnergyJ: 4000, speedMs: 30 },
      },
      { ambientTempC: 25, waterDepthMm: 0, dtS: 0.25 },
    );
    expect(next.fl.tempC).toBeGreaterThan(next.fr.tempC);
    expect(tireGripMultiplier(next.fl, 0)).toBeGreaterThan(0.4);
  });
});
