import { getGlbCarRecord, listVehiclePresets, type UiClassGroup, type VehicleParams } from "../physics/params";
import type { CarCategory } from "../data/cars/catalog";
import { listTracks, type TrackId, type TrackSummary } from "../track/catalog";
import { getExpansionTrack } from "../track/expansion02";
import { getFormulaPackTrack } from "../track/pack";

export type TrackKindFilter = "all" | "circuit" | "rally";
export type TrackSortId = "name" | "length" | "country" | "favorites";
export type CarSortId = "name" | "class" | "favorites";
export type TrackSeriesId =
  | "all"
  | "original"
  | "formula"
  | "wec"
  | "imsa"
  | "supergt"
  | "gt"
  | "elms"
  | "nascar"
  | "rally";
export type TrackSurfaceId = "all" | "asphalt" | "gravel" | "snow" | "mixed" | "dirt";

export interface GarageTrackCard {
  id: TrackId;
  name: string;
  country: string;
  lengthM: number;
  kind: "circuit" | "rally";
  layoutLabel: string;
  series: Exclude<TrackSeriesId, "all">;
  seriesLabel: string;
  surface: Exclude<TrackSurfaceId, "all">;
  surfaceLabel: string;
  attribution: string;
  license: string;
  accuracyNote: string;
  searchText: string;
}

export interface GarageCarCard {
  id: string;
  displayName: string;
  carClass: string;
  uiClass: UiClassGroup;
  category: CarCategory;
  categoryLabel: string;
  massKg: number;
  powerKw: number;
  drivingSystemLabel: string;
  searchText: string;
}

export interface TrackFilterState {
  query: string;
  kind: TrackKindFilter;
  series: TrackSeriesId;
  surface: TrackSurfaceId;
  country: string;
  favoritesOnly: boolean;
  recentOnly: boolean;
  sort: TrackSortId;
}

export interface CarFilterState {
  query: string;
  category: "all" | CarCategory;
  uiClass: "all" | UiClassGroup;
  favoritesOnly: boolean;
  recentOnly: boolean;
  sort: CarSortId;
}

export const TRACK_KIND_FILTERS: Array<{ id: TrackKindFilter; label: string }> = [
  { id: "all", label: "All 179" },
  { id: "circuit", label: "Circuit" },
  { id: "rally", label: "Rally SS" },
];

export const CAR_CATEGORY_FILTERS: Array<{ id: "all" | CarCategory; label: string }> = [
  { id: "all", label: "All 77" },
  { id: "formula", label: "Formula" },
  { id: "wec", label: "WEC" },
  { id: "supergt", label: "SuperGT" },
  { id: "rally", label: "Rally" },
  { id: "stock", label: "Stock" },
];

export const DEFAULT_TRACK_FILTER: TrackFilterState = {
  query: "",
  kind: "all",
  series: "all",
  surface: "all",
  country: "all",
  favoritesOnly: false,
  recentOnly: false,
  sort: "name",
};

export const DEFAULT_CAR_FILTER: CarFilterState = {
  query: "",
  category: "all",
  uiClass: "all",
  favoritesOnly: false,
  recentOnly: false,
  sort: "name",
};

const SERIES_LABEL: Record<Exclude<TrackSeriesId, "all">, string> = {
  original: "Original",
  formula: "Formula",
  wec: "WEC",
  imsa: "IMSA",
  supergt: "Super GT",
  gt: "GT",
  elms: "ELMS",
  nascar: "NASCAR",
  rally: "Rally",
};

const SURFACE_LABEL: Record<Exclude<TrackSurfaceId, "all">, string> = {
  asphalt: "Tarmac",
  gravel: "Gravel",
  snow: "Snow",
  mixed: "Mixed",
  dirt: "Dirt",
};

const CATEGORY_LABEL: Record<CarCategory, string> = {
  formula: "Formula",
  wec: "WEC",
  supergt: "SuperGT",
  rally: "Rally",
  stock: "Stock",
};

const BASE_WEC_IDS = new Set(["laguna-seca", "spa", "le-mans", "fuji", "portimao", "catalunya"]);

let trackCache: GarageTrackCard[] | null = null;
let carCache: GarageCarCard[] | null = null;

function normalizeQuery(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function seriesFromStatus(id: string, status: string | undefined): Exclude<TrackSeriesId, "all"> {
  if (id === "clayridge") return "original";
  if (id === "buriram") return "gt";
  if (BASE_WEC_IDS.has(id)) return "wec";
  if (getFormulaPackTrack(id)) return "formula";
  const text = status ?? "";
  if (/rally/i.test(text)) return "rally";
  if (/WEC/i.test(text)) return "wec";
  if (/IMSA/i.test(text)) return "imsa";
  if (/Super GT/i.test(text)) return "supergt";
  if (/NASCAR/i.test(text)) return "nascar";
  if (/ELMS/i.test(text)) return "elms";
  if (/GT3|GT/i.test(text)) return "gt";
  return "wec";
}

function surfaceFor(kind: "circuit" | "rally", surface: string | undefined): Exclude<TrackSurfaceId, "all"> {
  if (kind === "circuit") return "asphalt";
  if (surface === "gravel" || surface === "snow" || surface === "mixed" || surface === "dirt" || surface === "asphalt") {
    return surface;
  }
  return "mixed";
}

function toTrackCard(summary: TrackSummary): GarageTrackCard {
  const expansion = getExpansionTrack(summary.id);
  const formula = getFormulaPackTrack(summary.id);
  const kind: "circuit" | "rally" = expansion?.kind === "rally" ? "rally" : "circuit";
  const series = kind === "rally" ? "rally" : seriesFromStatus(summary.id, expansion?.status ?? formula?.status);
  const surface = surfaceFor(kind, expansion?.surface);
  const layoutLabel =
    kind === "rally" ? "Rally Special Stage" : expansion?.layoutType === "oval" ? "Oval circuit" : "Circuit";
  const seriesLabel = SERIES_LABEL[series];
  const surfaceLabel = SURFACE_LABEL[surface];
  return {
    id: summary.id,
    name: summary.name,
    country: summary.country,
    lengthM: summary.lengthM,
    kind,
    layoutLabel,
    series,
    seriesLabel,
    surface,
    surfaceLabel,
    attribution: summary.attribution,
    license: summary.license,
    accuracyNote: summary.accuracyNote,
    searchText: normalizeQuery(
      [summary.name, summary.country, summary.id, seriesLabel, surfaceLabel, layoutLabel, expansion?.event ?? ""].join(" "),
    ),
  };
}

function toCarCard(car: VehicleParams): GarageCarCard {
  const record = getGlbCarRecord(car.id);
  return {
    id: car.id,
    displayName: car.displayName,
    carClass: car.carClass,
    uiClass: car.uiClass,
    category: record.category,
    categoryLabel: CATEGORY_LABEL[record.category],
    massKg: car.massKg,
    powerKw: car.powerKw,
    drivingSystemLabel: car.drivingSystemLabel,
    searchText: normalizeQuery([car.displayName, car.carClass, car.id, record.category, car.drivingSystemLabel].join(" ")),
  };
}

export function listGarageTracks(): GarageTrackCard[] {
  if (!trackCache) trackCache = listTracks().map(toTrackCard);
  return trackCache;
}

export function listGarageCars(): GarageCarCard[] {
  if (!carCache) carCache = listVehiclePresets().map(toCarCard);
  return carCache;
}

export function trackFilterOptions(tracks: GarageTrackCard[] = listGarageTracks()): {
  countries: string[];
  series: Array<{ id: TrackSeriesId; label: string }>;
  surfaces: Array<Exclude<TrackSurfaceId, "all">>;
} {
  const countries = [...new Set(tracks.map((track) => track.country))].sort((a, b) => a.localeCompare(b));
  const seriesIds = [...new Set(tracks.map((track) => track.series))];
  const series: Array<{ id: TrackSeriesId; label: string }> = [
    { id: "all", label: "All series" },
    ...seriesIds
      .slice()
      .sort((a, b) => SERIES_LABEL[a].localeCompare(SERIES_LABEL[b]))
      .map((id) => ({ id, label: SERIES_LABEL[id] })),
  ];
  const surfaces = [...new Set(tracks.map((track) => track.surface))].sort();
  return { countries, series, surfaces };
}

function compareFavorite(aFav: boolean, bFav: boolean): number {
  if (aFav === bFav) return 0;
  return aFav ? -1 : 1;
}

function recentRank(ids: readonly string[], id: string): number {
  const index = ids.indexOf(id);
  return index === -1 ? Number.POSITIVE_INFINITY : index;
}

export function filterTracks(
  tracks: GarageTrackCard[],
  filter: TrackFilterState,
  favoriteIds: ReadonlySet<string> = new Set(),
  recentIds: readonly string[] = [],
): GarageTrackCard[] {
  const query = normalizeQuery(filter.query);
  const recentSet = new Set(recentIds);
  const next = tracks.filter((track) => {
    if (filter.kind !== "all" && track.kind !== filter.kind) return false;
    if (filter.series !== "all" && track.series !== filter.series) return false;
    if (filter.surface !== "all" && track.surface !== filter.surface) return false;
    if (filter.country !== "all" && track.country !== filter.country) return false;
    if (filter.favoritesOnly && !favoriteIds.has(track.id)) return false;
    if (filter.recentOnly && !recentSet.has(track.id)) return false;
    if (query && !track.searchText.includes(query)) return false;
    return true;
  });
  next.sort((a, b) => {
    if (filter.recentOnly) return recentRank(recentIds, a.id) - recentRank(recentIds, b.id);
    if (filter.sort === "favorites") {
      const fav = compareFavorite(favoriteIds.has(a.id), favoriteIds.has(b.id));
      if (fav !== 0) return fav;
    }
    if (filter.sort === "length") return a.lengthM - b.lengthM || a.name.localeCompare(b.name);
    if (filter.sort === "country") return a.country.localeCompare(b.country) || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name);
  });
  return next;
}

export function filterCars(
  cars: GarageCarCard[],
  filter: CarFilterState,
  favoriteIds: ReadonlySet<string> = new Set(),
  recentIds: readonly string[] = [],
): GarageCarCard[] {
  const query = normalizeQuery(filter.query);
  const recentSet = new Set(recentIds);
  const next = cars.filter((car) => {
    if (filter.category !== "all" && car.category !== filter.category) return false;
    if (filter.uiClass !== "all" && car.uiClass !== filter.uiClass) return false;
    if (filter.favoritesOnly && !favoriteIds.has(car.id)) return false;
    if (filter.recentOnly && !recentSet.has(car.id)) return false;
    if (query && !car.searchText.includes(query)) return false;
    return true;
  });
  next.sort((a, b) => {
    if (filter.recentOnly) return recentRank(recentIds, a.id) - recentRank(recentIds, b.id);
    if (filter.sort === "favorites") {
      const fav = compareFavorite(favoriteIds.has(a.id), favoriteIds.has(b.id));
      if (fav !== 0) return fav;
    }
    if (filter.sort === "class") return a.carClass.localeCompare(b.carClass) || a.displayName.localeCompare(b.displayName);
    return a.displayName.localeCompare(b.displayName);
  });
  return next;
}

export function catalogEmptyMessage(
  kind: "cars" | "tracks",
  filter: { query: string; favoritesOnly: boolean; recentOnly: boolean },
  total: number,
): string {
  const noun = kind === "cars" ? "cars" : "tracks";
  const query = filter.query.trim();
  if (filter.recentOnly) {
    if (query) return `No recent ${noun} match “${query}”. Try All, or a shorter name.`;
    return `No recent ${noun} yet. Select a ${kind === "cars" ? "car" : "track"} to build this list.`;
  }
  if (filter.favoritesOnly) {
    if (query) return `No favorite ${noun} match “${query}”. Try All, or a shorter name.`;
    return `No favorite ${noun} yet. Star a ${kind === "cars" ? "car" : "track"} to pin it here.`;
  }
  if (query) return `No ${noun} match “${query}”. Try a shorter name, class, or country.`;
  return `No ${noun} match this filter. Clear a chip or search to see all ${total} ${noun}.`;
}

export function formatTrackLength(lengthM: number): string {
  return `${(lengthM / 1000).toFixed(lengthM >= 10000 ? 2 : 3)} km`;
}
