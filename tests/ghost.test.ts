import { describe, expect, it } from "vitest";
import { createMemoryStore } from "../src/race/storage";
import { GhostBook, formatGhostDeltaS, liveGhostDeltaS, sampleGhostPose } from "../src/replay/ghost";
import type { InputReplay, PoseKeyframe } from "../src/replay/inputReplay";
import { DEFAULT_ASSISTS } from "../src/physics/assists";
import { defaultCarSetup } from "../src/physics/setup";
import { getVehiclePreset } from "../src/physics/params";

function frames(): PoseKeyframe[] {
  return [
    { timeS: 0, sM: 0, xM: 0, yM: 0, zM: 0.4, headingRad: 0, speedMs: 20, steerRad: 0, wheelOmegaRadS: 40, gear: 2, rpm: 4000, throttle: 1, brake: 0 },
    { timeS: 1, sM: 20, xM: 20, yM: 0, zM: 0.4, headingRad: 0.2, speedMs: 22, steerRad: 0.05, wheelOmegaRadS: 44, gear: 3, rpm: 5000, throttle: 1, brake: 0 },
    { timeS: 2, sM: 44, xM: 40, yM: 8, zM: 0.5, headingRad: 0.4, speedMs: 18, steerRad: 0.1, wheelOmegaRadS: 36, gear: 3, rpm: 4800, throttle: 0.4, brake: 0.2 },
  ];
}

function fakeReplay(lapTimeS: number): InputReplay {
  const params = getVehiclePreset("F01");
  return {
    version: 1,
    metadata: {
      physicsVersion: "diao-6dof-120hz-v1",
      physicsHz: 120,
      trackId: "clayridge",
      carId: "F01",
      setup: defaultCarSetup(params),
      weather: "clear",
      timeOfDay: "day",
      compound: "slick",
      assists: { ...DEFAULT_ASSISTS },
      startSeed: 1,
      recordedAtMs: 1,
    },
    start: {
      vehicle: { xM: 0, yM: 0 } as InputReplay["start"]["vehicle"],
      env: {} as InputReplay["start"]["env"],
      realroad: { bins: [] } as unknown as InputReplay["start"]["realroad"],
    },
    ticksRle: [[120, 255, 0, 0, 0, 2]],
    tickCount: 120,
    keyframes: frames(),
    lapTimeS,
    distanceM: 44,
    checksum: "abcd1234",
    parity: { xM: 40, yM: 8, headingRad: 0.4, speedMs: 18, lapTimeS, distanceM: 44 },
  };
}

describe("time trial ghost", () => {
  it("interpolates pose keyframes and computes live delta", () => {
    const pose = sampleGhostPose(frames(), 0.5);
    expect(pose?.xM).toBeCloseTo(10, 6);
    expect(pose?.speedMs).toBeCloseTo(21, 6);
    const delta = liveGhostDeltaS(0.7, 10, frames());
    expect(delta).toBeCloseTo(0.2, 6);
    expect(formatGhostDeltaS(delta)).toBe("+0.200 s");
    expect(formatGhostDeltaS(-0.125)).toBe("−0.125 s");
  });

  it("keeps only a faster personal-best ghost per track and car", () => {
    const book = new GhostBook(createMemoryStore());
    expect(book.saveIfBest("clayridge", "F01", 92.5, fakeReplay(92.5))).toBe(true);
    expect(book.saveIfBest("clayridge", "F01", 93.1, fakeReplay(93.1))).toBe(false);
    expect(book.saveIfBest("clayridge", "F01", 91.8, fakeReplay(91.8))).toBe(true);
    expect(book.get("clayridge", "F01")?.lapTimeS).toBeCloseTo(91.8, 6);
    expect(book.get("clayridge", "H01")).toBeNull();
  });
});
