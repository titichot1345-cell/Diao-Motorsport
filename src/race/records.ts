/**
 * Local Time Trial personal bests and leaderboards.
 * Times are seconds. Persistence uses the storage adapter.
 */

import { formatLapTime } from "./session";
import { readJson, writeJson, type KeyValueStore } from "./storage";

export const RECORDS_STORAGE_KEY = "diao.records.v1";
export const LEADERBOARD_LIMIT = 10;

export type RecordKind = "circuit" | "rally";

export interface SectorSplits {
  sector1S: number | null;
  sector2S: number | null;
  sector3S: number | null;
}

export interface TimeTrialAttempt {
  trackId: string;
  carId: string;
  classId: string;
  kind: RecordKind;
  timeS: number;
  sectors?: SectorSplits | null;
  valid: boolean;
  recordedAtMs: number;
  driverName?: string;
}

export interface PersonalBest {
  trackId: string;
  carId: string;
  classId: string;
  kind: RecordKind;
  bestTimeS: number;
  sectors: SectorSplits | null;
  recordedAtMs: number;
}

export interface LeaderboardEntry {
  rank: number;
  driverName: string;
  carId: string;
  classId: string;
  timeS: number;
  sectors: SectorSplits | null;
  recordedAtMs: number;
  isPlayer: boolean;
}

export interface RecordSubmitResult {
  accepted: boolean;
  newPersonalBest: boolean;
  previousBestS: number | null;
  deltaToPbS: number | null;
  personalBest: PersonalBest | null;
  leaderboard: LeaderboardEntry[];
  notification: string | null;
}

interface StoredBoardRow {
  driverName: string;
  carId: string;
  classId: string;
  timeS: number;
  sectors: SectorSplits | null;
  recordedAtMs: number;
  isPlayer: boolean;
}

interface RecordsPayload {
  version: 1;
  cars: Record<string, Record<string, PersonalBest>>;
  classes: Record<string, Record<string, PersonalBest>>;
  boards: Record<string, StoredBoardRow[]>;
}

function emptyPayload(): RecordsPayload {
  return { version: 1, cars: {}, classes: {}, boards: {} };
}

function isFiniteTime(timeS: number): boolean {
  return Number.isFinite(timeS) && timeS > 0;
}

function cloneSectors(sectors: SectorSplits | null | undefined): SectorSplits | null {
  if (!sectors) return null;
  return {
    sector1S: sectors.sector1S,
    sector2S: sectors.sector2S,
    sector3S: sectors.sector3S,
  };
}

function parsePayload(raw: unknown): RecordsPayload {
  if (!raw || typeof raw !== "object") return emptyPayload();
  const value = raw as Partial<RecordsPayload>;
  if (value.version !== 1 || !value.cars || !value.classes || !value.boards) return emptyPayload();
  return {
    version: 1,
    cars: value.cars,
    classes: value.classes,
    boards: value.boards,
  };
}

export function formatDeltaS(deltaS: number | null): string {
  if (deltaS === null || !Number.isFinite(deltaS)) return "—";
  const sign = deltaS > 0 ? "+" : deltaS < 0 ? "−" : "±";
  return `${sign}${Math.abs(deltaS).toFixed(3)} s`;
}

export function liveDeltaS(currentTimeS: number, personalBestS: number | null): number | null {
  if (personalBestS === null || !Number.isFinite(currentTimeS) || !Number.isFinite(personalBestS)) return null;
  return currentTimeS - personalBestS;
}

export class RecordBook {
  private payload: RecordsPayload;

  constructor(private readonly store: KeyValueStore) {
    this.payload = parsePayload(readJson(store, RECORDS_STORAGE_KEY));
  }

  static fromStore(store: KeyValueStore): RecordBook {
    return new RecordBook(store);
  }

  getPersonalBest(trackId: string, carId: string): PersonalBest | null {
    return this.payload.cars[trackId]?.[carId] ?? null;
  }

  getClassPersonalBest(trackId: string, classId: string): PersonalBest | null {
    return this.payload.classes[trackId]?.[classId] ?? null;
  }

  getLeaderboard(trackId: string, filter: { carId?: string; classId?: string } = {}): LeaderboardEntry[] {
    const rows = (this.payload.boards[trackId] ?? [])
      .filter((row) => (filter.carId ? row.carId === filter.carId : true))
      .filter((row) => (filter.classId ? row.classId === filter.classId : true))
      .slice()
      .sort((a, b) => a.timeS - b.timeS || a.recordedAtMs - b.recordedAtMs)
      .slice(0, LEADERBOARD_LIMIT);
    return rows.map((row, index) => ({ ...row, rank: index + 1 }));
  }

  submitAttempt(attempt: TimeTrialAttempt): RecordSubmitResult {
    if (!attempt.valid || !isFiniteTime(attempt.timeS)) {
      return {
        accepted: false,
        newPersonalBest: false,
        previousBestS: this.getPersonalBest(attempt.trackId, attempt.carId)?.bestTimeS ?? null,
        deltaToPbS: null,
        personalBest: this.getPersonalBest(attempt.trackId, attempt.carId),
        leaderboard: this.getLeaderboard(attempt.trackId, { carId: attempt.carId }),
        notification: null,
      };
    }

    const previous = this.getPersonalBest(attempt.trackId, attempt.carId);
    const previousBestS = previous?.bestTimeS ?? null;
    const deltaToPbS = previousBestS === null ? null : attempt.timeS - previousBestS;
    const newPersonalBest = previousBestS === null || attempt.timeS < previousBestS;
    const sectors = cloneSectors(attempt.sectors);

    if (newPersonalBest) {
      const best: PersonalBest = {
        trackId: attempt.trackId,
        carId: attempt.carId,
        classId: attempt.classId,
        kind: attempt.kind,
        bestTimeS: attempt.timeS,
        sectors,
        recordedAtMs: attempt.recordedAtMs,
      };
      this.payload.cars[attempt.trackId] = { ...(this.payload.cars[attempt.trackId] ?? {}), [attempt.carId]: best };
      const classBest = this.getClassPersonalBest(attempt.trackId, attempt.classId);
      if (!classBest || attempt.timeS < classBest.bestTimeS) {
        this.payload.classes[attempt.trackId] = {
          ...(this.payload.classes[attempt.trackId] ?? {}),
          [attempt.classId]: best,
        };
      }
    }

    const board = [...(this.payload.boards[attempt.trackId] ?? [])];
    board.push({
      driverName: attempt.driverName ?? "Player",
      carId: attempt.carId,
      classId: attempt.classId,
      timeS: attempt.timeS,
      sectors,
      recordedAtMs: attempt.recordedAtMs,
      isPlayer: true,
    });
    const keptForCar = board
      .filter((row) => row.carId === attempt.carId)
      .sort((a, b) => a.timeS - b.timeS || a.recordedAtMs - b.recordedAtMs)
      .slice(0, LEADERBOARD_LIMIT);
    const others = board.filter((row) => row.carId !== attempt.carId);
    this.payload.boards[attempt.trackId] = [...others, ...keptForCar];
    this.persist();

    const personalBest = this.getPersonalBest(attempt.trackId, attempt.carId);
    let notification: string;
    if (previousBestS === null) {
      notification = `PERSONAL BEST SET ${formatLapTime(attempt.timeS)}`;
    } else if (newPersonalBest) {
      notification = `NEW PERSONAL BEST ${formatLapTime(attempt.timeS)} (${formatDeltaS(deltaToPbS)})`;
    } else {
      notification = `Δ PB ${formatDeltaS(deltaToPbS)}`;
    }

    return {
      accepted: true,
      newPersonalBest,
      previousBestS,
      deltaToPbS,
      personalBest,
      leaderboard: this.getLeaderboard(attempt.trackId, { carId: attempt.carId }),
      notification,
    };
  }

  resetTrack(trackId: string): void {
    delete this.payload.cars[trackId];
    delete this.payload.classes[trackId];
    delete this.payload.boards[trackId];
    this.persist();
  }

  resetAll(): void {
    this.payload = emptyPayload();
    this.store.removeItem(RECORDS_STORAGE_KEY);
  }

  serialize(): string {
    return JSON.stringify(this.payload);
  }

  private persist(): void {
    writeJson(this.store, RECORDS_STORAGE_KEY, this.payload);
  }
}
