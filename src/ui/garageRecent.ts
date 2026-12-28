import {
  browserFavoritesStorage,
  createMemoryFavoritesStore,
  type GarageStorage,
} from "./garageFavorites";

const STORAGE_KEY = "diao.garage.recent.v1";
export const RECENT_PICK_LIMIT = 12;

export interface GarageRecent {
  tracks: string[];
  cars: string[];
}

function emptyRecent(): GarageRecent {
  return { tracks: [], cars: [] };
}

function uniqueIds(ids: unknown, limit = RECENT_PICK_LIMIT): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const next: string[] = [];
  for (const id of ids) {
    if (typeof id !== "string" || id.length === 0 || seen.has(id)) continue;
    seen.add(id);
    next.push(id);
    if (next.length >= limit) break;
  }
  return next;
}

export function loadGarageRecent(storage: GarageStorage | null = browserFavoritesStorage()): GarageRecent {
  if (!storage) return emptyRecent();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyRecent();
    const parsed = JSON.parse(raw) as Partial<GarageRecent>;
    return { tracks: uniqueIds(parsed.tracks), cars: uniqueIds(parsed.cars) };
  } catch {
    return emptyRecent();
  }
}

export function saveGarageRecent(
  recent: GarageRecent,
  storage: GarageStorage | null = browserFavoritesStorage(),
): void {
  if (!storage) return;
  storage.setItem(STORAGE_KEY, JSON.stringify({ tracks: uniqueIds(recent.tracks), cars: uniqueIds(recent.cars) }));
}

export function recordRecentId(
  storage: GarageStorage | null,
  kind: keyof GarageRecent,
  id: string,
  limit = RECENT_PICK_LIMIT,
): GarageRecent {
  const current = loadGarageRecent(storage);
  current[kind] = uniqueIds([id, ...current[kind]], limit);
  saveGarageRecent(current, storage);
  return current;
}

export { createMemoryFavoritesStore };
