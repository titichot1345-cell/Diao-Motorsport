/**
 * Session weather and time-of-day clock.
 *
 * Rain rates, drying, ambient temperatures, track wetness, and time-scale
 * presets are **estimated**. Canonical labels follow the weather/lighting
 * slice: Clear / Overcast / Light Rain / Heavy Rain and Day / Sunset / Night.
 * Legacy ids (`dry`, `damp`, `rain`, `storm`, `dawn`, `dusk`) remain accepted
 * at the boundary and normalize to the canonical presets.
 */

import { clamp, lerp } from "../core/units.ts";

export const ENVIRONMENT_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport weather and lighting model",
  note: "Weather presets, rain accumulation, track wetness, and day-night clock rates are estimated.",
};

export type WeatherPreset = "clear" | "overcast" | "light_rain" | "heavy_rain";
export type WeatherPresetAlias = WeatherPreset | "dry" | "damp" | "rain" | "storm";
export const WEATHER_PRESETS: readonly WeatherPreset[] = ["clear", "overcast", "light_rain", "heavy_rain"];

export const WEATHER_LABELS: Record<WeatherPreset, string> = {
  clear: "Clear",
  overcast: "Overcast",
  light_rain: "Light Rain",
  heavy_rain: "Heavy Rain",
};

export type TimeOfDayPreset = "day" | "sunset" | "night";
export type TimeOfDayPresetAlias = TimeOfDayPreset | "dawn" | "dusk";
export const TIME_OF_DAY_PRESETS: readonly TimeOfDayPreset[] = ["day", "sunset", "night"];

export const TIME_OF_DAY_LABELS: Record<TimeOfDayPreset, string> = {
  day: "Day",
  sunset: "Sunset",
  night: "Night",
};

export const TIME_OF_DAY_HOURS: Record<TimeOfDayPreset, number> = {
  day: 13,
  sunset: 18.4,
  night: 22.5,
};

export interface EnvironmentState {
  weather: WeatherPreset;
  rainIntensity01: number;
  waterHintMm: number;
  trackWetness01: number;
  timeOfDayH: number;
  timeScale: number;
  ambientTempC: number;
  trackTempC: number;
  dynamicWeather: boolean;
  weatherPhaseS: number;
}

export interface EnvironmentConfig {
  weather?: WeatherPresetAlias | string;
  timeOfDayH?: number;
  timeScale?: number;
  dynamicWeather?: boolean;
}

const WEATHER_RAIN: Record<WeatherPreset, number> = {
  clear: 0,
  overcast: 0,
  light_rain: 0.48,
  heavy_rain: 1,
};

const WEATHER_WATER_MM: Record<WeatherPreset, number> = {
  clear: 0,
  overcast: 0.1,
  light_rain: 1.8,
  heavy_rain: 4.2,
};

const WEATHER_AMBIENT_C: Record<WeatherPreset, number> = {
  clear: 27,
  overcast: 22,
  light_rain: 19,
  heavy_rain: 17,
};

const WEATHER_ALIASES: Record<string, WeatherPreset> = {
  clear: "clear",
  overcast: "overcast",
  light_rain: "light_rain",
  heavy_rain: "heavy_rain",
  dry: "clear",
  damp: "light_rain",
  rain: "light_rain",
  storm: "heavy_rain",
};

const TIME_ALIASES: Record<string, TimeOfDayPreset> = {
  day: "day",
  sunset: "sunset",
  night: "night",
  dawn: "day",
  dusk: "sunset",
};

export function normalizeWeather(value: string | undefined): WeatherPreset {
  if (!value) return "clear";
  return WEATHER_ALIASES[value] ?? "clear";
}

export function normalizeTimeOfDay(value: string | undefined): TimeOfDayPreset {
  if (!value) return "day";
  return TIME_ALIASES[value] ?? "day";
}

export function isWeatherPreset(value: string): value is WeatherPreset {
  return (WEATHER_PRESETS as readonly string[]).includes(value);
}

export function isTimeOfDayPreset(value: string): value is TimeOfDayPreset {
  return (TIME_OF_DAY_PRESETS as readonly string[]).includes(value);
}

export function wrapHour(hour: number): number {
  const wrapped = hour % 24;
  return wrapped < 0 ? wrapped + 24 : wrapped;
}

export function rainIntensityForWeather(weather: WeatherPresetAlias | string): number {
  return WEATHER_RAIN[normalizeWeather(weather)];
}

export function startingWaterMm(weather: WeatherPresetAlias | string): number {
  return WEATHER_WATER_MM[normalizeWeather(weather)];
}

/** Standing-water millimetres mapped onto a 0..1 track wetness scale. Estimated. */
export function trackWetnessFromWaterMm(waterDepthMm: number): number {
  return clamp(waterDepthMm / 4.2, 0, 1);
}

export function weatherTrackWetness01(weather: WeatherPresetAlias | string): number {
  return trackWetnessFromWaterMm(startingWaterMm(weather));
}

export function weatherOvercast01(weather: WeatherPresetAlias | string, rainIntensity01 = 0): number {
  const preset = normalizeWeather(weather);
  if (preset === "overcast") return 1;
  if (preset === "light_rain") return 0.72;
  if (preset === "heavy_rain") return 0.92;
  return clamp(rainIntensity01 * 0.85, 0, 1);
}

export function createEnvironmentState(config: EnvironmentConfig = {}): EnvironmentState {
  const weather = normalizeWeather(config.weather);
  const waterHintMm = startingWaterMm(weather);
  return {
    weather,
    rainIntensity01: rainIntensityForWeather(weather),
    waterHintMm,
    trackWetness01: trackWetnessFromWaterMm(waterHintMm),
    timeOfDayH: wrapHour(config.timeOfDayH ?? TIME_OF_DAY_HOURS.day),
    timeScale: Math.max(0, config.timeScale ?? 30),
    ambientTempC: WEATHER_AMBIENT_C[weather],
    trackTempC: WEATHER_AMBIENT_C[weather] + (weather === "clear" ? 8 : weather === "overcast" ? 4 : 2),
    dynamicWeather: Boolean(config.dynamicWeather),
    weatherPhaseS: 0,
  };
}

function weatherFromRain(rain01: number): WeatherPreset {
  if (rain01 < 0.08) return "clear";
  if (rain01 < 0.28) return "overcast";
  if (rain01 < 0.78) return "light_rain";
  return "heavy_rain";
}

export function stepEnvironment(state: EnvironmentState, dtS: number): EnvironmentState {
  const dt = Math.max(0, dtS);
  const next: EnvironmentState = { ...state };
  next.timeOfDayH = wrapHour(state.timeOfDayH + (dt * state.timeScale) / 3600);
  next.weatherPhaseS = state.weatherPhaseS + dt;

  if (state.dynamicWeather) {
    const wave = 0.5 + 0.5 * Math.sin(next.weatherPhaseS * 0.035);
    next.rainIntensity01 = clamp(wave, 0, 1);
    next.weather = weatherFromRain(next.rainIntensity01);
  } else {
    next.rainIntensity01 = rainIntensityForWeather(state.weather);
    next.weather = normalizeWeather(state.weather);
  }

  const targetWater = startingWaterMm(next.weather) * (0.35 + 0.65 * Math.max(next.rainIntensity01, next.weather === "overcast" ? 0.2 : 0));
  const waterRate = next.rainIntensity01 > 0.05 ? 0.18 : -0.07;
  next.waterHintMm = clamp(lerp(state.waterHintMm, targetWater, Math.min(1, Math.abs(waterRate) * dt * 4)) + waterRate * dt * 0.15, 0, 8);
  next.trackWetness01 = trackWetnessFromWaterMm(next.waterHintMm);
  next.ambientTempC = lerp(state.ambientTempC, WEATHER_AMBIENT_C[next.weather], Math.min(1, dt * 0.4));
  const sunWarm = Math.max(0, Math.sin(((next.timeOfDayH - 6) / 12) * Math.PI));
  next.trackTempC = next.ambientTempC + lerp(1.5, 10, sunWarm) * (1 - next.rainIntensity01 * 0.7);
  return next;
}

export function isWetWeather(weather: WeatherPresetAlias | string, rainIntensity01 = 0): boolean {
  const preset = normalizeWeather(weather);
  return preset === "light_rain" || preset === "heavy_rain" || rainIntensity01 > 0.12;
}

export function headlightsShouldAutoOn(timeOfDayH: number, weather: WeatherPresetAlias | string, rainIntensity01 = 0): boolean {
  const hour = wrapHour(timeOfDayH);
  const dark = hour < 6.6 || hour >= 18.15;
  const preset = normalizeWeather(weather);
  return dark || preset === "heavy_rain" || rainIntensity01 >= 0.85;
}

export function rainLightBlinkOn(timeS: number, wet: boolean): boolean {
  if (!wet) return false;
  const periodS = 1 / 4;
  return timeS % periodS < periodS * 0.5;
}
