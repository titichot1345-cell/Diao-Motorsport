import { describe, expect, it } from "vitest";
import { FIXED_DT_S } from "../src/core/timestep";
import { emptyDriveInput } from "../src/input/types";
import {
  createEnvironmentState,
  headlightsShouldAutoOn,
  normalizeTimeOfDay,
  normalizeWeather,
  trackWetnessFromWaterMm,
  weatherTrackWetness01,
  WEATHER_PRESETS,
  TIME_OF_DAY_PRESETS,
} from "../src/physics/environment";
import { VEHICLE_PRESETS } from "../src/physics/params";
import { createRealRoadState } from "../src/physics/realroad";
import { createVehicleState, integrateVehicle } from "../src/physics/vehicle";
import { lightingAtHour, lightingChannelsInBounds } from "../src/render/lighting";
import { RAIN_STREAK_COUNT, rainStreakLengthM, rainVisible } from "../src/render/rainMath";
import { createPrototypeCircuit } from "../src/track/circuit";

function brakeToSlow(compound: "slick" | "intermediate" | "wet", weather: "clear" | "heavy_rain"): number {
  const track = createPrototypeCircuit();
  const car = VEHICLE_PRESETS.dm_hx01;
  const env = createEnvironmentState({ weather, timeOfDayH: 13, timeScale: 0 });
  const realroad = createRealRoadState(track.lengthM, weather);
  let state = createVehicleState(track, car, { compound, waterDepthMm: env.waterHintMm });
  state = { ...state, uMs: 42, vxMs: 42 * Math.cos(state.headingRad), vzMs: -42 * Math.sin(state.headingRad) };
  let distanceM = 0;
  for (let i = 0; i < 120 * 12; i += 1) {
    const prevX = state.xM;
    const prevY = state.yM;
    state = integrateVehicle(state, { ...emptyDriveInput(), brake: 1 }, FIXED_DT_S, track, car, { env, realroad });
    distanceM += Math.hypot(state.xM - prevX, state.yM - prevY);
    if (Math.hypot(state.uMs, state.vMs) < 2) break;
  }
  return distanceM;
}

describe("weather, lighting, and wet-track presets", () => {
  it("exposes canonical weather and time-of-day presets with wetness 0..1", () => {
    expect([...WEATHER_PRESETS]).toEqual(["clear", "overcast", "light_rain", "heavy_rain"]);
    expect([...TIME_OF_DAY_PRESETS]).toEqual(["day", "sunset", "night"]);
    expect(normalizeWeather("dry")).toBe("clear");
    expect(normalizeWeather("storm")).toBe("heavy_rain");
    expect(normalizeTimeOfDay("dusk")).toBe("sunset");
    expect(weatherTrackWetness01("clear")).toBe(0);
    expect(weatherTrackWetness01("overcast")).toBeGreaterThan(0);
    expect(weatherTrackWetness01("light_rain")).toBeGreaterThan(weatherTrackWetness01("overcast"));
    expect(weatherTrackWetness01("heavy_rain")).toBe(1);
    expect(trackWetnessFromWaterMm(2.1)).toBeCloseTo(0.5, 5);
    const heavy = createEnvironmentState({ weather: "heavy_rain", timeScale: 0 });
    expect(heavy.trackWetness01).toBeGreaterThan(0.95);
    expect(heavy.weather).toBe("heavy_rain");
  });

  it("auto-enables headlamps at night and in heavy rain", () => {
    expect(headlightsShouldAutoOn(13, "clear", 0)).toBe(false);
    expect(headlightsShouldAutoOn(13, "overcast", 0)).toBe(false);
    expect(headlightsShouldAutoOn(22.5, "clear", 0)).toBe(true);
    expect(headlightsShouldAutoOn(13, "heavy_rain", 1)).toBe(true);
    expect(headlightsShouldAutoOn(18.4, "clear", 0)).toBe(true);
  });

  it("dims overcast lighting without leaving finite bounds", () => {
    const clear = lightingAtHour(13, 0, 320, 0);
    const overcast = lightingAtHour(13, 0, 320, 1);
    const night = lightingAtHour(22.5, 0, 320, 0);
    expect(lightingChannelsInBounds(overcast)).toBe(true);
    expect(overcast.sunIntensity).toBeLessThan(clear.sunIntensity);
    expect(night.night01).toBeGreaterThan(clear.night01);
    expect(RAIN_STREAK_COUNT).toBeGreaterThan(200);
    expect(rainVisible(0.5)).toBe(true);
    expect(rainVisible(0)).toBe(false);
    expect(rainStreakLengthM(1)).toBeGreaterThan(rainStreakLengthM(0.2));
  });

  it("lengthens heavy-rain braking distance on slicks versus wet tyres", () => {
    const slickDry = brakeToSlow("slick", "clear");
    const slickWet = brakeToSlow("slick", "heavy_rain");
    const wetWet = brakeToSlow("wet", "heavy_rain");
    expect(slickWet).toBeGreaterThan(slickDry);
    expect(wetWet).toBeLessThan(slickWet);
  });
});
