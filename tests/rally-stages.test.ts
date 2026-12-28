import { beforeAll, describe, expect, it } from "vitest";
import { TRACK_IDS, isTrackId, loadTrack, preloadAllPackTracks } from "../src/track/catalog";
import { EXPANSION_TRACKS, RALLY_STAGE_CATALOG } from "../src/track/expansion02";
import { poseAtStation } from "../src/track/circuit";
import { queryTrack } from "../src/track/query";
import { generateRacingLine } from "../src/track/racingLine";
import { gridPose } from "../src/ai/grid";
import { createRaceState, updateRace } from "../src/race/session";

beforeAll(async () => {
  await preloadAllPackTracks();
}, 30_000);

const rally = EXPANSION_TRACKS.filter((track) => track.kind === "rally");

describe("point-to-point rally stages", () => {
  it("registers 85 available rally stages and leaves the rest unavailable", () => {
    expect(rally).toHaveLength(85);
    expect(RALLY_STAGE_CATALOG.filter((stage) => stage.available).map((stage) => stage.id).sort())
      .toEqual(rally.map((track) => track.id).sort());
    for (const stage of RALLY_STAGE_CATALOG) {
      expect(isTrackId(stage.id)).toBe(stage.available);
    }
    expect(new Set(rally.map((track) => track.event)).size).toBe(13);
  });

  it.each(rally.map((track) => track.id))("loads and completes %s from start to finish", (id) => {
    const meta = rally.find((track) => track.id === id)!;
    expect(TRACK_IDS).toContain(id);
    const track = loadTrack(id);
    expect(track.closed).toBe(false);
    expect(track.layoutType).toBe("point-to-point");
    expect(track.visualGlbUrl).toBe(meta.visualGlb);
    expect(track.collisionGlbUrl).toBe(meta.collisionGlb);
    expect(Math.abs(track.lengthM - track.generatedLengthM) / track.generatedLengthM).toBeLessThan(0.03);
    expect(track.checkpoints.map((gate) => gate.name)).toEqual(["Start", "Sector 2", "Sector 3", "Finish"]);

    const first = track.samples[0];
    const second = track.samples[1];
    expect(track.startPose.headingRad).toBeCloseTo(
      Math.atan2(second.position.y - first.position.y, second.position.x - first.position.x), 5,
    );
    for (const slot of [0, 1, 15]) {
      const grid = gridPose(track, slot);
      expect(grid.sM).toBeLessThan(track.lengthM * 0.11);
      expect(queryTrack(track, { x: grid.xM, y: grid.yM }).onRoad).toBe(true);
    }
    const mid = track.samples[Math.floor(track.samples.length / 2)];
    const centre = queryTrack(track, mid.position);
    expect(centre.onRoad).toBe(true);
    if (track.surfaceProfile === "mixed") {
      expect(["gravel", "dirt", "asphalt", "snow"]).toContain(centre.surface);
    } else {
      expect(centre.surface).toBe(track.defaultSurface);
    }
    expect(Number.isFinite(centre.elevationM)).toBe(true);

    const end = track.samples[track.samples.length - 1];
    const endPose = poseAtStation(track, track.lengthM + 20);
    expect(endPose.position.x).toBeCloseTo(end.position.x, 4);
    expect(endPose.position.y).toBeCloseTo(end.position.y, 4);
    expect(queryTrack(track, end.position).s).toBeCloseTo(track.lengthM, 4);
    expect(generateRacingLine(track).points).toHaveLength(track.samples.length);

    let race = createRaceState();
    for (const gate of track.checkpoints.slice(1)) {
      const before = poseAtStation(track, gate.s - 5).position;
      const after = poseAtStation(track, gate.s).position;
      race = updateRace(race, track, before, after, 10);
    }
    expect(race.finishedLaps).toBe(1);
    expect(race.running).toBe(false);
    expect(race.bestLapTimeS).toBe(30);
  });
});
