import { beforeAll, describe, expect, it } from "vitest";
import { EXPANSION_PACK_TRACK_IDS, FORMULA_PACK_TRACK_IDS, TRACK_IDS, loadTrack, listTracks, preloadAllPackTracks } from "../src/track/catalog";

beforeAll(async () => {
  await preloadAllPackTracks();
}, 30_000);
import { getExpansionTrack } from "../src/track/expansion02";
import { closedLoopGapM } from "../src/track/geometry";
import { isInsideBarrier, queryTrack } from "../src/track/query";

describe("multi-track catalog", () => {
  it("lists the original circuits plus all 27 Formula Circuits pack tracks", () => {
    expect(FORMULA_PACK_TRACK_IDS).toHaveLength(27);
    expect(EXPANSION_PACK_TRACK_IDS).toHaveLength(144);
    expect(TRACK_IDS).toHaveLength(179);
    expect(TRACK_IDS).toContain("nurburgring-gp");
    expect(TRACK_IDS).toContain("nordschleife");
    expect(TRACK_IDS).toContain("albert-park");
    expect(TRACK_IDS).toContain("spa-2026");
    expect(TRACK_IDS).toContain("catalunya-2026");
    expect(TRACK_IDS).toContain("madrid");
    expect(new Set(TRACK_IDS).size).toBe(TRACK_IDS.length);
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

  it.each(TRACK_IDS.filter((id) => getExpansionTrack(id)?.kind !== "rally"))("loads %s as a closed metric loop with queries and checkpoints", (id) => {
    const track = loadTrack(id);
    expect(track.accurate).toBe(false);
    expect(track.samples.length).toBeGreaterThan(40);
    expect(track.lengthM).toBeGreaterThan(300);
    expect(track.samples.length).toBeGreaterThan(40);
    expect(closedLoopGapM(track.samples)).toBeLessThan(12);
    expect(Math.abs(track.lengthM - track.generatedLengthM) / track.generatedLengthM).toBeLessThan(0.03);
    expect(track.checkpoints).toHaveLength(3);
    expect(track.checkpoints[0].name).toBe("Start / Finish");
    expect(track.checkpoints[1].s).toBeGreaterThan(track.lengthM * 0.2);
    expect(track.checkpoints[2].s).toBeGreaterThan(track.lengthM * 0.5);

    const mid = track.samples[Math.floor(track.samples.length / 4)];
    const centre = queryTrack(track, mid.position);
    expect(centre.surface).toBe("asphalt");
    expect(Math.abs(centre.lateralM)).toBeLessThan(0.6);
    expect(Number.isFinite(centre.elevationM)).toBe(true);

    const localHalf = mid.halfWidthM ?? track.roadHalfWidthM;
    const grassPoint = {
      x: mid.position.x + mid.normal.x * (localHalf + track.kerbWidthM + 2),
      y: mid.position.y + mid.normal.y * (localHalf + track.kerbWidthM + 2),
    };
    expect(queryTrack(track, grassPoint).surface).toBe("grass");

    const inside = {
      x: mid.position.x + mid.normal.x * (track.barrierOffsetM - 0.5),
      y: mid.position.y + mid.normal.y * (track.barrierOffsetM - 0.5),
    };
    expect(isInsideBarrier(track, inside)).toBe(true);
    let outsideFound = false;
    for (let extra = 2; extra <= 80; extra += 2) {
      const outside = {
        x: mid.position.x + mid.normal.x * (track.barrierOffsetM + extra),
        y: mid.position.y + mid.normal.y * (track.barrierOffsetM + extra),
      };
      if (!isInsideBarrier(track, outside) && queryTrack(track, outside).surface === "barrier") {
        outsideFound = true;
        break;
      }
    }
    expect(outsideFound).toBe(true);
    expect(track.startPose.headingRad).toBeTypeOf("number");
  });
});
