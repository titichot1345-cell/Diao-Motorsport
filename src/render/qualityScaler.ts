/**
 * Frame-time quality scaler. Pure math: no Three.js, DOM, or wall clock.
 * Tier steps use hysteresis so a single hitch cannot oscillate the preset.
 * Render pixel ratio eases inside the active tier; shadow maps and scenery
 * LOD distances change only when the tier itself changes.
 */

import { clamp } from "../core/units";

export type QualityTier = "low" | "medium" | "high";
export type QualitySetting = "auto" | QualityTier;

export const QUALITY_TIERS: readonly QualityTier[] = ["low", "medium", "high"];
export const QUALITY_SETTINGS: readonly QualitySetting[] = ["auto", "high", "medium", "low"];

export interface LodBands {
  nearM: number;
  midM: number;
  farM: number;
}

export interface QualityProfile {
  tier: QualityTier;
  /** Upper bound on renderer pixel ratio. Actual ratio is also capped by the device. */
  pixelRatioCap: number;
  shadowMapSize: number;
  shadowsEnabled: boolean;
  /** Half-width of the car-following shadow frustum, metres. */
  shadowExtentM: number;
  shadowNearM: number;
  shadowFarM: number;
  /** Three.js shadow bias. Estimated to suppress acne on the PBR ribbon. */
  shadowBias: number;
  shadowNormalBias: number;
  lodNearM: number;
  lodMidM: number;
  lodFarM: number;
  /** Fraction of planned trees and grass kept. Structures stay. */
  foliageDensity: number;
  vfxBudget: number;
}

export const QUALITY_PROFILES: Record<QualityTier, QualityProfile> = {
  high: {
    tier: "high",
    pixelRatioCap: 2,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    shadowExtentM: 42,
    shadowNearM: 4,
    shadowFarM: 240,
    shadowBias: -0.00035,
    shadowNormalBias: 0.045,
    lodNearM: 78,
    lodMidM: 190,
    lodFarM: 460,
    foliageDensity: 1,
    vfxBudget: 1,
  },
  medium: {
    tier: "medium",
    pixelRatioCap: 1.35,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    shadowExtentM: 34,
    shadowNearM: 4,
    shadowFarM: 210,
    shadowBias: -0.00045,
    shadowNormalBias: 0.055,
    lodNearM: 46,
    lodMidM: 118,
    lodFarM: 270,
    foliageDensity: 0.62,
    vfxBudget: 0.7,
  },
  low: {
    tier: "low",
    pixelRatioCap: 1,
    shadowMapSize: 512,
    shadowsEnabled: false,
    shadowExtentM: 24,
    shadowNearM: 4,
    shadowFarM: 160,
    shadowBias: -0.00055,
    shadowNormalBias: 0.07,
    lodNearM: 26,
    lodMidM: 64,
    lodFarM: 140,
    foliageDensity: 0.38,
    vfxBudget: 0.45,
  },
};

export interface QualityScalerConfig {
  /** EMA above this, sustained, steps the tier down. */
  downgradeFrameMs: number;
  /** EMA below this, sustained, steps the tier up. The gap is the hysteresis band. */
  upgradeFrameMs: number;
  downgradeFrames: number;
  upgradeFrames: number;
  emaAlpha: number;
}

/** 60 Hz render budget with a gap between 14 ms and 21 ms. Estimated, not a device benchmark. */
export const DEFAULT_SCALER_CONFIG: QualityScalerConfig = {
  downgradeFrameMs: 21,
  upgradeFrameMs: 14,
  downgradeFrames: 6,
  upgradeFrames: 18,
  emaAlpha: 0.35,
};

export interface QualityScalerState {
  setting: QualitySetting;
  tier: QualityTier;
  emaFrameMs: number;
  overBudgetFrames: number;
  underBudgetFrames: number;
  /** Multiplier on the tier pixel-ratio cap. 1 is the tier maximum. */
  renderScale: number;
}

export function initialQualityScaler(setting: QualitySetting = "high"): QualityScalerState {
  return {
    setting,
    tier: setting === "auto" ? "high" : setting,
    emaFrameMs: 16.7,
    overBudgetFrames: 0,
    underBudgetFrames: 0,
    renderScale: 1,
  };
}

export function qualityTierLabel(tier: QualityTier): string {
  if (tier === "high") return "High";
  if (tier === "medium") return "Medium";
  return "Low";
}

export function lodBandsFor(tier: QualityTier): LodBands {
  const profile = QUALITY_PROFILES[tier];
  return { nearM: profile.lodNearM, midM: profile.lodMidM, farM: profile.lodFarM };
}

export function vfxBudgetForQuality(quality: QualitySetting | QualityTier): number {
  if (quality === "auto") return QUALITY_PROFILES.medium.vfxBudget;
  return QUALITY_PROFILES[quality].vfxBudget;
}

function stepTier(tier: QualityTier, direction: -1 | 1): QualityTier {
  const index = QUALITY_TIERS.indexOf(tier);
  const next = clamp(index + direction, 0, QUALITY_TIERS.length - 1);
  return QUALITY_TIERS[next];
}

function lockTier(state: QualityScalerState, setting: QualityTier): QualityScalerState {
  return {
    setting,
    tier: setting,
    emaFrameMs: state.emaFrameMs,
    overBudgetFrames: 0,
    underBudgetFrames: 0,
    renderScale: 1,
  };
}

/**
 * Advance the scaler by one render frame.
 * `frameTimeMs` is the measured render interval. Non-positive or non-finite
 * samples leave the tier unchanged so a paused or zero-dt frame cannot upgrade.
 */
export function stepQualityScaler(
  state: QualityScalerState,
  frameTimeMs: number,
  setting: QualitySetting = state.setting,
  config: QualityScalerConfig = DEFAULT_SCALER_CONFIG,
): QualityScalerState {
  if (setting !== "auto") return lockTier(state, setting);

  const sample = Number.isFinite(frameTimeMs) && frameTimeMs > 0 ? frameTimeMs : state.emaFrameMs;
  const alpha = clamp(config.emaAlpha, 0.01, 1);
  const ema = state.emaFrameMs + alpha * (sample - state.emaFrameMs);
  let tier = state.setting === "auto" ? state.tier : state.tier;
  if (state.setting !== "auto") tier = state.tier;
  let over = state.overBudgetFrames;
  let under = state.underBudgetFrames;
  let renderScale = state.renderScale;

  if (!Number.isFinite(frameTimeMs) || frameTimeMs <= 0) {
    return {
      setting: "auto",
      tier,
      emaFrameMs: state.emaFrameMs,
      overBudgetFrames: over,
      underBudgetFrames: under,
      renderScale,
    };
  }

  if (ema > config.downgradeFrameMs) {
    over += 1;
    under = 0;
    if (over >= config.downgradeFrames) {
      const next = stepTier(tier, -1);
      if (next !== tier) renderScale = clamp(renderScale * 0.9, 0.7, 1);
      tier = next;
      over = 0;
    }
  } else if (ema < config.upgradeFrameMs) {
    under += 1;
    over = 0;
    if (under >= config.upgradeFrames) {
      const next = stepTier(tier, 1);
      if (next !== tier) renderScale = clamp(renderScale + 0.1, 0.7, 1);
      tier = next;
      under = 0;
    }
  } else {
    over = Math.max(0, over - 1);
    under = Math.max(0, under - 1);
  }

  return {
    setting: "auto",
    tier,
    emaFrameMs: ema,
    overBudgetFrames: over,
    underBudgetFrames: under,
    renderScale,
  };
}

export function qualityProfile(state: QualityScalerState): QualityProfile {
  const base = QUALITY_PROFILES[state.tier];
  const scale = clamp(state.renderScale, 0.7, 1);
  return { ...base, pixelRatioCap: base.pixelRatioCap * scale };
}

export interface SunlightOffset {
  x: number;
  y: number;
  z: number;
}

/**
 * World-space offset from the player car to the directional light.
 * The shadow camera then looks back at the car, so the tight frustum follows it.
 */
export function sunlightOffsetM(azimuthRad: number, elevationRad: number, extentM: number): SunlightOffset {
  const elev = Math.max(-0.08, elevationRad);
  const radius = Math.max(36, extentM * 2.6);
  return {
    x: Math.cos(azimuthRad) * Math.cos(elev) * radius,
    y: Math.sin(elev) * radius + 14,
    z: Math.sin(azimuthRad) * Math.cos(elev) * radius,
  };
}
