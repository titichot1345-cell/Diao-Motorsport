import { describe, expect, it } from "vitest";
import { createMemoryStore } from "../src/race/storage";
import {
  CHAMPIONSHIP_POINTS,
  CHAMPIONSHIP_STORAGE_KEY,
  ChampionshipStore,
  applyRoundResults,
  createChampionship,
  listChampionshipPresets,
  nextRound,
  pointsForPosition,
  presetRoundTrackIds,
} from "../src/race/championship";
import { isTrackId } from "../src/track/catalog";
import { EXPANSION_TRACKS } from "../src/track/expansion02";

describe("championship points, standings, and persistence", () => {
  it("exposes estimated points and four presets whose tracks exist", () => {
    expect(CHAMPIONSHIP_POINTS[0]).toBe(25);
    expect(pointsForPosition(1)).toBe(25);
    expect(pointsForPosition(10)).toBe(1);
    expect(pointsForPosition(11)).toBe(0);
    const presets = listChampionshipPresets();
    expect(presets.map((preset) => preset.id).sort()).toEqual(["custom", "formula", "gt-wec", "rally"]);
    for (const preset of presets) {
      if (preset.id === "custom") continue;
      const ids = presetRoundTrackIds(preset.id);
      expect(ids.length).toBeGreaterThanOrEqual(4);
      for (const id of ids) expect(isTrackId(id)).toBe(true);
    }
    const rallyIds = presetRoundTrackIds("rally");
    for (const id of rallyIds) {
      expect(EXPANSION_TRACKS.find((track) => track.id === id)?.kind).toBe("rally");
    }
  });

  it("starts a GT/WEC championship, scores a round, and advances standings", () => {
    let state = createChampionship({
      preset: "gt-wec",
      carId: "H01",
      classId: "hypercar",
      aiCount: 3,
      aiDifficulty: "medium",
      playerName: "Player",
      aiNames: ["Nira Voss", "Kenji Mora", "Luca Feld"],
      nowMs: 10,
    });
    expect(state.status).toBe("active");
    expect(state.currentRoundIndex).toBe(0);
    expect(state.rounds.length).toBeGreaterThanOrEqual(4);
    expect(state.entrants).toHaveLength(4);
    expect(state.standings[0].points).toBe(0);

    state = applyRoundResults(state, [
      { entrantId: "ai-1", position: 1 },
      { entrantId: "player", position: 2 },
      { entrantId: "ai-2", position: 3 },
      { entrantId: "ai-3", position: 4 },
    ], 20);
    expect(state.rounds[0].status).toBe("complete");
    expect(state.rounds[0].playerPosition).toBe(2);
    expect(state.rounds[0].playerPoints).toBe(18);
    expect(state.standings.find((row) => row.id === "player")?.points).toBe(18);
    expect(state.standings[0].id).toBe("ai-1");
    expect(state.standings[0].wins).toBe(1);
    expect(state.status).toBe("active");

    state = nextRound(state, 30);
    expect(state.currentRoundIndex).toBe(1);
    expect(state.rounds[1].status).toBe("pending");
  });

  it("completes after the last round and rejects custom calendars that are too short", () => {
    expect(() =>
      createChampionship({
        preset: "custom",
        carId: "F01",
        classId: "formula",
        aiCount: 1,
        aiDifficulty: "easy",
        customTrackIds: ["clayridge"],
        nowMs: 1,
      }),
    ).toThrow(/two/i);

    let state = createChampionship({
      preset: "custom",
      carId: "F01",
      classId: "formula",
      aiCount: 1,
      aiDifficulty: "easy",
      customTrackIds: ["clayridge", "spa"],
      nowMs: 1,
    });
    expect(state.rounds.map((round) => round.trackId)).toEqual(["clayridge", "spa"]);
    state = applyRoundResults(state, [
      { entrantId: "player", position: 1 },
      { entrantId: "ai-1", position: 2 },
    ], 2);
    state = nextRound(state, 3);
    state = applyRoundResults(state, [
      { entrantId: "ai-1", position: 1 },
      { entrantId: "player", position: 2 },
    ], 4);
    expect(state.status).toBe("complete");
    expect(state.standings.find((row) => row.id === "player")?.points).toBe(43);
    expect(() => nextRound(state, 5)).toThrow(/complete/i);
  });

  it("saves, resumes, serializes, and resets championship progress", () => {
    const store = createMemoryStore();
    const champStore = new ChampionshipStore(store);
    const started = createChampionship({
      preset: "formula",
      carId: "F02",
      classId: "formula",
      aiCount: 2,
      aiDifficulty: "hard",
      aiNames: ["Amara Quinn", "Pavel Ryn"],
      nowMs: 100,
    });
    champStore.save(started);
    const loaded = champStore.load();
    expect(loaded?.preset).toBe("formula");
    expect(loaded?.carId).toBe("F02");
    expect(loaded?.rounds.length).toBe(started.rounds.length);

    const scored = applyRoundResults(loaded!, [
      { entrantId: "player", position: 1 },
      { entrantId: "ai-1", position: 2 },
      { entrantId: "ai-2", position: 3 },
    ], 110);
    champStore.save(scored);
    const resumed = new ChampionshipStore(createMemoryStore({
      [CHAMPIONSHIP_STORAGE_KEY]: store.getItem(CHAMPIONSHIP_STORAGE_KEY) ?? "",
    })).load();
    expect(resumed?.rounds[0].status).toBe("complete");
    expect(resumed?.standings[0].id).toBe("player");

    champStore.clear();
    expect(champStore.load()).toBeNull();

    const corrupt = new ChampionshipStore(createMemoryStore({ [CHAMPIONSHIP_STORAGE_KEY]: "[]" }));
    expect(corrupt.load()).toBeNull();
  });

  it("marks rally preset rounds as single-stage events", () => {
    const state = createChampionship({
      preset: "rally",
      carId: "R01",
      classId: "rally1",
      aiCount: 2,
      aiDifficulty: "medium",
      nowMs: 1,
    });
    expect(state.rounds.every((round) => round.closed === false && round.laps === 1)).toBe(true);
  });
});
