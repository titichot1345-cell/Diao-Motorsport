import { describe, expect, it } from "vitest";
import { TRACK_IDS, loadTrack, listTracks } from "../src/track/catalog";
import { closedLoopGapM } from "../src/track/geometry";
import { isInsideBarrier, queryTrack } from "../src/track/query";

describe("multi-track catalog", () => {
  it("lists ten selectable circuits including Buriram and Nürburgring pack", () => {
    expect(TRACK_IDS).toHaveLength(10);
    expect(TRACK_IDS).toContain("nurburgring-gp");
    expect(TRACK_IDS).toContain("nordschleife");
    expect(listTracks().map((track) => track.id)).toEqual([...TRACK_IDS]);
    const buriram = listTracks().find((track) => track.id === "buriram");
    expect(buriram?.country).toBe("Thailand");
    expect(buriram?.lengthM).toBe(4554);
    expect(buriram?.provenance).toBe("estimated-original");
  });

  it("preserves ODbL attribution on real-world WEC ports", () => {
    for (const id of ["laguna-seca", "spa", "le-mans", "fuji", "portimao", "catalunya"] as const) {
      const track = loadTrack(id);
      expect(track.license).toBe("ODbL 1.0");
      expect(track.attribution).toMatch(/OpenStreetMap/);
      expect(track.attribution).toMatch(/ODbL/);
    }
  });

  it.each([...TRACK_IDS])("loads %s as a closed metric loop with queries and checkpoints", (id) => {
    const track = loadTrack(id);
    expect(track.accurate).toBe(false);
    expect(track.samples.length).toBeGreaterThan(80);
    expect(track.lengthM).toBeGreaterThan(1000);
    expect(closedLoopGapM(track.samples)).toBeLessThan(12);
    expect(Math.abs(track.lengthM - track.generatedLengthM) / track.generatedLengthM).toBeLessThan(0.02);
    expect(track.checkpoints).toHaveLength(3);
    expect(track.checkpoints[0].name).toBe("Start / Finish");
    expect(track.checkpoints[1].s).toBeGreaterThan(track.lengthM * 0.25);
    expect(track.checkpoints[2].s).toBeGreaterThan(track.lengthM * 0.55);

    const mid = track.samples[Math.floor(track.samples.length / 4)];
    const centre = queryTrack(track, mid.position);
    expect(centre.surface).toBe("asphalt");
    expect(Math.abs(centre.lateralM)).toBeLessThan(0.6);
    expect(Number.isFinite(centre.elevationM)).toBe(true);

    const grassPoint = {
      x: mid.position.x + mid.normal.x * (track.roadHalfWidthM + track.kerbWidthM + 2),
      y: mid.position.y + mid.normal.y * (track.roadHalfWidthM + track.kerbWidthM + 2),
    };
    expect(queryTrack(track, grassPoint).surface).toBe("grass");

    const inside = {
      x: mid.position.x + mid.normal.x * (track.barrierOffsetM - 0.5),
      y: mid.position.y + mid.normal.y * (track.barrierOffsetM - 0.5),
    };
    const outside = {
      x: mid.position.x + mid.normal.x * (track.barrierOffsetM + 2),
      y: mid.position.y + mid.normal.y * (track.barrierOffsetM + 2),
    };
    expect(isInsideBarrier(track, inside)).toBe(true);
    expect(isInsideBarrier(track, outside)).toBe(false);
    expect(queryTrack(track, outside).surface).toBe("barrier");
    expect(track.startPose.headingRad).toBeTypeOf("number");
  });
});
