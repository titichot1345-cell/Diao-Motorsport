import { describe, expect, it } from "vitest";
import { createRaceState } from "../../src/race/session";
import {
  formatDeltaS,
  hudProgressModel,
  hudTimingModel,
  resolveHudTrackKind,
} from "../../src/ui/hudReadout";

describe("HUD readout helpers", () => {
  it("labels rally stages separately from circuit laps", () => {
    expect(resolveHudTrackKind("Clayridge Training Circuit")).toBe("circuit");
    expect(resolveHudTrackKind("Rally Sweden SS04 — Back")).toBe("rally");
    const circuit = hudProgressModel({
      trackName: "Clayridge Training Circuit",
      lap: 2,
      lapTarget: 5,
      nextCheckpoint: 1,
      finishedLaps: 1,
    });
    expect(circuit.modeLabel).toBe("Lap");
    expect(circuit.progressLabel).toBe("2 / 5");
    const rally = hudProgressModel({
      trackName: "Rally Sweden SS04 — Back",
      lap: 1,
      lapTarget: 1,
      nextCheckpoint: 2,
      finishedLaps: 0,
    });
    expect(rally.modeLabel).toBe("Stage");
    expect(rally.progressLabel).toMatch(/CP 2\/3|Sector 2/);
    expect(rally.splitLabel).toMatch(/Split/);
  });

  it("formats live delta against best lap and last-lap split", () => {
    expect(formatDeltaS(null)).toBe("--.---");
    expect(formatDeltaS(0.123)).toBe("+0.123");
    expect(formatDeltaS(-0.045)).toBe("-0.045");
    const race = createRaceState();
    race.currentLapTimeS = 12.5;
    race.bestLapTimeS = 12.2;
    race.lastLapTimeS = 12.8;
    const timing = hudTimingModel(race);
    expect(timing.deltaS).toBeCloseTo(0.3, 5);
    expect(timing.deltaLabel).toBe("+0.300");
    expect(timing.deltaTone).toBe("slow");
    race.currentLapTimeS = 12.0;
    expect(hudTimingModel(race).deltaTone).toBe("fast");
  });
});
