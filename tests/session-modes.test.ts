import { describe, expect, it } from "vitest";
import { createSessionControl, stepSessionControl } from "../src/race/sessionControl";
import { createTrackLimitsState, stepTrackLimits } from "../src/race/trackLimits";
import { createRaceState } from "../src/race/session";

describe("time trial session rules", () => {
  it("starts a time trial immediately without start lights", () => {
    const session = createSessionControl({ mode: "time_trial", startType: "standing", raceLaps: 3 });
    expect(session.phase).toBe("racing");
    expect(session.holdCars).toBe(false);
    expect(session.lightsLit).toBe(0);
  });

  it("does not auto-finish a circuit time trial from lap count or a short timer", () => {
    let session = createSessionControl({ mode: "time_trial", startType: "standing", raceLaps: 1, qualifyingTimeS: 1 });
    session = stepSessionControl(session, 5, 4);
    expect(session.phase).toBe("racing");
  });

  it("invalidates a time-trial lap after a sustained off-track excursion", () => {
    let limits = createTrackLimitsState();
    let race = createRaceState();
    for (let i = 0; i < 40; i += 1) {
      const step = stepTrackLimits(limits, "grass", 1 / 120, "time_trial");
      limits = step.state;
      if (step.invalidateLap) race = { ...race, lapValid: false };
    }
    expect(race.lapValid).toBe(false);
  });
});
