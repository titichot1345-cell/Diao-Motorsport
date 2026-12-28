/**
 * Local multi-round Championship.
 * Points, calendars, and AI names are estimated original rules.
 */

import { FORMULA_PACK_TRACK_IDS, isTrackId } from "../track/catalog";
import { EXPANSION_TRACKS, getExpansionTrack } from "../track/expansion02";
import { readJson, writeJson, type KeyValueStore } from "./storage";

export const CHAMPIONSHIP_STORAGE_KEY = "diao.championship.v1";
export const CHAMPIONSHIP_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1] as const;

export const CHAMPIONSHIP_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport championship rules",
  note: "Points, calendars, and round counts are estimated and are not FIA tables.",
};

export type ChampionshipPresetId = "gt-wec" | "formula" | "rally" | "custom";
export type ChampionshipStatus = "active" | "complete";

export interface ChampionshipPreset {
  id: ChampionshipPresetId;
  name: string;
}

export interface ChampionshipRoundResult {
  entrantId: string;
  position: number;
  points: number;
}

export interface ChampionshipRound {
  index: number;
  trackId: string;
  laps: number;
  closed: boolean;
  status: "pending" | "complete";
  playerPosition: number | null;
  playerPoints: number | null;
  results: ChampionshipRoundResult[] | null;
}

export interface ChampionshipEntrant {
  id: string;
  name: string;
  isPlayer: boolean;
  carId: string;
  classId: string;
}

export interface ChampionshipStanding {
  id: string;
  name: string;
  isPlayer: boolean;
  points: number;
  wins: number;
  podiums: number;
  position: number;
}

export interface ChampionshipState {
  version: 1;
  id: string;
  name: string;
  preset: ChampionshipPresetId;
  carId: string;
  classId: string;
  aiCount: number;
  aiDifficulty: string;
  status: ChampionshipStatus;
  currentRoundIndex: number;
  rounds: ChampionshipRound[];
  entrants: ChampionshipEntrant[];
  standings: ChampionshipStanding[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CreateChampionshipOptions {
  preset: ChampionshipPresetId;
  carId: string;
  classId: string;
  aiCount: number;
  aiDifficulty: string;
  playerName?: string;
  aiNames?: string[];
  customTrackIds?: string[];
  nowMs?: number;
}

const GT_WEC_TRACK_IDS = [
  "spa",
  "le-mans",
  "fuji",
  "portimao",
  "catalunya",
  "buriram",
  "laguna-seca",
  "x001-imola",
] as const;

const FORMULA_PRESET_IDS = [
  "albert-park",
  "shanghai",
  "suzuka",
  "monaco",
  "silverstone",
  "spa-2026",
  "monza",
  "bahrain",
] as const;

const DEFAULT_AI_NAMES = [
  "Nira Voss",
  "Kenji Mora",
  "Luca Feld",
  "Amara Quinn",
  "Pavel Ryn",
  "Soren Hale",
  "Mina Okada",
  "Theo Brandt",
  "Ilya Chen",
  "Rafi Solen",
  "Helena Park",
  "Omar Veld",
  "June Calder",
  "Viktor Lane",
  "Sable Ortiz",
];

export function pointsForPosition(position: number): number {
  if (!Number.isInteger(position) || position < 1) return 0;
  return CHAMPIONSHIP_POINTS[position - 1] ?? 0;
}

export function listChampionshipPresets(): ChampionshipPreset[] {
  return [
    { id: "gt-wec", name: "GT / WEC" },
    { id: "formula", name: "Formula" },
    { id: "rally", name: "Rally" },
    { id: "custom", name: "Custom" },
  ];
}

function rallyPresetTrackIds(): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const track of EXPANSION_TRACKS) {
    if (track.kind !== "rally") continue;
    const event = track.event ?? track.country;
    if (seen.has(event)) continue;
    seen.add(event);
    ids.push(track.id);
  }
  return ids;
}

export function presetRoundTrackIds(preset: ChampionshipPresetId, customTrackIds: string[] = []): string[] {
  if (preset === "custom") return [...customTrackIds];
  if (preset === "gt-wec") return GT_WEC_TRACK_IDS.filter((id) => isTrackId(id));
  if (preset === "formula") return FORMULA_PRESET_IDS.filter((id) => isTrackId(id) && (FORMULA_PACK_TRACK_IDS as readonly string[]).includes(id));
  return rallyPresetTrackIds();
}

function trackClosed(trackId: string): boolean {
  const expansion = getExpansionTrack(trackId);
  if (expansion) return expansion.closed;
  return true;
}

function buildRounds(trackIds: string[]): ChampionshipRound[] {
  return trackIds.map((trackId, index) => {
    const closed = trackClosed(trackId);
    return {
      index,
      trackId,
      laps: closed ? 3 : 1,
      closed,
      status: "pending",
      playerPosition: null,
      playerPoints: null,
      results: null,
    };
  });
}

function emptyStandings(entrants: ChampionshipEntrant[]): ChampionshipStanding[] {
  return rankStandings(
    entrants.map((entrant) => ({
      id: entrant.id,
      name: entrant.name,
      isPlayer: entrant.isPlayer,
      points: 0,
      wins: 0,
      podiums: 0,
      position: 0,
    })),
  );
}

export function rankStandings(rows: ChampionshipStanding[]): ChampionshipStanding[] {
  const ranked = [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return a.name.localeCompare(b.name);
  });
  return ranked.map((row, index) => ({ ...row, position: index + 1 }));
}

export function createChampionship(options: CreateChampionshipOptions): ChampionshipState {
  const customTrackIds = options.customTrackIds ?? [];
  if (options.preset === "custom" && customTrackIds.length < 2) {
    throw new Error("Custom championship needs at least two rounds");
  }
  const trackIds = presetRoundTrackIds(options.preset, customTrackIds);
  if (trackIds.length < 2) {
    throw new Error("Championship needs at least two rounds");
  }
  for (const id of trackIds) {
    if (!isTrackId(id)) throw new Error(`Unknown championship track: ${id}`);
  }
  const aiCount = Math.max(0, Math.min(15, Math.round(options.aiCount)));
  const names = options.aiNames ?? DEFAULT_AI_NAMES;
  const entrants: ChampionshipEntrant[] = [
    {
      id: "player",
      name: options.playerName ?? "Player",
      isPlayer: true,
      carId: options.carId,
      classId: options.classId,
    },
  ];
  for (let i = 0; i < aiCount; i += 1) {
    entrants.push({
      id: `ai-${i + 1}`,
      name: names[i % names.length] ?? `AI ${i + 1}`,
      isPlayer: false,
      carId: options.carId,
      classId: options.classId,
    });
  }
  const nowMs = options.nowMs ?? Date.now();
  const presetName = listChampionshipPresets().find((preset) => preset.id === options.preset)?.name ?? options.preset;
  return {
    version: 1,
    id: `champ-${nowMs}`,
    name: `${presetName} Championship`,
    preset: options.preset,
    carId: options.carId,
    classId: options.classId,
    aiCount,
    aiDifficulty: options.aiDifficulty,
    status: "active",
    currentRoundIndex: 0,
    rounds: buildRounds(trackIds),
    entrants,
    standings: emptyStandings(entrants),
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

export function applyRoundResults(
  state: ChampionshipState,
  results: Array<{ entrantId: string; position: number }>,
  nowMs: number = Date.now(),
): ChampionshipState {
  if (state.status === "complete") throw new Error("Championship is already complete");
  const round = state.rounds[state.currentRoundIndex];
  if (!round || round.status === "complete") throw new Error("Current championship round is already complete");

  const byId = new Map(results.map((row) => [row.entrantId, row.position]));
  const scored: ChampionshipRoundResult[] = state.entrants.map((entrant) => {
    const position = byId.get(entrant.id) ?? state.entrants.length;
    return { entrantId: entrant.id, position, points: pointsForPosition(position) };
  });
  const player = scored.find((row) => row.entrantId === "player");
  const rounds = state.rounds.map((entry, index) =>
    index === state.currentRoundIndex
      ? {
          ...entry,
          status: "complete" as const,
          playerPosition: player?.position ?? null,
          playerPoints: player?.points ?? 0,
          results: scored,
        }
      : entry,
  );
  const standings = rankStandings(
    state.standings.map((row) => {
      const result = scored.find((entry) => entry.entrantId === row.id);
      const position = result?.position ?? state.entrants.length;
      return {
        ...row,
        points: row.points + (result?.points ?? 0),
        wins: row.wins + (position === 1 ? 1 : 0),
        podiums: row.podiums + (position <= 3 ? 1 : 0),
      };
    }),
  );
  const lastRound = state.currentRoundIndex >= state.rounds.length - 1;
  return {
    ...state,
    rounds,
    standings,
    status: lastRound ? "complete" : "active",
    updatedAtMs: nowMs,
  };
}

export function nextRound(state: ChampionshipState, nowMs: number = Date.now()): ChampionshipState {
  if (state.status === "complete") throw new Error("Championship is complete");
  const round = state.rounds[state.currentRoundIndex];
  if (!round || round.status !== "complete") throw new Error("Finish the current round first");
  if (state.currentRoundIndex >= state.rounds.length - 1) throw new Error("Championship is complete");
  return {
    ...state,
    currentRoundIndex: state.currentRoundIndex + 1,
    updatedAtMs: nowMs,
  };
}

function parseChampionship(raw: unknown): ChampionshipState | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Partial<ChampionshipState>;
  if (value.version !== 1 || !Array.isArray(value.rounds) || !Array.isArray(value.entrants) || !Array.isArray(value.standings)) {
    return null;
  }
  if (typeof value.currentRoundIndex !== "number" || typeof value.carId !== "string") return null;
  return value as ChampionshipState;
}

export class ChampionshipStore {
  constructor(private readonly store: KeyValueStore) {}

  save(state: ChampionshipState): void {
    writeJson(this.store, CHAMPIONSHIP_STORAGE_KEY, state);
  }

  load(): ChampionshipState | null {
    return parseChampionship(readJson(this.store, CHAMPIONSHIP_STORAGE_KEY));
  }

  clear(): void {
    this.store.removeItem(CHAMPIONSHIP_STORAGE_KEY);
  }
}
