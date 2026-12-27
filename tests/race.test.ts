import { describe, expect, it } from "vitest";
import { poseAtStation, createPrototypeCircuit } from "../src/track/circuit";
import { createRaceState, formatLapTime, updateRace } from "../src/race/session";

function driveThrough(stations: number[]) {
  const track = createPrototypeCircuit();
  let race = createRaceState();
  let prev = poseAtStation(track, stations[0]).position;
  for (let i = 1; i < stations.length; i += 1) {
    const curr = poseAtStation(track, stations[i]).position;
    race = updateRace(race, track, prev, curr, 0.25);
    prev = curr;
  }
  return race;
}

describe("lap and checkpoint progression", () => {
  const track = createPrototypeCircuit();

  it("formats lap times", () => {
    expect(formatLapTime(null)).toBe("--:--.---");
    expect(formatLapTime(65.432)).toBe("1:05.432");
  });

  it("requires sector checkpoints before a lap counts", () => {
    const skipped = driveThrough([
      track.lengthM - 4,
      3,
      track.lengthM / 3 + 4,
    ]);
    expect(skipped.finishedLaps).toBe(0);

    const valid = driveThrough([
      10,
      track.lengthM / 3 - 3,
      track.lengthM / 3 + 3,
      (2 * track.lengthM) / 3 - 3,
      (2 * track.lengthM) / 3 + 3,
      track.lengthM - 3,
      3,
    ]);
    expect(valid.finishedLaps).toBe(1);
    expect(valid.lap).toBe(2);
    expect(valid.bestLapTimeS).toBeGreaterThan(1);
    expect(valid.lastLapTimeS).toBe(valid.bestLapTimeS);
  });

  it("resets to a fresh race state", () => {
    const race = createRaceState();
    expect(race.lap).toBe(1);
    expect(race.nextCheckpoint).toBe(1);
    expect(race.bestLapTimeS).toBeNull();
  });
});
