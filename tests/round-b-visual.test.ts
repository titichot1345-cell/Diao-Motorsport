import { beforeAll, describe, expect, it } from "vitest";
import { loadTrack, preloadAllPackTracks } from "../src/track/catalog";
import { createContourSampler, type ContourScratch } from "../src/render/terrainField";
import { buildScenery } from "../src/render/scenery";
import { disposeObject3D } from "../src/render/dispose";
import {
  CHASE_CLEARANCE_M,
  chaseFovDeg,
  createChaseCameraState,
  stepChaseCamera,
  type ChaseCameraInput,
} from "../src/render/chaseCamera";
import {
  DEFAULT_SCALER_CONFIG,
  QUALITY_PROFILES,
  initialQualityScaler,
  lodBandsFor,
  stepQualityScaler,
} from "../src/render/qualityScaler";
import {
  clearsBarrierCorridor,
  lodTierForDistance,
  planTracksideAnchors,
  resolveAnchorTier,
  treeVariantForTrack,
} from "../src/render/sceneryPlan";
import { lightingAtHour, lightingChannelsInBounds } from "../src/render/lighting";
import { weatherOvercast01 } from "../src/physics/environment";

function settle(input: Omit<ChaseCameraInput, "dtS">, steps = 180): ReturnType<typeof stepChaseCamera> {
  let state = createChaseCameraState();
  let stepped = stepChaseCamera(state, { ...input, dtS: 1 / 60 });
  for (let i = 0; i < steps; i += 1) {
    stepped = stepChaseCamera(stepped.state, { ...input, dtS: 1 / 60 });
  }
  return stepped;
}

const flatGround = () => -100;

beforeAll(async () => {
  await preloadAllPackTracks();
}, 60_000);

describe("terrain-grounded LOD placement", () => {
  it("keeps trees, grass, and buildings outside the barrier and on the contour", () => {
    for (const id of ["spa-2026", "nordschleife"] as const) {
      const track = loadTrack(id);
      const sampleAt = createContourSampler(track);
      const scratch: ContourScratch = { heightM: 0, distM: 0, lateralM: 0 };
      const anchors = planTracksideAnchors(track, sampleAt);
      expect(anchors.filter((anchor) => anchor.kind === "tree").length).toBeGreaterThan(40);
      expect(anchors.filter((anchor) => anchor.kind === "grass").length).toBeGreaterThan(40);
      expect(anchors.some((anchor) => anchor.kind === "grandstand")).toBe(true);
      expect(anchors.some((anchor) => anchor.kind === "marshal")).toBe(true);
      expect(anchors.some((anchor) => anchor.kind === "pit")).toBe(true);
      for (const anchor of anchors) {
        expect(clearsBarrierCorridor(anchor.distM, anchor.lateralAbsM, track.barrierOffsetM), `${id} ${anchor.kind}`).toBe(true);
        sampleAt(anchor.xM, anchor.yM, scratch);
        expect(anchor.heightM).toBeCloseTo(scratch.heightM, 4);
        expect(scratch.distM).toBeGreaterThan(track.barrierOffsetM);
      }
      const variants = new Set(anchors.filter((anchor) => anchor.kind === "tree").map((anchor) => anchor.variant));
      if (id === "nordschleife") {
        expect(variants.has("conifer")).toBe(true);
        expect(variants.has("urban")).toBe(false);
        expect(variants.has("palm")).toBe(false);
      } else {
        expect(variants.has("deciduous") || variants.has("conifer")).toBe(true);
        expect(variants.has("urban")).toBe(false);
      }
    }
  }, 30_000);

  it("switches LOD tiers by distance and tightens the bands on lower quality", () => {
    const high = lodBandsFor("high");
    const low = lodBandsFor("low");
    expect(lodTierForDistance(10, high)).toBe("near");
    expect(lodTierForDistance(high.nearM, high)).toBe("mid");
    expect(lodTierForDistance(high.midM, high)).toBe("far");
    expect(lodTierForDistance(high.farM, high)).toBe("culled");
    expect(lodTierForDistance(100, high)).toBe("mid");
    expect(lodTierForDistance(100, low)).not.toBe("near");
    expect(low.farM).toBeLessThan(high.farM);
    expect(QUALITY_PROFILES.low.foliageDensity).toBeLessThan(QUALITY_PROFILES.high.foliageDensity);

    const near = resolveAnchorTier(0, 0, 0, 4, 0, high, 1);
    const far = resolveAnchorTier(0, 0, 0, high.midM + 8, 0, high, 1);
    const culled = resolveAnchorTier(0, 0, 0, high.farM + 20, 0, high, 1);
    expect(near).toBe("near");
    expect(far).toBe("far");
    expect(culled).toBe("culled");
    let thinned = 0;
    for (let i = 0; i < 40; i += 1) {
      if (resolveAnchorTier(i, 0, 0, 4, 0, high, 0.2) === "culled") thinned += 1;
    }
    expect(thinned).toBeGreaterThan(10);
  });

  it("builds named LOD groups for a catalog circuit", () => {
    const track = loadTrack("clayridge");
    const scenery = buildScenery(track);
    expect(scenery.getObjectByName("treeline")).toBeTruthy();
    expect(scenery.getObjectByName("grass")).toBeTruthy();
    expect(scenery.getObjectByName("grandstand")).toBeTruthy();
    expect(scenery.getObjectByName("marshal_posts")).toBeTruthy();
    expect(scenery.getObjectByName("pit_complex")).toBeTruthy();
    expect(scenery.getObjectByName("start_gantry")).toBeTruthy();
    expect(Number(scenery.userData.treeInstances)).toBeGreaterThan(10);
    expect(treeVariantForTrack("monaco", 0.1)).toBe("urban");
    expect(treeVariantForTrack("monaco", 0.95)).toBe("palm");
    disposeObject3D(scenery);
  });
});

describe("dynamic quality scaler", () => {
  it("steps down one tier at a time and holds through the hysteresis band", () => {
    let state = initialQualityScaler("auto");
    expect(state.tier).toBe("high");
    for (let i = 0; i < DEFAULT_SCALER_CONFIG.downgradeFrames; i += 1) {
      state = stepQualityScaler(state, 32, "auto");
    }
    expect(state.tier).toBe("medium");
    for (let i = 0; i < DEFAULT_SCALER_CONFIG.downgradeFrames; i += 1) {
      state = stepQualityScaler(state, 32, "auto");
    }
    expect(state.tier).toBe("low");

    // EMA must fall through the hysteresis band before the upgrade counter starts.
    for (let i = 0; i < 40 && state.emaFrameMs >= DEFAULT_SCALER_CONFIG.upgradeFrameMs; i += 1) {
      state = stepQualityScaler(state, 10, "auto");
      expect(state.tier).toBe("low");
    }
    expect(state.emaFrameMs).toBeLessThan(DEFAULT_SCALER_CONFIG.upgradeFrameMs);
    const underBefore = state.underBudgetFrames;
    for (let i = underBefore; i < DEFAULT_SCALER_CONFIG.upgradeFrames - 1; i += 1) {
      state = stepQualityScaler(state, 10, "auto");
    }
    expect(state.tier).toBe("low");
    state = stepQualityScaler(state, 10, "auto");
    expect(state.tier).toBe("medium");

    const held = state.tier;
    for (let i = 0; i < 40; i += 1) {
      state = stepQualityScaler(state, i % 2 === 0 ? 30 : 10, "auto");
    }
    expect(state.tier).toBe(held);

    const manual = stepQualityScaler(initialQualityScaler("high"), 40, "high");
    let locked = manual;
    for (let i = 0; i < 30; i += 1) locked = stepQualityScaler(locked, 40, "high");
    expect(locked.tier).toBe("high");
    expect(locked.setting).toBe("high");
  });

  it("does not change tier when frame time stays inside the hysteresis band", () => {
    let state = initialQualityScaler("auto");
    for (let i = 0; i < 24; i += 1) state = stepQualityScaler(state, 17.5, "auto");
    expect(state.tier).toBe("high");
    expect(state.overBudgetFrames).toBe(0);
  });
});

describe("natural chase camera", () => {
  const base: Omit<ChaseCameraInput, "dtS"> = {
    xM: 0,
    yM: 0,
    elevationM: 2,
    headingRad: 0,
    speedMs: 0,
    yawRateRadS: 0,
    lateralMs: 0,
    grade: 0,
    bankSlope: 0,
    groundHeightM: flatGround,
  };

  it("widens FOV with speed and caps it", () => {
    expect(chaseFovDeg(0)).toBeCloseTo(56, 5);
    expect(chaseFovDeg(27.5)).toBeGreaterThan(chaseFovDeg(0));
    expect(chaseFovDeg(55)).toBeGreaterThan(chaseFovDeg(27.5));
    expect(chaseFovDeg(200)).toBeCloseTo(chaseFovDeg(55), 5);
  });

  it("damps toward the follow pose instead of snapping", () => {
    let state = createChaseCameraState();
    let stepped = stepChaseCamera(state, { ...base, dtS: 1 / 60 });
    const startX = stepped.pose.positionX;
    stepped = stepChaseCamera(stepped.state, { ...base, xM: 20, dtS: 1 / 60 });
    expect(Math.abs(stepped.pose.positionX - startX)).toBeGreaterThan(0.05);
    expect(stepped.pose.positionX).toBeLessThan(20 - 6);
    const settled = settle({ ...base, xM: 20 });
    expect(settled.pose.positionX).toBeGreaterThan(20 - 10.5);
    expect(settled.pose.positionX).toBeLessThan(20 - 6.5);
    expect(Number.isFinite(settled.pose.lookY)).toBe(true);
  });

  it("swings opposite the yaw rate, rolls with bank, and pitches the look target on a climb", () => {
    const straight = settle(base);
    const leftTurn = settle({ ...base, yawRateRadS: 0.8 });
    const rightTurn = settle({ ...base, yawRateRadS: -0.8 });
    expect(leftTurn.pose.positionZ).toBeGreaterThan(straight.pose.positionZ + 0.2);
    expect(rightTurn.pose.positionZ).toBeLessThan(straight.pose.positionZ - 0.2);

    const banked = settle({ ...base, bankSlope: 0.35 });
    expect(Math.hypot(banked.pose.upX, banked.pose.upZ)).toBeGreaterThan(0.02);
    expect(banked.pose.upY).toBeGreaterThan(0.9);

    const climb = settle({ ...base, grade: 0.28 });
    expect(climb.pose.lookY).toBeGreaterThan(straight.pose.lookY + 0.3);
  });

  it("keeps the camera above a crest under its footprint", () => {
    const crest = settle({
      ...base,
      xM: 20,
      elevationM: 4,
      groundHeightM: (xM) => (xM < 16 ? 9 : 4),
    });
    expect(crest.pose.positionX).toBeLessThan(16);
    expect(crest.pose.positionY).toBeGreaterThanOrEqual(9 + CHASE_CLEARANCE_M - 1e-6);
    expect(crest.pose.clearanceM).toBeGreaterThanOrEqual(CHASE_CLEARANCE_M - 1e-6);
  });
});

describe("weather and time-of-day atmosphere", () => {
  it("keeps day, sunset, and night lighting finite across the four weather presets", () => {
    const hours = [13, 18.4, 22.5];
    const weather = ["clear", "overcast", "light_rain", "heavy_rain"] as const;
    for (const hour of hours) {
      const clear = lightingAtHour(hour, 0, 420, weatherOvercast01("clear", 0));
      expect(lightingChannelsInBounds(clear)).toBe(true);
      for (const preset of weather) {
        const rain = preset === "light_rain" ? 0.48 : preset === "heavy_rain" ? 1 : 0;
        const light = lightingAtHour(hour, rain, 420, weatherOvercast01(preset, rain));
        expect(lightingChannelsInBounds(light)).toBe(true);
        if (preset !== "clear") expect(light.fogFarM).toBeLessThanOrEqual(clear.fogFarM + 1e-6);
      }
    }
    const noon = lightingAtHour(13, 0, 420, 0);
    const sunset = lightingAtHour(18.4, 0, 420, 0);
    const night = lightingAtHour(22.5, 0, 420, 0);
    expect(sunset.dusk01).toBeGreaterThan(noon.dusk01);
    expect(night.night01).toBeGreaterThan(noon.night01);
    expect(noon.sunIntensity).toBeGreaterThan(night.sunIntensity);
  });
});
