import type { TrackId } from "../track/catalog";
import type { SelectableCarId, UiClassGroup } from "../physics/params";
import { button, el } from "./dom";
import {
  CAR_CATEGORY_FILTERS,
  TRACK_KIND_FILTERS,
  catalogEmptyMessage,
  filterCars,
  filterTracks,
  formatTrackLength,
  listGarageCars,
  listGarageTracks,
  trackFilterOptions,
  type CarFilterState,
  type GarageCarCard,
  type GarageTrackCard,
  type TrackFilterState,
} from "./garageCatalog";
import type { GarageFavorites } from "./garageFavorites";
import type { GarageRecent } from "./garageRecent";

const SUBCLASS_FILTERS: Array<{ id: "all" | UiClassGroup; label: string }> = [
  { id: "all", label: "All subclasses" },
  { id: "formula", label: "Formula" },
  { id: "hypercar", label: "Hypercar" },
  { id: "lmp2", label: "LMP2" },
  { id: "lmgt3", label: "LMGT3" },
  { id: "gt500", label: "GT500" },
  { id: "gt300", label: "GT300" },
  { id: "rally1", label: "Rally1" },
  { id: "rally2", label: "Rally2" },
  { id: "rally3", label: "Rally3" },
  { id: "rally4", label: "Rally4" },
  { id: "rally5", label: "Rally5" },
  { id: "stockcup", label: "Stock Cup" },
  { id: "stock2", label: "Stock 2" },
  { id: "truck", label: "Truck" },
];

export type CatalogPickId = "all" | "favorites" | "recent";

export interface GarageViewHandlers {
  onSelectCar: (carId: SelectableCarId) => void;
  onSelectTrack: (trackId: TrackId) => void;
  onToggleCarFavorite: (carId: string) => void;
  onToggleTrackFavorite: (trackId: string) => void;
  onCarFilterChange: (patch: Partial<CarFilterState>) => void;
  onTrackFilterChange: (patch: Partial<TrackFilterState>) => void;
}

export interface GarageViewModel {
  selectedCarId: string;
  selectedTrackId: string;
  carFilter: CarFilterState;
  trackFilter: TrackFilterState;
  favorites: GarageFavorites;
  recent: GarageRecent;
}

export function pickFromFilter(filter: { favoritesOnly: boolean; recentOnly: boolean }): CatalogPickId {
  if (filter.recentOnly) return "recent";
  if (filter.favoritesOnly) return "favorites";
  return "all";
}

export function filterPatchFromPick(pick: CatalogPickId): { favoritesOnly: boolean; recentOnly: boolean } {
  return { favoritesOnly: pick === "favorites", recentOnly: pick === "recent" };
}

function bindSearchKeys(input: HTMLInputElement, onInput: (value: string) => void): void {
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    if (input.value) {
      input.value = "";
      onInput("");
      return;
    }
    input.blur();
  });
}

function searchField(
  label: string,
  value: string,
  role: string,
  placeholder: string,
  onInput: (value: string) => void,
): HTMLElement {
  const wrap = el("label", "garage-search");
  wrap.append(el("span", "label", label));
  const input = el("input");
  input.type = "search";
  input.value = value;
  input.placeholder = placeholder;
  input.dataset.role = role;
  input.autocomplete = "off";
  input.setAttribute("aria-label", label);
  input.addEventListener("input", () => onInput(input.value));
  bindSearchKeys(input, onInput);
  wrap.appendChild(input);
  return wrap;
}

function chipRow<T extends string>(
  items: Array<{ id: T; label: string }>,
  selected: T,
  datasetKey: string,
  onPick: (id: T) => void,
): HTMLElement {
  const row = el("div", "class-chips");
  for (const item of items) {
    const chip = button(item.label, `class-chip ${selected === item.id ? "selected" : ""}`, () => onPick(item.id));
    chip.dataset[datasetKey] = item.id;
    chip.setAttribute("aria-pressed", selected === item.id ? "true" : "false");
    row.appendChild(chip);
  }
  return row;
}

export function pickChips(
  selected: CatalogPickId,
  datasetKey: string,
  onPick: (id: CatalogPickId) => void,
): HTMLElement {
  return chipRow(
    [
      { id: "all", label: "All" },
      { id: "favorites", label: "Favorites" },
      { id: "recent", label: "Recent" },
    ],
    selected,
    datasetKey,
    onPick,
  );
}

function selectField(
  label: string,
  role: string,
  options: Array<[string, string]>,
  value: string,
  onChange: (value: string) => void,
): HTMLElement {
  const wrap = el("label", "field garage-select");
  wrap.append(document.createTextNode(label));
  const select = el("select");
  select.dataset.role = role;
  for (const [id, text] of options) {
    const option = el("option", "", text);
    option.value = id;
    select.appendChild(option);
  }
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  wrap.appendChild(select);
  return wrap;
}

export function renderCarGrid(
  host: HTMLElement,
  model: GarageViewModel,
  handlers: GarageViewHandlers,
): GarageCarCard[] {
  const favoriteIds = new Set(model.favorites.cars);
  const cars = filterCars(listGarageCars(), model.carFilter, favoriteIds, model.recent.cars);
  host.replaceChildren();
  host.dataset.count = String(cars.length);
  host.dataset.role = "car-grid";
  if (cars.length === 0) {
    host.appendChild(el("p", "garage-empty", catalogEmptyMessage("cars", model.carFilter, listGarageCars().length)));
    return cars;
  }
  const fragment = document.createDocumentFragment();
  for (const car of cars) {
    const card = el("article", `car-card class-${car.uiClass} ${car.id === model.selectedCarId ? "selected" : ""}`);
    card.dataset.carId = car.id;
    const pick = button("", "car-card-pick", () => handlers.onSelectCar(car.id));
    pick.append(
      el("strong", "", car.displayName),
      el("span", "car-class", `${car.categoryLabel} · ${car.carClass}`),
      el("span", "", `${Math.round(car.massKg)} kg · ${Math.round(car.powerKw)} kW`),
      el("span", "note", car.drivingSystemLabel),
    );
    const fav = button(favoriteIds.has(car.id) ? "★" : "☆", "fav-btn", () => handlers.onToggleCarFavorite(car.id));
    fav.setAttribute("aria-label", favoriteIds.has(car.id) ? `Unfavorite ${car.displayName}` : `Favorite ${car.displayName}`);
    fav.setAttribute("aria-pressed", favoriteIds.has(car.id) ? "true" : "false");
    fav.dataset.role = "car-favorite";
    card.append(pick, fav);
    fragment.appendChild(card);
  }
  host.appendChild(fragment);
  return cars;
}

export function renderTrackGrid(
  host: HTMLElement,
  model: GarageViewModel,
  handlers: GarageViewHandlers,
): GarageTrackCard[] {
  const favoriteIds = new Set(model.favorites.tracks);
  const tracks = filterTracks(listGarageTracks(), model.trackFilter, favoriteIds, model.recent.tracks);
  host.replaceChildren();
  host.dataset.count = String(tracks.length);
  host.dataset.role = "track-grid";
  if (tracks.length === 0) {
    host.appendChild(el("p", "garage-empty", catalogEmptyMessage("tracks", model.trackFilter, listGarageTracks().length)));
    return tracks;
  }
  const fragment = document.createDocumentFragment();
  for (const track of tracks) {
    const card = el(
      "article",
      `track-card kind-${track.kind} ${track.id === model.selectedTrackId ? "selected" : ""}`,
    );
    card.dataset.trackId = track.id;
    const pick = button("", "track-card-pick", () => handlers.onSelectTrack(track.id));
    pick.append(
      el("strong", "", track.name),
      el("span", "", `${track.country} · ${track.seriesLabel}`),
      el("span", "", `${formatTrackLength(track.lengthM)} · ${track.layoutLabel} · ${track.surfaceLabel}`),
      el("span", "note", track.attribution),
      el("span", "note", track.accuracyNote),
    );
    const fav = button(favoriteIds.has(track.id) ? "★" : "☆", "fav-btn", () => handlers.onToggleTrackFavorite(track.id));
    fav.setAttribute("aria-label", favoriteIds.has(track.id) ? `Unfavorite ${track.name}` : `Favorite ${track.name}`);
    fav.setAttribute("aria-pressed", favoriteIds.has(track.id) ? "true" : "false");
    fav.dataset.role = "track-favorite";
    card.append(pick, fav);
    fragment.appendChild(card);
  }
  host.appendChild(fragment);
  return tracks;
}

export function buildGarageSelectors(model: GarageViewModel, handlers: GarageViewHandlers): {
  carsSection: HTMLElement;
  tracksSection: HTMLElement;
  carGrid: HTMLElement;
  trackGrid: HTMLElement;
  carCount: HTMLElement;
  trackCount: HTMLElement;
  carHeading: HTMLElement;
  trackHeading: HTMLElement;
} {
  const options = trackFilterOptions();
  const carsSection = el("section", "garage-block");
  carsSection.dataset.role = "car-selector";
  const carCount = el("p", "garage-count", "");
  carCount.dataset.role = "car-count";
  carCount.setAttribute("aria-live", "polite");
  const carGrid = el("div", "car-grid");
  const carTools = el("div", "garage-tools");
  carTools.append(
    searchField("Search cars", model.carFilter.query, "car-search", "Name, class, drivetrain", (query) => {
      handlers.onCarFilterChange({ query });
    }),
    selectField(
      "Sort cars",
      "car-sort",
      [
        ["name", "Name"],
        ["class", "Class"],
        ["favorites", "Favorites first"],
      ],
      model.carFilter.sort,
      (sort) => handlers.onCarFilterChange({ sort: sort as CarFilterState["sort"] }),
    ),
  );
  const carHeading = el("h2", "", "Cars · 77 GLB");
  carHeading.dataset.role = "car-heading";
  carsSection.append(
    carHeading,
    carTools,
    pickChips(pickFromFilter(model.carFilter), "carPick", (pick) => {
      handlers.onCarFilterChange(filterPatchFromPick(pick));
    }),
    chipRow(CAR_CATEGORY_FILTERS, model.carFilter.category, "category", (category) => {
      handlers.onCarFilterChange({ category, uiClass: "all" });
    }),
    chipRow(SUBCLASS_FILTERS, model.carFilter.uiClass, "class", (uiClass) => {
      handlers.onCarFilterChange({ uiClass });
    }),
    carCount,
    carGrid,
  );

  const tracksSection = el("section", "garage-block");
  tracksSection.dataset.role = "track-selector";
  const trackCount = el("p", "garage-count", "");
  trackCount.dataset.role = "track-count";
  trackCount.setAttribute("aria-live", "polite");
  const trackGrid = el("div", "track-grid");
  const trackTools = el("div", "garage-tools");
  trackTools.append(
    searchField("Search tracks", model.trackFilter.query, "track-search", "Name, country, series, SS", (query) => {
      handlers.onTrackFilterChange({ query });
    }),
    selectField(
      "Country / region",
      "track-country",
      [["all", "All countries"], ...options.countries.map((country) => [country, country] as [string, string])],
      model.trackFilter.country,
      (country) => handlers.onTrackFilterChange({ country }),
    ),
    selectField(
      "Surface",
      "track-surface",
      [["all", "All surfaces"], ...options.surfaces.map((surface) => [surface, surface] as [string, string])],
      model.trackFilter.surface,
      (surface) => handlers.onTrackFilterChange({ surface: surface as TrackFilterState["surface"] }),
    ),
    selectField(
      "Sort tracks",
      "track-sort",
      [
        ["name", "Name"],
        ["length", "Length"],
        ["country", "Country"],
        ["favorites", "Favorites first"],
      ],
      model.trackFilter.sort,
      (sort) => handlers.onTrackFilterChange({ sort: sort as TrackFilterState["sort"] }),
    ),
  );
  const trackHeading = el("h2", "", "Tracks · 179");
  trackHeading.dataset.role = "track-heading";
  tracksSection.append(
    trackHeading,
    trackTools,
    pickChips(pickFromFilter(model.trackFilter), "trackPick", (pick) => {
      handlers.onTrackFilterChange(filterPatchFromPick(pick));
    }),
    chipRow(TRACK_KIND_FILTERS, model.trackFilter.kind, "kind", (kind) => {
      handlers.onTrackFilterChange({ kind });
    }),
    chipRow(options.series, model.trackFilter.series, "series", (series) => {
      handlers.onTrackFilterChange({ series });
    }),
    trackCount,
    trackGrid,
  );

  return { carsSection, tracksSection, carGrid, trackGrid, carCount, trackCount, carHeading, trackHeading };
}

export function selectedTrackSummary(trackId: string): GarageTrackCard | undefined {
  return listGarageTracks().find((track) => track.id === trackId);
}

export { bindSearchKeys };
