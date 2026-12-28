import { beforeAll, describe, expect, it } from "vitest";
import { FIXED_DT_S } from "../src/core/timestep";
import { emptyDriveInput } from "../src/input/types";
import { createVehicleState, integrateVehicle } from "../src/physics/vehicle";
import { getVehiclePreset } from "../src/physics/params";
import { generateRacingLine } from "../src/track/racingLine";
import { FORMULA_PACK_TRACK_IDS, loadTrack, preloadAllPackTracks } from "../src/track/catalog";

beforeAll(async () => {
  await preloadAllPackTracks();
}, 30_000);
import { generateRacingLine as generateLine } from "../src/track/racingLine";
import { queryTrack } from "../src/track/query";
import { assistsForDifficulty, PLAYER_DIFFICULTY_LEVELS } from "../src/physics/playerDifficulty";
import { requestManualShift, gearLabel } from "../src/physics/gearbox";
import { DIFFICULTY_PROFILES } from "../src/ai/difficulty";
import { CLASS_PHYSICS_PROFILES } from "../src/physics/classProfiles";

describe("6DOF rigid body, assists, racing line, AI, and pack tracks", () => {
  it("integrates heave, pitch, roll, yaw, surge, and sway with suspension travel", () => {
    const track = loadTrack("clayridge");
    const params = getVehiclePreset("F01");
    let state = createVehicleState(track, params);
    expect(state.qw).toBeGreaterThan(0.9);
    expect(state.zM).toBeGreaterThan(0);
    for (let i = 0; i < 180; i += 1) {
      state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 1, steer: 0.4 }, FIXED_DT_S, track, params);
    }
    expect(Number.isFinite(state.zM)).toBe(true);
    expect(Number.isFinite(state.qx + state.qy + state.qz + state.qw)).toBe(true);
    expect(Math.abs(state.surgeMs) + Math.abs(state.uMs)).toBeGreaterThan(4);
    expect(state.wheels.fl.compressionM).toBeGreaterThanOrEqual(0);
    expect(state.wheels.fr.compressionM).toBeLessThanOrEqual(params.suspensionTravelM + 0.01);
    expect(Math.abs(state.yawRateRadS) + Math.abs(state.rollRateRadS) + Math.abs(state.pitchRateRadS)).toBeGreaterThan(0);
  });

  it("exposes reverse and neutral labels and five player difficulty defaults", () => {
    expect(gearLabel(-1)).toBe("R");
    expect(gearLabel(0)).toBe("N");
    expect(requestManualShift(1, 6, false, true)).toBe(0);
    expect(requestManualShift(0, 6, false, true)).toBe(-1);
    expect(PLAYER_DIFFICULTY_LEVELS).toEqual([1, 2, 3, 4, 5]);
    expect(assistsForDifficulty(1).abs).toBe("high");
    expect(assistsForDifficulty(5).gearbox).toBe("manual");
    expect(assistsForDifficulty(5).abs).toBe("off");
    const overridden = { ...assistsForDifficulty(1), abs: "off" as const };
    expect(overridden.abs).toBe("off");
  });

  it("builds a colour-coded racing line for pack tracks and existing circuits", () => {
    for (const id of ["clayridge", "nurburgring-gp", "nordschleife"] as const) {
      const track = loadTrack(id);
      const line = generateRacingLine(track);
      expect(line.points.length).toBe(track.samples.length);
      expect(line.points.some((point) => point.phase === "brake")).toBe(true);
      expect(line.points.some((point) => point.phase === "accel")).toBe(true);
      const mid = queryTrack(track, track.samples[10].position);
      expect(mid.surface).toBe("asphalt");
    }
    const gp = loadTrack("nurburgring-gp");
    const nord = loadTrack("nordschleife");
    expect(gp.officialLengthM).toBe(5148);
    expect(nord.officialLengthM).toBe(20832);
    expect(gp.visualGlbUrl).toMatch(/nurburgring-gp\.glb/);
    expect(nord.visualGlbUrl).toMatch(/nordschleife\.glb/);
    expect(gp.attribution).toMatch(/OpenStreetMap/);
    expect(nord.attribution).toMatch(/TUMFTM|Bacinger|OpenTrackData/);
  });

  it("registers and loads all 27 Formula Circuits pack tracks with GLB urls and racing lines", () => {
    expect(FORMULA_PACK_TRACK_IDS).toHaveLength(27);
    for (const id of FORMULA_PACK_TRACK_IDS) {
      const track = loadTrack(id);
      expect(track.visualGlbUrl, id).toMatch(/models\/tracks\/T\d{2}_.+\.glb/);
      expect(track.collisionGlbUrl, id).toMatch(/_collision\.glb$/);
      expect(track.samples.length).toBeGreaterThan(80);
      expect(track.checkpoints).toHaveLength(3);
      const line = generateLine(track);
      expect(line.points.length).toBe(track.samples.length);
      const mid = queryTrack(track, track.samples[Math.floor(track.samples.length / 3)].position);
      expect(mid.surface).toBe("asphalt");
    }
  });

  it("scales AI skill from 60% to 120% and keeps class aero/mass distinct", () => {
    expect(DIFFICULTY_PROFILES.easy.skillPct).toBe(60);
    expect(DIFFICULTY_PROFILES.pro.skillPct).toBe(120);
    expect(DIFFICULTY_PROFILES.pro.paceScale).toBeGreaterThan(DIFFICULTY_PROFILES.easy.paceScale);
    expect(CLASS_PHYSICS_PROFILES.rally1.drivetrain).toBe("awd");
    expect(CLASS_PHYSICS_PROFILES.rally4.drivetrain).toBe("fwd");
    expect(CLASS_PHYSICS_PROFILES.formula.drivetrain).toBe("rwd");
  });
});
