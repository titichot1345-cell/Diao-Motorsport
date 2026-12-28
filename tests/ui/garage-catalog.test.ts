import { describe, expect, it } from "vitest";
import { TRACK_IDS } from "../../src/track/catalog";
import { GLB_CAR_COUNT } from "../../src/data/cars/catalog";
import {
  CAR_CATEGORY_FILTERS,
  DEFAULT_CAR_FILTER,
  DEFAULT_TRACK_FILTER,
  TRACK_KIND_FILTERS,
  filterCars,
  filterTracks,
  listGarageCars,
  listGarageTracks,
  trackFilterOptions,
} from "../../src/ui/garageCatalog";
import {
  createMemoryFavoritesStore,
  loadGarageFavorites,
  toggleFavoriteId,
} from "../../src/ui/garageFavorites";

describe("garage track catalog filters", () => {
  const tracks = listGarageTracks();

  it("lists all 179 catalog tracks with scannable metadata", () => {
    expect(TRACK_IDS).toHaveLength(179);
    expect(tracks).toHaveLength(179);
    expect(new Set(tracks.map((track) => track.id)).size).toBe(179);
    for (const track of tracks) {
      expect(track.name.length).toBeGreaterThan(0);
      expect(track.country.length).toBeGreaterThan(0);
      expect(track.lengthM).toBeGreaterThan(0);
      expect(["circuit", "rally"]).toContain(track.kind);
      expect(track.surface.length).toBeGreaterThan(0);
      expect(track.series.length).toBeGreaterThan(0);
      expect(track.attribution.length).toBeGreaterThan(0);
      expect(track.accuracyNote.length).toBeGreaterThan(0);
    }
    expect(tracks.filter((track) => track.kind === "circuit").length).toBeGreaterThan(50);
    expect(tracks.filter((track) => track.kind === "rally").length).toBeGreaterThan(50);
  });

  it("filters Circuit vs Rally Special Stage and keeps selected metadata", () => {
    const circuits = filterTracks(tracks, { ...DEFAULT_TRACK_FILTER, kind: "circuit" });
    const rally = filterTracks(tracks, { ...DEFAULT_TRACK_FILTER, kind: "rally" });
    expect(circuits.every((track) => track.kind === "circuit")).toBe(true);
    expect(rally.every((track) => track.kind === "rally")).toBe(true);
    expect(circuits.length + rally.length).toBe(179);
    expect(TRACK_KIND_FILTERS.map((item) => item.id)).toEqual(["all", "circuit", "rally"]);
    const sample = rally[0];
    expect(sample.layoutLabel).toMatch(/Rally|Special Stage|point-to-point/i);
  });

  it("searches by name, country, series, and stage code without scanning geometry", () => {
    const spa = filterTracks(tracks, { ...DEFAULT_TRACK_FILTER, query: "spa" });
    expect(spa.some((track) => /spa/i.test(track.name))).toBe(true);
    const thailand = filterTracks(tracks, { ...DEFAULT_TRACK_FILTER, query: "thailand" });
    expect(thailand.some((track) => track.country === "Thailand")).toBe(true);
    const sweden = filterTracks(tracks, { ...DEFAULT_TRACK_FILTER, query: "sweden ss" });
    expect(sweden.length).toBeGreaterThan(0);
    expect(sweden.every((track) => track.kind === "rally")).toBe(true);
    const started = performance.now();
    for (let i = 0; i < 40; i += 1) {
      filterTracks(tracks, { ...DEFAULT_TRACK_FILTER, query: "rally", kind: "rally", surface: "gravel" });
    }
    expect(performance.now() - started).toBeLessThan(80);
  });

  it("filters by series, surface, country, and favorites", () => {
    const formula = filterTracks(tracks, { ...DEFAULT_TRACK_FILTER, series: "formula" });
    expect(formula.length).toBeGreaterThan(20);
    expect(formula.every((track) => track.series === "formula")).toBe(true);

    const gravel = filterTracks(tracks, { ...DEFAULT_TRACK_FILTER, surface: "gravel" });
    expect(gravel.length).toBeGreaterThan(10);
    expect(gravel.every((track) => track.surface === "gravel")).toBe(true);

    const japan = filterTracks(tracks, { ...DEFAULT_TRACK_FILTER, country: "Japan" });
    expect(japan.length).toBeGreaterThan(1);
    expect(japan.every((track) => track.country === "Japan")).toBe(true);

    const favoriteIds = new Set([tracks[0].id, tracks[10].id]);
    const favorites = filterTracks(tracks, { ...DEFAULT_TRACK_FILTER, favoritesOnly: true }, favoriteIds);
    expect(favorites.map((track) => track.id).sort()).toEqual([...favoriteIds].sort());
  });

  it("sorts by name, length, country, and favorites quick-pick", () => {
    const byName = filterTracks(tracks, { ...DEFAULT_TRACK_FILTER, sort: "name" });
    const names = byName.map((track) => track.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));

    const byLength = filterTracks(tracks, { ...DEFAULT_TRACK_FILTER, sort: "length" });
    for (let i = 1; i < byLength.length; i += 1) {
      expect(byLength[i].lengthM).toBeGreaterThanOrEqual(byLength[i - 1].lengthM);
    }

    const favoriteIds = new Set([byName[5].id, byName[20].id]);
    const quick = filterTracks(tracks, { ...DEFAULT_TRACK_FILTER, sort: "favorites" }, favoriteIds);
    expect(favoriteIds.has(quick[0].id)).toBe(true);
    expect(favoriteIds.has(quick[1].id)).toBe(true);
  });

  it("exposes country, series, and surface options from the catalog", () => {
    const options = trackFilterOptions(tracks);
    expect(options.countries).toContain("Thailand");
    expect(options.countries).toContain("Japan");
    expect(options.series.map((item) => item.id)).toEqual(expect.arrayContaining(["formula", "wec", "rally"]));
    expect(options.surfaces).toEqual(expect.arrayContaining(["asphalt", "gravel"]));
  });
});

describe("garage car catalog filters", () => {
  const cars = listGarageCars();

  it("lists all 77 GLB cars with class and key specs", () => {
    expect(GLB_CAR_COUNT).toBe(77);
    expect(cars).toHaveLength(77);
    for (const car of cars) {
      expect(car.displayName.length).toBeGreaterThan(0);
      expect(car.massKg).toBeGreaterThan(0);
      expect(car.powerKw).toBeGreaterThan(0);
      expect(["formula", "wec", "supergt", "rally", "stock"]).toContain(car.category);
    }
    expect(CAR_CATEGORY_FILTERS.map((item) => item.id)).toEqual([
      "all",
      "formula",
      "wec",
      "supergt",
      "rally",
      "stock",
    ]);
  });

  it("filters by category and subclass, and searches by name", () => {
    const formula = filterCars(cars, { ...DEFAULT_CAR_FILTER, category: "formula" });
    expect(formula).toHaveLength(11);
    const wec = filterCars(cars, { ...DEFAULT_CAR_FILTER, category: "wec" });
    expect(wec.every((car) => car.category === "wec")).toBe(true);
    expect(wec.length).toBe(8 + 1 + 9);
    const rally2 = filterCars(cars, { ...DEFAULT_CAR_FILTER, category: "rally", uiClass: "rally2" });
    expect(rally2).toHaveLength(7);
    const query = filterCars(cars, { ...DEFAULT_CAR_FILTER, query: formula[0].displayName.slice(0, 4) });
    expect(query.some((car) => car.id === formula[0].id)).toBe(true);
  });

  it("sorts cars with favorites first when requested", () => {
    const favoriteIds = new Set([cars[3].id, cars[8].id]);
    const sorted = filterCars(cars, { ...DEFAULT_CAR_FILTER, sort: "favorites" }, favoriteIds);
    expect(favoriteIds.has(sorted[0].id)).toBe(true);
    expect(favoriteIds.has(sorted[1].id)).toBe(true);
  });
});

describe("garage favorites state", () => {
  it("toggles ids and persists them in a storage adapter", () => {
    const store = createMemoryFavoritesStore();
    expect(loadGarageFavorites(store)).toEqual({ tracks: [], cars: [] });
    toggleFavoriteId(store, "tracks", "spa");
    toggleFavoriteId(store, "cars", "F01");
    expect(loadGarageFavorites(store)).toEqual({ tracks: ["spa"], cars: ["F01"] });
    toggleFavoriteId(store, "tracks", "spa");
    expect(loadGarageFavorites(store).tracks).toEqual([]);
  });
});
