import { describe, expect, it } from "vitest";
import { ParticlePool, planSurfaceVfx, sparkBiasForClass } from "../src/render/vfxMath";

describe("surface VFX planner and particle pool", () => {
  it("emits smoke, dust, snow, mist, and sparks from surface and slip", () => {
    const smoke = planSurfaceVfx({
      surface: "asphalt",
      wet01: 0,
      slipRatio: 0.34,
      slipAngleRad: 0.22,
      speedMS: 36,
      onKerb: false,
      bottoming01: 0,
      uiClass: "lmgt3",
    });
    const dust = planSurfaceVfx({
      surface: "gravel",
      wet01: 0,
      slipRatio: 0.18,
      slipAngleRad: 0.16,
      speedMS: 24,
      onKerb: false,
      bottoming01: 0,
      uiClass: "rally1",
    });
    const snow = planSurfaceVfx({
      surface: "snow",
      wet01: 0,
      slipRatio: 0.12,
      slipAngleRad: 0.1,
      speedMS: 22,
      onKerb: false,
      bottoming01: 0,
      uiClass: "rally2",
    });
    const mist = planSurfaceVfx({
      surface: "asphalt",
      wet01: 0.72,
      slipRatio: 0.04,
      slipAngleRad: 0.03,
      speedMS: 40,
      onKerb: false,
      bottoming01: 0,
      uiClass: "hypercar",
    });
    const sparks = planSurfaceVfx({
      surface: "kerb",
      wet01: 0,
      slipRatio: 0.05,
      slipAngleRad: 0.04,
      speedMS: 48,
      onKerb: true,
      bottoming01: 0.2,
      uiClass: "formula",
    });
    const parked = planSurfaceVfx({
      surface: "asphalt",
      wet01: 0,
      slipRatio: 0,
      slipAngleRad: 0,
      speedMS: 0,
      onKerb: false,
      bottoming01: 0,
      uiClass: "stockcup",
    });

    expect(smoke.smoke).toBeGreaterThan(0.2);
    expect(smoke.dust).toBe(0);
    expect(dust.dust).toBeGreaterThan(0.2);
    expect(dust.smoke).toBe(0);
    expect(snow.snow).toBeGreaterThan(0.15);
    expect(mist.mist).toBeGreaterThan(0.2);
    expect(sparks.spark).toBeGreaterThan(0.15);
    expect(parked.smoke + parked.dust + parked.snow + parked.mist + parked.spark).toBe(0);
    const restSlip = planSurfaceVfx({
      surface: "asphalt",
      wet01: 0,
      slipRatio: 0.8,
      slipAngleRad: 0.4,
      speedMS: 0.2,
      onKerb: false,
      bottoming01: 0,
      uiClass: "formula",
    });
    expect(restSlip.smoke + restSlip.dust + restSlip.snow + restSlip.mist + restSlip.spark).toBe(0);
  });

  it("makes Formula/Hypercar sparks stronger than Stock on the same kerb strike", () => {
    expect(sparkBiasForClass("formula")).toBeGreaterThan(sparkBiasForClass("stockcup"));
    expect(sparkBiasForClass("hypercar")).toBeGreaterThan(sparkBiasForClass("gt300"));
    const formula = planSurfaceVfx({
      surface: "asphalt",
      wet01: 0,
      slipRatio: 0.02,
      slipAngleRad: 0.01,
      speedMS: 52,
      onKerb: true,
      bottoming01: 0.85,
      uiClass: "formula",
    });
    const stock = planSurfaceVfx({
      surface: "asphalt",
      wet01: 0,
      slipRatio: 0.02,
      slipAngleRad: 0.01,
      speedMS: 52,
      onKerb: true,
      bottoming01: 0.85,
      uiClass: "stockcup",
    });
    expect(formula.spark).toBeGreaterThan(stock.spark);
  });

  it("caps the pool, expires particles, and resets without growing capacity", () => {
    const pool = new ParticlePool(8);
    expect(pool.capacity).toBe(8);
    expect(pool.spawn(5, 0.4)).toBe(5);
    expect(pool.liveCount).toBe(5);
    expect(pool.spawn(10, 0.4)).toBe(3);
    expect(pool.liveCount).toBe(8);
    pool.update(0.5);
    expect(pool.liveCount).toBe(0);
    pool.spawn(4, 1);
    pool.reset();
    expect(pool.liveCount).toBe(0);
    expect(pool.capacity).toBe(8);
  });
});
