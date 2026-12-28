import { describe, expect, it } from "vitest";
import {
  createMemoryFavoritesStore,
  loadGarageFavorites,
  toggleFavoriteId,
} from "../../src/ui/garageFavorites";
import {
  loadGarageRecent,
  recordRecentId,
} from "../../src/ui/garageRecent";
import {
  DEFAULT_CAR_FILTER,
  DEFAULT_TRACK_FILTER,
  filterCars,
  filterTracks,
  listGarageCars,
  listGarageTracks,
} from "../../src/ui/garageCatalog";

describe("garage favorites persistence", () => {
  it("falls back to empty favorites when storage is missing or corrupt", () => {
    expect(loadGarageFavorites(null)).toEqual({ tracks: [], cars: [] });
    const store = createMemoryFavoritesStore({ "diao.garage.favorites.v1": "{not-json" });
    expect(loadGarageFavorites(store)).toEqual({ tracks: [], cars: [] });
  });

  it("toggles favorite cars and tracks in storage", () => {
    const store = createMemoryFavoritesStore();
    toggleFavoriteId(store, "cars", "F01");
    toggleFavoriteId(store, "tracks", "spa");
    expect(loadGarageFavorites(store)).toEqual({ tracks: ["spa"], cars: ["F01"] });
  });
});

describe("garage recent picks persistence", () => {
  it("falls back to empty recent picks when storage is missing or corrupt", () => {
    expect(loadGarageRecent(null)).toEqual({ tracks: [], cars: [] });
    const store = createMemoryFavoritesStore({ "diao.garage.recent.v1": "[]" });
    expect(loadGarageRecent(store)).toEqual({ tracks: [], cars: [] });
  });

  it("records unique recent cars and tracks, newest first, and caps the list", () => {
    const store = createMemoryFavoritesStore();
    recordRecentId(store, "cars", "F01");
    recordRecentId(store, "cars", "F02");
    recordRecentId(store, "cars", "F01");
    recordRecentId(store, "tracks", "spa");
    recordRecentId(store, "tracks", "fuji");
    expect(loadGarageRecent(store)).toEqual({ tracks: ["fuji", "spa"], cars: ["F01", "F02"] });

    for (let i = 0; i < 20; i += 1) recordRecentId(store, "cars", `car-${i}`, 8);
    expect(loadGarageRecent(store).cars).toHaveLength(8);
    expect(loadGarageRecent(store).cars[0]).toBe("car-19");
  });

  it("filters catalog cards to recent picks in recency order", () => {
    const cars = listGarageCars();
    const tracks = listGarageTracks();
    const recentCars = [cars[4].id, cars[1].id];
    const recentTracks = [tracks[7].id, tracks[2].id];
    const filteredCars = filterCars(cars, { ...DEFAULT_CAR_FILTER, recentOnly: true }, new Set(), recentCars);
    const filteredTracks = filterTracks(
      tracks,
      { ...DEFAULT_TRACK_FILTER, recentOnly: true },
      new Set(),
      recentTracks,
    );
    expect(filteredCars.map((car) => car.id)).toEqual(recentCars);
    expect(filteredTracks.map((track) => track.id)).toEqual(recentTracks);
  });
});
