/**
 * Day-night lighting interpolation. Pure math, no Three.js or DOM.
 * Colour temperatures and intensities are estimated claymation values.
 */

import { clamp, lerp, wrapAngle } from "../core/units.ts";
import { wrapHour } from "../physics/environment.ts";

export interface DayNightLighting {
  hour: number;
  sunElevationRad: number;
  sunAzimuthRad: number;
  sunIntensity: number;
  hemiIntensity: number;
  ambientIntensity: number;
  exposure: number;
  fogNearM: number;
  fogFarM: number;
  night01: number;
  dusk01: number;
  sky: { r: number; g: number; b: number };
  fog: { r: number; g: number; b: number };
  sunColor: { r: number; g: number; b: number };
  hemiSky: { r: number; g: number; b: number };
  hemiGround: { r: number; g: number; b: number };
}

interface PaletteStop {
  hour: number;
  sky: [number, number, number];
  fog: [number, number, number];
  sun: [number, number, number];
  sunIntensity: number;
  hemiIntensity: number;
  ambientIntensity: number;
  exposure: number;
}

const STOPS: PaletteStop[] = [
  {
    hour: 0,
    sky: [0.05, 0.07, 0.14],
    fog: [0.06, 0.07, 0.12],
    sun: [0.45, 0.52, 0.75],
    sunIntensity: 0.28,
    hemiIntensity: 0.42,
    ambientIntensity: 0.32,
    exposure: 0.92,
  },
  {
    hour: 6.2,
    sky: [0.86, 0.52, 0.38],
    fog: [0.78, 0.48, 0.36],
    sun: [1, 0.62, 0.38],
    sunIntensity: 0.55,
    hemiIntensity: 0.48,
    ambientIntensity: 0.28,
    exposure: 0.92,
  },
  {
    hour: 12,
    sky: [0.435, 0.651, 0.863],
    fog: [0.788, 0.867, 0.941],
    sun: [1, 0.97, 0.9],
    sunIntensity: 1.22,
    hemiIntensity: 0.78,
    ambientIntensity: 0.2,
    exposure: 1.02,
  },
  {
    hour: 18.3,
    sky: [0.78, 0.38, 0.28],
    fog: [0.7, 0.34, 0.26],
    sun: [1, 0.48, 0.28],
    sunIntensity: 0.48,
    hemiIntensity: 0.42,
    ambientIntensity: 0.26,
    exposure: 0.9,
  },
  {
    hour: 21,
    sky: [0.07, 0.08, 0.16],
    fog: [0.07, 0.08, 0.13],
    sun: [0.42, 0.5, 0.78],
    sunIntensity: 0.3,
    hemiIntensity: 0.44,
    ambientIntensity: 0.34,
    exposure: 0.94,
  },
  {
    hour: 24,
    sky: [0.05, 0.07, 0.14],
    fog: [0.06, 0.07, 0.12],
    sun: [0.45, 0.52, 0.75],
    sunIntensity: 0.28,
    hemiIntensity: 0.42,
    ambientIntensity: 0.32,
    exposure: 0.92,
  },
];

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): { r: number; g: number; b: number } {
  return { r: lerp(a[0], b[0], t), g: lerp(a[1], b[1], t), b: lerp(a[2], b[2], t) };
}

function sampleStops(hour: number): { a: PaletteStop; b: PaletteStop; t: number } {
  const h = wrapHour(hour);
  for (let i = 0; i < STOPS.length - 1; i += 1) {
    const a = STOPS[i];
    const b = STOPS[i + 1];
    if (h >= a.hour && h <= b.hour) {
      const span = Math.max(1e-6, b.hour - a.hour);
      return { a, b, t: (h - a.hour) / span };
    }
  }
  return { a: STOPS[0], b: STOPS[1], t: 0 };
}

export function sunDirection(hour: number): { elevationRad: number; azimuthRad: number } {
  const h = wrapHour(hour);
  const dayFrac = (h - 6) / 12;
  const elevationRad = Math.sin(dayFrac * Math.PI) * (Math.PI / 2.35);
  const azimuthRad = wrapAngle(((h - 6) / 24) * Math.PI * 2);
  return { elevationRad, azimuthRad };
}

export function lightingAtHour(hour: number, rainIntensity01 = 0, fogSpanM = 280, overcast01 = 0): DayNightLighting {
  const h = wrapHour(hour);
  const { a, b, t } = sampleStops(h);
  const rain = clamp(rainIntensity01, 0, 1);
  const overcast = clamp(overcast01, 0, 1);
  const sun = sunDirection(h);
  const night01 = clamp(h < 6 || h > 19.2 ? 1 : h < 7.2 ? (7.2 - h) / 1.2 : h > 17.8 ? (h - 17.8) / 1.4 : 0, 0, 1);
  const dusk01 = clamp(1 - Math.abs(h - 18.3) / 1.8, 0, 1) + clamp(1 - Math.abs(h - 6.2) / 1.6, 0, 1);
  const rainDim = 1 - rain * 0.38 - overcast * 0.22;
  const sky = mixRgb(a.sky, b.sky, t);
  const fog = mixRgb(a.fog, b.fog, t);
  const graySky = { r: lerp(sky.r, 0.52, overcast * 0.55), g: lerp(sky.g, 0.55, overcast * 0.55), b: lerp(sky.b, 0.58, overcast * 0.5) };
  const grayFog = { r: lerp(fog.r, 0.58, overcast * 0.45), g: lerp(fog.g, 0.6, overcast * 0.45), b: lerp(fog.b, 0.62, overcast * 0.4) };
  return {
    hour: h,
    sunElevationRad: sun.elevationRad,
    sunAzimuthRad: sun.azimuthRad,
    sunIntensity: Math.max(0, lerp(a.sunIntensity, b.sunIntensity, t) * rainDim),
    hemiIntensity: Math.max(0, lerp(a.hemiIntensity, b.hemiIntensity, t) * (1 - rain * 0.2 - overcast * 0.08)),
    ambientIntensity: Math.max(0.08, lerp(a.ambientIntensity, b.ambientIntensity, t) + rain * 0.04 + overcast * 0.05),
    exposure: clamp(lerp(a.exposure, b.exposure, t) * (1 - rain * 0.08 - overcast * 0.04), 0.55, 1.2),
    fogNearM: Math.max(28, fogSpanM * lerp(0.28, 0.18, Math.max(rain, overcast * 0.55)) * lerp(1, 0.72, night01)),
    fogFarM: Math.max(90, fogSpanM * lerp(1.15, 0.62, Math.max(rain, overcast * 0.5)) * lerp(1, 0.78, night01)),
    night01,
    dusk01: clamp(dusk01, 0, 1),
    sky: graySky,
    fog: grayFog,
    sunColor: mixRgb(a.sun, b.sun, t),
    hemiSky: graySky,
    hemiGround: { r: 0.25, g: 0.43, b: 0.17 },
  };
}

export function lightingChannelsInBounds(light: DayNightLighting): boolean {
  const channels = [
    light.sunIntensity,
    light.hemiIntensity,
    light.ambientIntensity,
    light.exposure,
    light.fogNearM,
    light.fogFarM,
    light.night01,
    light.dusk01,
    light.sky.r,
    light.sky.g,
    light.sky.b,
    light.fog.r,
    light.fog.g,
    light.fog.b,
  ];
  if (light.fogFarM <= light.fogNearM) return false;
  return channels.every((value) => Number.isFinite(value) && value >= 0);
}
