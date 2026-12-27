import { describe, expect, it } from "vitest";
import { createPrototypeCircuit } from "../src/track/circuit";
import { classifySurface, isInsideBarrier, queryTrack } from "../src/track/query";

describe("track surface queries and barriers", () => {
  const track = createPrototypeCircuit();

  it("is a closed synthetic circuit with metric length", () => {
    expect(track.accurate).toBe(false);
    expect(track.provenance).toBe("synthetic-estimated");
    expect(track.lengthM).toBeGreaterThan(700);
    expect(track.samples.length).toBeGreaterThan(200);
    expect(track.checkpoints).toHaveLength(3);
  });

  it("reports asphalt on the centreline and grass in runoff", () => {
    const start = track.samples[20];
    const centre = queryTrack(track, start.position);
    expect(centre.surface).toBe("asphalt");
    expect(Math.abs(centre.lateralM)).toBeLessThan(0.4);

    const grassPoint = {
      x: start.position.x - start.normal.x * (track.roadHalfWidthM + track.kerbWidthM + 2),
      y: start.position.y - start.normal.y * (track.roadHalfWidthM + track.kerbWidthM + 2),
    };
    expect(queryTrack(track, grassPoint).surface).toBe("grass");
  });

  it("does not classify road as grass", () => {
    for (let i = 0; i < track.samples.length; i += 7) {
      const sample = track.samples[i];
      const q = queryTrack(track, sample.position);
      expect(q.surface).toBe("asphalt");
      expect(classifySurface(track, 0, sample.kerb)).toBe("asphalt");
    }
  });

  it("places kerbs only beside the road on curved samples", () => {
    const curved = track.samples.find((sample) => sample.kerb && sample.s > 80);
    expect(curved).toBeTruthy();
    if (!curved) return;
    const side = curved.curvature >= 0 ? 1 : -1;
    const kerbPoint = {
      x: curved.position.x + curved.normal.x * side * (track.roadHalfWidthM + 0.4),
      y: curved.position.y + curved.normal.y * side * (track.roadHalfWidthM + 0.4),
    };
    expect(queryTrack(track, kerbPoint).surface).toBe("kerb");
  });

  it("keeps barrier bounds outside runoff", () => {
    const start = track.samples[40];
    const inside = {
      x: start.position.x - start.normal.x * (track.barrierOffsetM - 0.4),
      y: start.position.y - start.normal.y * (track.barrierOffsetM - 0.4),
    };
    const outside = {
      x: start.position.x - start.normal.x * (track.barrierOffsetM + 1.5),
      y: start.position.y - start.normal.y * (track.barrierOffsetM + 1.5),
    };
    expect(isInsideBarrier(track, inside)).toBe(true);
    expect(isInsideBarrier(track, outside)).toBe(false);
    expect(queryTrack(track, outside).surface).toBe("barrier");
  });
});
