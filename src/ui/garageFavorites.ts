const STORAGE_KEY = "diao.garage.favorites.v1";

export interface GarageFavorites {
  tracks: string[];
  cars: string[];
}

export interface FavoritesStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type GarageStorage = FavoritesStorage;

export function createMemoryFavoritesStore(initial?: Record<string, string>): FavoritesStorage {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem(key) {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    setItem(key, value) {
      data.set(key, value);
    },
  };
}

export function browserFavoritesStorage(): FavoritesStorage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

function emptyFavorites(): GarageFavorites {
  return { tracks: [], cars: [] };
}

function uniqueIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const next: string[] = [];
  for (const id of ids) {
    if (typeof id !== "string" || id.length === 0 || seen.has(id)) continue;
    seen.add(id);
    next.push(id);
  }
  return next;
}

export function loadGarageFavorites(storage: FavoritesStorage | null = browserFavoritesStorage()): GarageFavorites {
  if (!storage) return emptyFavorites();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyFavorites();
    const parsed = JSON.parse(raw) as Partial<GarageFavorites>;
    return { tracks: uniqueIds(parsed.tracks), cars: uniqueIds(parsed.cars) };
  } catch {
    return emptyFavorites();
  }
}

export function saveGarageFavorites(
  favorites: GarageFavorites,
  storage: FavoritesStorage | null = browserFavoritesStorage(),
): void {
  if (!storage) return;
  storage.setItem(STORAGE_KEY, JSON.stringify({ tracks: uniqueIds(favorites.tracks), cars: uniqueIds(favorites.cars) }));
}

export function toggleFavoriteId(
  storage: FavoritesStorage | null,
  kind: keyof GarageFavorites,
  id: string,
): GarageFavorites {
  const current = loadGarageFavorites(storage);
  const list = current[kind];
  current[kind] = list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
  saveGarageFavorites(current, storage);
  return current;
}
