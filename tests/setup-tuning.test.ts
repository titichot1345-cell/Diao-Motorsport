import { describe, expect, it } from "vitest";
import { FIXED_DT_S } from "../src/core/timestep";
import { emptyDriveInput } from "../src/input/types";
import { createEnvironmentState } from "../src/physics/environment";
import { getVehiclePreset } from "../src/physics/params";
import { createRealRoadState } from "../src/physics/realroad";
import {
  applyCarSetup,
  clampCarSetup,
  defaultCarSetup,
  setupForPreset,
} from "../src/physics/setup";
import { SetupBook } from "../src/physics/setupStorage";
import { createVehicleState, integrateVehicle } from "../src/physics/vehicle";
import { createMemoryStore } from "../src/race/storage";
import { loadTrack } from "../src/track/catalog";
import { tirePressureGripMul } from "../src/physics/tires";

function run(setupPatch: Partial<ReturnType<typeof defaultCarSetup>>, seconds: number, weather: "clear" | "heavy_rain" = "clear") {
  const track = loadTrack("clayridge");
  const base = getVehiclePreset("F01");
  const setup = clampCarSetup(base, { ...defaultCarSetup(base), ...setupPatch });
  const params = applyCarSetup(base, setup);
  const env = createEnvironmentState({ weather, timeOfDayH: 13, timeScale: 0 });
  const realroad = createRealRoadState(track.lengthM, weather);
  let state = createVehicleState(track, params, { compound: setup.compound, waterDepthMm: env.waterHintMm });
  const steps = Math.round(seconds / FIXED_DT_S);
  for (let i = 0; i < steps; i += 1) {
    state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 1 }, FIXED_DT_S, track, params, { env, realroad });
  }
  return { state, params, setup };
}

describe("garage car setup", () => {
  it("clamps out-of-range tuning values to SI bounds", () => {
    const params = getVehiclePreset("F01");
    const clamped = clampCarSetup(params, {
      ...defaultCarSetup(params),
      springRateNpm: 1,
      rideHeightM: 1,
      brakeBiasFront01: 0.1,
      tirePressureKpa: 90,
      downforceFrontScale: 4,
      finalDrive: 99,
    });
    expect(clamped.springRateNpm).toBeGreaterThan(params.springRateNpm * 0.59);
    expect(clamped.rideHeightM).toBeLessThanOrEqual(0.12);
    expect(clamped.brakeBiasFront01).toBeGreaterThanOrEqual(0.48);
    expect(clamped.tirePressureKpa).toBe(140);
    expect(clamped.downforceFrontScale).toBe(1.4);
    expect(clamped.finalDrive).toBeLessThan(params.finalDrive * 1.23);
  });

  it("changes 120 Hz behaviour with downforce, gearing, brake bias, pressure, and compound", () => {
    const balanced = run({}, 1.6);
    const highDf = run({ downforceFrontScale: 1.35, downforceRearScale: 1.35 }, 1.6);
    const lowDrag = run({ downforceFrontScale: 0.72, downforceRearScale: 0.72 }, 1.6);
    expect(highDf.params.downforceClA).toBeGreaterThan(lowDrag.params.downforceClA);
    expect(highDf.state.lastDownforceN).toBeGreaterThan(lowDrag.state.lastDownforceN);

    const shortGear = run({ finalDrive: getVehiclePreset("F01").finalDrive * 1.18 }, 1.2);
    const tallGear = run({ finalDrive: getVehiclePreset("F01").finalDrive * 0.84 }, 1.2);
    expect(shortGear.state.uMs).toBeGreaterThan(tallGear.state.uMs);

    const frontBias = applyCarSetup(getVehiclePreset("F01"), clampCarSetup(getVehiclePreset("F01"), { ...defaultCarSetup(getVehiclePreset("F01")), brakeBiasFront01: 0.66 }));
    const rearBias = applyCarSetup(getVehiclePreset("F01"), clampCarSetup(getVehiclePreset("F01"), { ...defaultCarSetup(getVehiclePreset("F01")), brakeBiasFront01: 0.5 }));
    expect(frontBias.brakeBiasFront01).toBeGreaterThan(rearBias.brakeBiasFront01);

    expect(tirePressureGripMul(180)).toBeGreaterThan(tirePressureGripMul(140));
    const wet = setupForPreset(getVehiclePreset("F01"), "wet");
    expect(wet.compound).toBe("wet");
    const slickRain = run({ compound: "slick" }, 1.4, "heavy_rain");
    const wetRain = run({ compound: "wet" }, 1.4, "heavy_rain");
    expect(wetRain.state.uMs).toBeGreaterThan(slickRain.state.uMs);
    void balanced;
  });

  it("persists setup per car and resets to default", () => {
    const book = new SetupBook(createMemoryStore());
    const params = getVehiclePreset("F01");
    const custom = clampCarSetup(params, { ...defaultCarSetup(params), tirePressureKpa: 200, presetId: "custom" });
    book.set("F01", custom);
    expect(book.get("F01").tirePressureKpa).toBe(200);
    expect(book.reset("F01").tirePressureKpa).toBe(defaultCarSetup(params).tirePressureKpa);
  });
});
