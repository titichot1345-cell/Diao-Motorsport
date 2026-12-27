import { describe, expect, it } from "vitest";
import { evaluatePlayerFlag } from "../src/race/flags";
import { createPenalty, totalTimePenaltyS, unservedDriveThrough } from "../src/race/penalties";
import { createSessionControl, stepSessionControl } from "../src/race/sessionControl";
import { createTrackLimitsState, stepTrackLimits } from "../src/race/trackLimits";
import { createRaceState } from "../src/race/session";

describe("session rules, flags, and penalties", () => {
  it("invalidates a practice lap after a sustained off-track excursion", () => {
    let limits = createTrackLimitsState();
    let race = createRaceState();
    for (let i = 0; i < 40; i += 1) {
      const step = stepTrackLimits(limits, "grass", 1 / 120, "practice");
      limits = step.state;
      if (step.invalidateLap) race = { ...race, lapValid: false };
    }
    expect(race.lapValid).toBe(false);
    expect(limits.warnings).toBeGreaterThan(0);
  });

  it("issues estimated race penalties after repeated track-limit strikes", () => {
    let limits = createTrackLimitsState();
    const issued: string[] = [];
    for (let strike = 0; strike < 4; strike += 1) {
      for (let i = 0; i < 30; i += 1) limits = stepTrackLimits(limits, "grass", 1 / 120, "race").state;
      const exit = stepTrackLimits(limits, "asphalt", 1 / 120, "race");
      limits = exit.state;
      if (exit.issued !== "none") issued.push(exit.issued);
    }
    expect(issued).toContain("warning");
    expect(issued).toContain("time_s");
    expect(issued).toContain("drive_through");
    const penalties = [
      createPenalty("time_s", "track_limits", 1),
      createPenalty("drive_through", "pit_speeding", 2),
    ];
    expect(totalTimePenaltyS(penalties)).toBe(5);
    expect(unservedDriveThrough(penalties)).toBe(true);
  });

  it("shows blue, yellow, white, and checkered flags from estimated gaps", () => {
    const player = {
      id: "player",
      classRank: 3,
      sM: 100,
      speedMS: 30,
      finished: false,
      lap: 2,
    };
    expect(
      evaluatePlayerFlag({
        player,
        others: [{ id: "ai", classRank: 5, sM: 80, speedMS: 42, finished: false, lap: 2 }],
        trackLengthM: 1200,
        sessionFinished: false,
        raceLaps: 3,
        sessionMode: "race",
      }),
    ).toBe("blue");
    expect(
      evaluatePlayerFlag({
        player: { ...player, lap: 2 },
        others: [{ id: "ai", classRank: 3, sM: 140, speedMS: 3, finished: false, lap: 2 }],
        trackLengthM: 1200,
        sessionFinished: false,
        raceLaps: 3,
        sessionMode: "race",
      }),
    ).toBe("yellow");
    expect(
      evaluatePlayerFlag({
        player: { ...player, lap: 3 },
        others: [],
        trackLengthM: 1200,
        sessionFinished: false,
        raceLaps: 3,
        sessionMode: "race",
      }),
    ).toBe("white");
    expect(
      evaluatePlayerFlag({
        player,
        others: [],
        trackLengthM: 1200,
        sessionFinished: true,
        raceLaps: 3,
        sessionMode: "race",
      }),
    ).toBe("checkered");
  });

  it("runs the estimated start-light sequence before releasing the field", () => {
    let session = createSessionControl({ mode: "race", startType: "standing", raceLaps: 3 });
    expect(session.holdCars).toBe(true);
    expect(session.lightsLit).toBeGreaterThan(0);
    for (let i = 0; i < 700; i += 1) session = stepSessionControl(session, 1 / 120, 0);
    expect(session.phase).toBe("racing");
    expect(session.holdCars).toBe(false);
    session = stepSessionControl(session, 1 / 120, 3);
    expect(session.phase).toBe("finished");
  });
});
