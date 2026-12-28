import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createEnvironmentState,
  headlightsShouldAutoOn,
  normalizeTimeOfDay,
  normalizeWeather,
  trackWetnessFromWaterMm,
  weatherTrackWetness01,
  WEATHER_PRESETS,
  TIME_OF_DAY_PRESETS,
} from "../src/physics/environment.ts";
import { lightingAtHour, lightingChannelsInBounds } from "../src/render/lighting.ts";
import { RAIN_STREAK_COUNT, rainStreakLengthM, rainVisible } from "../src/render/rainMath.ts";
describe("weather, lighting, and wet-track presets", () => {
  it("exposes canonical weather and time-of-day presets with wetness 0..1", () => {
    assert.deepEqual([...WEATHER_PRESETS], ["clear", "overcast", "light_rain", "heavy_rain"]);
    assert.deepEqual([...TIME_OF_DAY_PRESETS], ["day", "sunset", "night"]);
    assert.equal(normalizeWeather("dry"), "clear");
    assert.equal(normalizeWeather("storm"), "heavy_rain");
    assert.equal(normalizeTimeOfDay("dusk"), "sunset");
    assert.equal(weatherTrackWetness01("clear"), 0);
    assert.ok((weatherTrackWetness01("overcast")) > (0));
    assert.ok((weatherTrackWetness01("light_rain")) > (weatherTrackWetness01("overcast")));
    assert.equal(weatherTrackWetness01("heavy_rain"), 1);
    assert.ok(Math.abs((trackWetnessFromWaterMm(2.1)) - (0.5)) < 0.5 * 10 ** -5);
    const heavy = createEnvironmentState({ weather: "heavy_rain", timeScale: 0 });
    assert.ok((heavy.trackWetness01) > (0.95));
    assert.equal(heavy.weather, "heavy_rain");
  });

  it("auto-enables headlamps at night and in heavy rain", () => {
    assert.equal(headlightsShouldAutoOn(13, "clear", 0), false);
    assert.equal(headlightsShouldAutoOn(13, "overcast", 0), false);
    assert.equal(headlightsShouldAutoOn(22.5, "clear", 0), true);
    assert.equal(headlightsShouldAutoOn(13, "heavy_rain", 1), true);
    assert.equal(headlightsShouldAutoOn(18.4, "clear", 0), true);
  });

  it("dims overcast lighting without leaving finite bounds", () => {
    const clear = lightingAtHour(13, 0, 320, 0);
    const overcast = lightingAtHour(13, 0, 320, 1);
    const night = lightingAtHour(22.5, 0, 320, 0);
    assert.equal(lightingChannelsInBounds(overcast), true);
    assert.ok((overcast.sunIntensity) < (clear.sunIntensity));
    assert.ok((night.night01) > (clear.night01));
    assert.ok((RAIN_STREAK_COUNT) > (200));
    assert.equal(rainVisible(0.5), true);
    assert.equal(rainVisible(0), false);
    assert.ok((rainStreakLengthM(1)) > (rainStreakLengthM(0.2)));
  });

});
