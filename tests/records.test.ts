import { describe, expect, it } from "vitest";
import { poseAtStation, createPrototypeCircuit } from "../src/track/circuit";
import { createRaceState, updateRace } from "../src/race/session";
import { createMemoryStore } from "../src/race/storage";
import {
  RecordBook,
  RECORDS_STORAGE_KEY,
  formatDeltaS,
} from "../src/race/records";
import { loadTrack } from "../src/track/catalog";
import { preloadExpansionTrack } from "../src/track/expansion02";

function circuitLapSectors() {
  const track = createPrototypeCircuit();
  let race = createRaceState();
  const stations = [
    10,
    track.lengthM / 3 - 3,
    track.lengthM / 3 + 3,
    (2 * track.lengthM) / 3 - 3,
    (2 * track.lengthM) / 3 + 3,
    track.lengthM - 3,
    3,
  ];
  let prev = poseAtStation(track, stations[0]).position;
  for (let i = 1; i < stations.length; i += 1) {
    const curr = poseAtStation(track, stations[i]).position;
    race = updateRace(race, track, prev, curr, 0.25);
    prev = curr;
  }
  return race;
}

describe("time trial records and local leaderboard", () => {
  it("records sector splits on a valid prototype circuit lap", () => {
    const race = circuitLapSectors();
    expect(race.finishedLaps).toBe(1);
    expect(race.lastSectorTimesS[0]).toBeGreaterThan(0);
    expect(race.lastSectorTimesS[1]).toBeGreaterThan(0);
    expect(race.lastSectorTimesS[2]).toBeGreaterThan(0);
    const sum =
      (race.lastSectorTimesS[0] ?? 0) + (race.lastSectorTimesS[1] ?? 0) + (race.lastSectorTimesS[2] ?? 0);
    expect(sum).toBeCloseTo(race.lastLapTimeS ?? 0, 5);
  });

  it("persists a circuit personal best with sectors and reports a new-best notification", () => {
    const store = createMemoryStore();
    const book = new RecordBook(store);
    const first = book.submitAttempt({
      trackId: "clayridge",
      carId: "F01",
      classId: "formula",
      kind: "circuit",
      timeS: 92.5,
      sectors: { sector1S: 30.1, sector2S: 31.2, sector3S: 31.2 },
      valid: true,
      recordedAtMs: 1_000,
    });
    expect(first.accepted).toBe(true);
    expect(first.newPersonalBest).toBe(true);
    expect(first.previousBestS).toBeNull();
    expect(first.deltaToPbS).toBeNull();
    expect(first.notification).toMatch(/PERSONAL BEST/i);
    expect(book.getPersonalBest("clayridge", "F01")?.bestTimeS).toBe(92.5);
    expect(book.getPersonalBest("clayridge", "F01")?.sectors?.sector2S).toBe(31.2);
    expect(book.getClassPersonalBest("clayridge", "formula")?.bestTimeS).toBe(92.5);

    const faster = book.submitAttempt({
      trackId: "clayridge",
      carId: "F01",
      classId: "formula",
      kind: "circuit",
      timeS: 91.8,
      sectors: { sector1S: 29.9, sector2S: 31.0, sector3S: 30.9 },
      valid: true,
      recordedAtMs: 2_000,
    });
    expect(faster.newPersonalBest).toBe(true);
    expect(faster.deltaToPbS).toBeCloseTo(-0.7, 5);
    expect(faster.notification).toMatch(/NEW PERSONAL BEST/i);
    expect(formatDeltaS(faster.deltaToPbS)).toContain("0.700");

    const slower = book.submitAttempt({
      trackId: "clayridge",
      carId: "F01",
      classId: "formula",
      kind: "circuit",
      timeS: 93.1,
      valid: true,
      recordedAtMs: 3_000,
    });
    expect(slower.newPersonalBest).toBe(false);
    expect(slower.deltaToPbS).toBeCloseTo(1.3, 5);
    expect(book.getPersonalBest("clayridge", "F01")?.bestTimeS).toBe(91.8);
    expect(book.getLeaderboard("clayridge", { carId: "F01" }).map((row) => row.timeS)).toEqual([91.8, 92.5, 93.1]);
  });

  it("persists a rally stage personal best independently of circuit records", async () => {
    await preloadExpansionTrack("r002-monte-carlo-ss02");
    const track = loadTrack("r002-monte-carlo-ss02");
    expect(track.closed).toBe(false);
    let race = createRaceState();
    for (const gate of track.checkpoints.slice(1)) {
      const before = poseAtStation(track, gate.s - 5).position;
      const after = poseAtStation(track, gate.s).position;
      race = updateRace(race, track, before, after, 10);
    }
    expect(race.bestLapTimeS).toBe(30);
    expect(race.lastSectorTimesS.every((value) => value !== null)).toBe(true);

    const store = createMemoryStore();
    const book = new RecordBook(store);
    const result = book.submitAttempt({
      trackId: track.id,
      carId: "R01",
      classId: "rally1",
      kind: "rally",
      timeS: race.bestLapTimeS ?? 0,
      sectors: {
        sector1S: race.lastSectorTimesS[0],
        sector2S: race.lastSectorTimesS[1],
        sector3S: race.lastSectorTimesS[2],
      },
      valid: true,
      recordedAtMs: 4_000,
    });
    expect(result.accepted).toBe(true);
    expect(book.getPersonalBest(track.id, "R01")?.kind).toBe("rally");
    expect(book.getPersonalBest("clayridge", "R01")).toBeNull();
  }, 15_000);

  it("rejects invalid attempts and keeps leaderboards capped and ordered", () => {
    const book = new RecordBook(createMemoryStore());
    expect(
      book.submitAttempt({
        trackId: "spa",
        carId: "H01",
        classId: "hypercar",
        kind: "circuit",
        timeS: 80,
        valid: false,
        recordedAtMs: 1,
      }).accepted,
    ).toBe(false);
    expect(
      book.submitAttempt({
        trackId: "spa",
        carId: "H01",
        classId: "hypercar",
        kind: "circuit",
        timeS: Number.NaN,
        valid: true,
        recordedAtMs: 2,
      }).accepted,
    ).toBe(false);

    for (let i = 0; i < 12; i += 1) {
      book.submitAttempt({
        trackId: "spa",
        carId: "H01",
        classId: "hypercar",
        kind: "circuit",
        timeS: 100 + i,
        valid: true,
        recordedAtMs: 10 + i,
      });
    }
    const board = book.getLeaderboard("spa", { carId: "H01" });
    expect(board).toHaveLength(10);
    expect(board[0].timeS).toBe(100);
    expect(board[9].timeS).toBe(109);
    expect(board[0].rank).toBe(1);
  });

  it("round-trips through the storage adapter and resets cleanly", () => {
    const store = createMemoryStore();
    const book = new RecordBook(store);
    book.submitAttempt({
      trackId: "fuji",
      carId: "E03",
      classId: "lmgt3",
      kind: "circuit",
      timeS: 110.25,
      valid: true,
      recordedAtMs: 50,
    });
    const raw = store.getItem(RECORDS_STORAGE_KEY);
    expect(raw).toBeTruthy();

    const restored = RecordBook.fromStore(createMemoryStore({ [RECORDS_STORAGE_KEY]: raw ?? "" }));
    expect(restored.getPersonalBest("fuji", "E03")?.bestTimeS).toBe(110.25);

    restored.resetTrack("fuji");
    expect(restored.getPersonalBest("fuji", "E03")).toBeNull();

    restored.submitAttempt({
      trackId: "fuji",
      carId: "E03",
      classId: "lmgt3",
      kind: "circuit",
      timeS: 111,
      valid: true,
      recordedAtMs: 60,
    });
    restored.resetAll();
    expect(restored.getPersonalBest("fuji", "E03")).toBeNull();
    expect(restored.getLeaderboard("fuji")).toEqual([]);

    const corrupt = RecordBook.fromStore(createMemoryStore({ [RECORDS_STORAGE_KEY]: "{not-json" }));
    expect(corrupt.getPersonalBest("fuji", "E03")).toBeNull();
  });
});
