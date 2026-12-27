/**
 * Session weather and time-of-day clock.
 *
 * Rain rates, drying, ambient temperatures, and time-scale presets are
 * **estimated**. Weather labels follow the Phase 3 request:
 * dry / damp / rain / storm.
 */

import { clamp, lerp } from "../core/units";

export const ENVIRONMENT_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport Phase 3 environment model",
  note: "Weather presets, rain accumulation, and day-night clock rates are estimated.",
};

export type WeatherPreset = "dry" | "damp" | "rain" | "storm";
export const WEATHER_PRESETS: readonly WeatherPreset[] = ["dry", "damp", "rain", "storm"];

export type TimeOfDayPreset = "dawn" | "day" | "dusk" | "night";
export const TIME_OF_DAY_PRESETS: readonly TimeOfDayPreset[] = ["dawn", "day", "dusk", "night"];

export const TIME_OF_DAY_HOURS: Record<TimeOfDayPreset, number> = {
  dawn: 6.25,
  day: 13,
  dusk: 18.4,
  night: 22.5,
};

export interface EnvironmentState {
  weather: WeatherPreset;
  rainIntensity01: number;
  waterHintMm: number;
  timeOfDayH: number;
  timeScale: number;
  ambientTempC: number;
  trackTempC: number;
  dynamicWeather: boolean;
  weatherPhaseS: number;
}

export interface EnvironmentConfig {
  weather?: WeatherPreset;
  timeOfDayH?: number;
  timeScale?: number;
  dynamicWeather?: boolean;
}

const WEATHER_RAIN: Record<WeatherPreset, number> = {
  dry: 0,
  damp: 0.18,
  rain: 0.58,
  storm: 1,
};

const WEATHER_WATER_MM: Record<WeatherPreset, number> = {
  dry: 0,
  damp: 0.45,
  rain: 1.9,
  storm: 4.4,
};

const WEATHER_AMBIENT_C: Record<WeatherPreset, number> = {
  dry: 27,
  damp: 23,
  rain: 19,
  storm: 17,
};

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

export function rainIntensityForWeather(weather: WeatherPreset): number {
  return WEATHER_RAIN[weather];
}

export function startingWaterMm(weather: WeatherPreset): number {
  return WEATHER_WATER_MM[weather];
}

export function createEnvironmentState(config: EnvironmentConfig = {}): EnvironmentState {
  const weather = config.weather ?? "dry";
  return {
    weather,
    rainIntensity01: rainIntensityForWeather(weather),
    waterHintMm: startingWaterMm(weather),
    timeOfDayH: wrapHour(config.timeOfDayH ?? TIME_OF_DAY_HOURS.day),
    timeScale: Math.max(0, config.timeScale ?? 30),
    ambientTempC: WEATHER_AMBIENT_C[weather],
    trackTempC: WEATHER_AMBIENT_C[weather] + (weather === "dry" ? 8 : 2),
    dynamicWeather: Boolean(config.dynamicWeather),
    weatherPhaseS: 0,
  };
}

function weatherFromRain(rain01: number): WeatherPreset {
  if (rain01 < 0.08) return "dry";
  if (rain01 < 0.35) return "damp";
  if (rain01 < 0.78) return "rain";
  return "storm";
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
    next.weather = state.weather;
  }

  const targetWater = startingWaterMm(next.weather) * (0.35 + 0.65 * next.rainIntensity01);
  const waterRate = next.rainIntensity01 > 0.05 ? 0.18 : -0.07;
  next.waterHintMm = clamp(lerp(state.waterHintMm, targetWater, Math.min(1, Math.abs(waterRate) * dt * 4)) + waterRate * dt * 0.15, 0, 8);
  next.ambientTempC = lerp(state.ambientTempC, WEATHER_AMBIENT_C[next.weather], Math.min(1, dt * 0.4));
  const sunWarm = Math.max(0, Math.sin(((next.timeOfDayH - 6) / 12) * Math.PI));
  next.trackTempC = next.ambientTempC + lerp(1.5, 10, sunWarm) * (1 - next.rainIntensity01 * 0.7);
  return next;
}

export function isWetWeather(weather: WeatherPreset, rainIntensity01 = 0): boolean {
  return weather === "damp" || weather === "rain" || weather === "storm" || rainIntensity01 > 0.12;
}

export function headlightsShouldAutoOn(timeOfDayH: number, weather: WeatherPreset, rainIntensity01 = 0): boolean {
  const hour = wrapHour(timeOfDayH);
  const dark = hour < 6.6 || hour >= 18.15;
  return dark || isWetWeather(weather, rainIntensity01);
}

export function rainLightBlinkOn(timeS: number, wet: boolean): boolean {
  if (!wet) return false;
  const periodS = 1 / 4;
  return timeS % periodS < periodS * 0.5;
}
