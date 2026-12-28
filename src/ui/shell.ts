import { loadTrack, preloadPackTrack, type TrackId } from "../track/catalog";
import { getVehiclePreset, listVehiclePresets, type SelectableCarId, type VehicleParams } from "../physics/params";
import { samplePerformance } from "../physics/performance";
import {
  TIME_OF_DAY_HOURS,
  TIME_OF_DAY_LABELS,
  TIME_OF_DAY_PRESETS,
  WEATHER_LABELS,
  WEATHER_PRESETS,
  type TimeOfDayPreset,
  type WeatherPreset,
} from "../physics/environment";
import { PLAYER_TIRE_COMPOUNDS, TIRE_COMPOUND_LABELS, type TireCompound } from "../physics/tires";
import { ABS_MODES, GEARBOX_MODES, TC_LEVELS, type AbsMode, type GearboxMode, type TcLevel } from "../physics/assists";
import { PLAYER_DIFFICULTY_LABELS, PLAYER_DIFFICULTY_LEVELS, assistsForDifficulty, type PlayerDifficultyLevel } from "../physics/playerDifficulty";
import { formatLapTime } from "../race/session";
import { classWinners, type StandingRow } from "../race/standings";
import type { PitRequest } from "../race/pit";
import { AI_DIFFICULTIES, type AiDifficulty } from "../ai/difficulty";
import type { SessionMode, StartType } from "../race/sessionControl";
import type { ChampionshipPresetId, ChampionshipState } from "../race/championship";
import { listChampionshipPresets } from "../race/championship";
import type { LeaderboardEntry } from "../race/records";
import { formatDeltaS } from "../race/records";
import { CarPreview } from "./carPreview";
import { drawTrackMinimap } from "./minimap";
import { button, el } from "./dom";
import { DEFAULT_SETTINGS, type ScreenId, type SessionSelection, type SettingsState } from "./session";
import type { CameraMode } from "../render/cameras";
import { buildSetupPanel } from "./setupPanel";
import { defaultCarSetup, type CarSetup } from "../physics/setup";
import {
  REPLAY_SPEEDS,
  REPLAY_VIEW_CAMERAS,
  replayCameraLabel,
  type ReplaySpeed,
  type ReplayTelemetryReadout,
  type ReplayViewCamera,
} from "../replay/viewer";
import {
  DEFAULT_CAR_FILTER,
  DEFAULT_TRACK_FILTER,
  catalogEmptyMessage,
  filterCars,
  filterTracks,
  formatTrackLength,
  listGarageCars,
  listGarageTracks,
  type CarFilterState,
  type TrackFilterState,
} from "./garageCatalog";
import {
  browserFavoritesStorage,
  loadGarageFavorites,
  toggleFavoriteId,
  type GarageFavorites,
} from "./garageFavorites";
import { loadGarageRecent, recordRecentId, RECENT_PICK_LIMIT, type GarageRecent } from "./garageRecent";
import {
  bindSearchKeys,
  buildGarageSelectors,
  filterPatchFromPick,
  pickChips,
  pickFromFilter,
  renderCarGrid,
  renderTrackGrid,
  selectedTrackSummary,
  type GarageViewHandlers,
  type GarageViewModel,
} from "./garageView";

export interface ResultsPayload {
  trackName: string;
  carName: string;
  rows: StandingRow[];
  playerBestLapS: number | null;
  recordNotification?: string | null;
  deltaToPbS?: number | null;
  personalBestS?: number | null;
  leaderboard?: LeaderboardEntry[];
  championship?: {
    name: string;
    complete: boolean;
    standings: ChampionshipState["standings"];
  } | null;
}

export interface ChampionshipUiState {
  saved: ChampionshipState | null;
  customTrackIds: TrackId[];
  preset: ChampionshipPresetId;
}

export interface ReplayUiState {
  playing: boolean;
  timeS: number;
  durationS: number;
  speed: ReplaySpeed;
  camera: ReplayViewCamera | CameraMode;
  focusCarId: string;
  cars: Array<{ id: string; name: string }>;
  telemetry?: ReplayTelemetryReadout | null;
  checksum?: string | null;
  verified?: boolean | null;
}

export interface ShellHandlers {
  onQuickRace: () => void;
  onOpenGarage: () => void;
  onOpenSetup: () => void;
  onOpenSettings: () => void;
  onOpenTimeTrial: () => void;
  onOpenChampionship: () => void;
  onStartChampionship: (preset: ChampionshipPresetId, customTrackIds: TrackId[]) => void;
  onResumeChampionship: () => void;
  onContinueChampionship: () => void;
  onResetChampionship: () => void;
  onResetRecords: () => void;
  onStartRace: (selection: SessionSelection) => void;
  onResume: () => void;
  onRestart: () => void;
  onQuitMenu: () => void;
  onBackGarage: () => void;
  onRaceAgain: () => void;
  onSelectionChange: (selection: SessionSelection) => void;
  onSettingsChange: (settings: SettingsState) => void;
  onAssistsChange: (selection: SessionSelection) => void;
  onConfirmPit: (request: PitRequest) => void;
  onOpenReplay: () => void;
  onExportCsv: () => void;
  onEndSession: () => void;
  onReplayPlayPause: () => void;
  onReplayScrub: (timeS: number) => void;
  onReplaySpeed: (speed: ReplaySpeed) => void;
  onReplayCamera: (mode: ReplayViewCamera | CameraMode) => void;
  onSetupChange: (setup: CarSetup) => void;
  onToggleGhost: () => void;
  onReplayFocus: (carId: string) => void;
  onExitReplay: () => void;
}

export class UiShell {
  readonly root: HTMLElement;
  screen: ScreenId = "menu";
  selection: SessionSelection;
  settings: SettingsState = { ...DEFAULT_SETTINGS };
  pitRequest: PitRequest | null = null;
  results: ResultsPayload | null = null;
  replay: ReplayUiState | null = null;
  championship: ChampionshipUiState = { saved: null, customTrackIds: [], preset: "gt-wec" };
  private carFilter: CarFilterState = { ...DEFAULT_CAR_FILTER };
  private trackFilter: TrackFilterState = { ...DEFAULT_TRACK_FILTER };
  private favorites: GarageFavorites = loadGarageFavorites();
  private recent: GarageRecent = loadGarageRecent();
  private preview: CarPreview | null = null;
  private garageCarGrid: HTMLElement | null = null;
  private garageTrackGrid: HTMLElement | null = null;
  private garageCarCount: HTMLElement | null = null;
  private garageTrackCount: HTMLElement | null = null;
  private garageCarHeading: HTMLElement | null = null;
  private garageTrackHeading: HTMLElement | null = null;
  private setupFocusRole: string | null = null;
  private readonly handlers: ShellHandlers;
  private readonly perfCache = new Map<SelectableCarId, ReturnType<typeof samplePerformance>>();

  constructor(host: HTMLElement, selection: SessionSelection, handlers: ShellHandlers) {
    this.selection = { ...selection, assists: { ...selection.assists } };
    this.handlers = handlers;
    this.root = el("div", "ui-shell");
    this.root.dataset.role = "ui-shell";
    host.appendChild(this.root);
    this.render();
  }

  setScreen(screen: ScreenId): void {
    this.screen = screen;
    this.root.dataset.screen = screen;
    this.render();
  }

  showResults(payload: ResultsPayload): void {
    this.results = payload;
    this.screen = "results";
    this.root.dataset.screen = "results";
    this.render();
  }

  showPause(): void {
    this.screen = "settings";
    this.root.hidden = false;
    this.root.dataset.screen = "pause";
    this.root.dataset.fromRace = "1";
    this.root.replaceChildren();
    const panel = el("section", "screen pause-screen");
    panel.dataset.screen = "pause";
    panel.append(
      el("h1", "", "หยุดชั่วคราว · PAUSED"),
      button("เล่นต่อ RESUME", "dm-btn primary", this.handlers.onResume),
      button("เริ่มใหม่ RESTART", "dm-btn", this.handlers.onRestart),
      button("รีเพลย์ REPLAY", "dm-btn", this.handlers.onOpenReplay),
      button("ส่งออก CSV EXPORT CSV", "dm-btn", this.handlers.onExportCsv),
      button("จบเซสชัน RESULTS", "dm-btn", this.handlers.onEndSession),
      button("ตั้งค่า SETTINGS", "dm-btn", () => this.setScreen("settings")),
      button("โรงรถ GARAGE", "dm-btn", this.handlers.onBackGarage),
      button("เมนูหลัก QUIT", "dm-btn ghost", this.handlers.onQuitMenu),
    );
    this.root.appendChild(panel);
  }

  showPit(request: PitRequest): void {
    this.pitRequest = { ...request };
    this.screen = "pit";
    this.root.hidden = false;
    this.root.dataset.screen = "pit";
    this.render();
  }

  showReplay(state: ReplayUiState): void {
    this.replay = state;
    this.screen = "replay";
    this.root.hidden = false;
    this.root.dataset.screen = "replay";
    this.render();
  }

  private render(): void {
    this.preview?.stop();
    this.root.replaceChildren();
    this.root.dataset.screen = this.screen;
    this.root.hidden = this.screen === "race";
    if (this.screen === "race") return;
    if (this.screen === "menu") this.root.appendChild(this.menuScreen());
    if (this.screen === "garage") this.root.appendChild(this.garageScreen());
    if (this.screen === "setup") this.root.appendChild(this.setupScreen());
    if (this.screen === "settings") this.root.appendChild(this.settingsScreen());
    if (this.screen === "pit") this.root.appendChild(this.pitScreen());
    if (this.screen === "results") this.root.appendChild(this.resultsScreen());
    if (this.screen === "replay") this.root.appendChild(this.replayScreen());
    if (this.screen === "championship") this.root.appendChild(this.championshipScreen());
  }

  showChampionship(saved: ChampionshipState | null): void {
    this.championship = { ...this.championship, saved };
    this.screen = "championship";
    this.root.dataset.screen = "championship";
    this.render();
  }

  private menuScreen(): HTMLElement {
    const panel = el("section", "screen menu-screen");
    panel.dataset.screen = "menu";
    panel.append(el("p", "eyebrow", "DIAO MOTORSPORT"), el("h1", "display", "DIAO MOTORSPORT"), el("p", "note", "ENDURANCE · ORIGINAL CARS"));
    const list = el("div", "menu-list");
    list.append(
      button("แข่งด่วน  QUICK RACE", "dm-btn primary", this.handlers.onQuickRace),
      button("จับเวลา  TIME TRIAL", "dm-btn", this.handlers.onOpenTimeTrial),
      button("ชิงแชมป์  CHAMPIONSHIP", "dm-btn", this.handlers.onOpenChampionship),
      button("โรงรถ  GARAGE", "dm-btn", this.handlers.onOpenGarage),
      button("ตั้งค่าการแข่ง  RACE SETUP", "dm-btn", this.handlers.onOpenSetup),
      button("ตั้งค่า  SETTINGS", "dm-btn", this.handlers.onOpenSettings),
    );
    panel.append(
      list,
      el("p", "footer-credit", "ข้อมูลสนาม © OpenStreetMap contributors · ODbL 1.0"),
      el(
        "p",
        "footer-credit",
        "Formula Circuits 2026 pack: Bacinger MIT · OpenTrackData/OSM/Track Atlas ODbL 1.0 · TUMFTM LGPL-3.0",
      ),
    );
    return panel;
  }

  private toggleFavorite(kind: keyof GarageFavorites, id: string): GarageFavorites {
    const storage = browserFavoritesStorage();
    if (storage) return toggleFavoriteId(storage, kind, id);
    const list = this.favorites[kind];
    return {
      ...this.favorites,
      [kind]: list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id],
    };
  }

  private rememberPick(kind: keyof GarageRecent, id: string): void {
    const storage = browserFavoritesStorage();
    if (storage) {
      this.recent = recordRecentId(storage, kind, id);
      return;
    }
    const list = this.recent[kind].filter((entry) => entry !== id);
    this.recent = { ...this.recent, [kind]: [id, ...list].slice(0, RECENT_PICK_LIMIT) };
  }

  private setupTrackFilter(): TrackFilterState {
    return {
      ...DEFAULT_TRACK_FILTER,
      query: this.trackFilter.query,
      sort: this.trackFilter.sort,
      favoritesOnly: this.trackFilter.favoritesOnly,
      recentOnly: this.trackFilter.recentOnly,
    };
  }

  private setupCarFilter(): CarFilterState {
    return {
      ...DEFAULT_CAR_FILTER,
      query: this.carFilter.query,
      sort: this.carFilter.sort,
      favoritesOnly: this.carFilter.favoritesOnly,
      recentOnly: this.carFilter.recentOnly,
    };
  }

  private garageModel(): GarageViewModel {
    return {
      selectedCarId: this.selection.carId,
      selectedTrackId: this.selection.trackId,
      carFilter: this.carFilter,
      trackFilter: this.trackFilter,
      favorites: this.favorites,
      recent: this.recent,
    };
  }

  private garageHandlers(): GarageViewHandlers {
    return {
      onSelectCar: (carId) => {
        this.selection.carId = carId;
        this.rememberPick("cars", carId);
        this.handlers.onSelectionChange(this.selection);
        this.render();
      },
      onSelectTrack: (trackId) => {
        this.selection.trackId = trackId;
        this.rememberPick("tracks", trackId);
        this.handlers.onSelectionChange(this.selection);
        void preloadPackTrack(trackId).then(() => this.render());
      },
      onToggleCarFavorite: (carId) => {
        this.favorites = this.toggleFavorite("cars", carId);
        this.refreshGarageLists();
      },
      onToggleTrackFavorite: (trackId) => {
        this.favorites = this.toggleFavorite("tracks", trackId);
        this.refreshGarageLists();
      },
      onCarFilterChange: (patch) => {
        const queryOnly = patch.query !== undefined && Object.keys(patch).length === 1;
        this.carFilter = { ...this.carFilter, ...patch };
        if (queryOnly) this.refreshGarageLists();
        else this.render();
      },
      onTrackFilterChange: (patch) => {
        const queryOnly = patch.query !== undefined && Object.keys(patch).length === 1;
        this.trackFilter = { ...this.trackFilter, ...patch };
        if (queryOnly) this.refreshGarageLists();
        else this.render();
      },
    };
  }

  private refreshGarageLists(): void {
    if (!this.garageCarGrid || !this.garageTrackGrid || !this.garageCarCount || !this.garageTrackCount) {
      this.render();
      return;
    }
    const model = this.garageModel();
    const handlers = this.garageHandlers();
    const cars = renderCarGrid(this.garageCarGrid, model, handlers);
    const tracks = renderTrackGrid(this.garageTrackGrid, model, handlers);
    this.garageCarCount.textContent = `${cars.length} / ${listGarageCars().length} cars`;
    this.garageTrackCount.textContent = `${tracks.length} / ${listGarageTracks().length} tracks`;
    this.garageCarCount.dataset.empty = cars.length === 0 ? "1" : "0";
    this.garageTrackCount.dataset.empty = tracks.length === 0 ? "1" : "0";
    if (this.garageCarHeading) this.garageCarHeading.textContent = `Cars · ${cars.length} / ${listGarageCars().length}`;
    if (this.garageTrackHeading) this.garageTrackHeading.textContent = `Tracks · ${tracks.length} / ${listGarageTracks().length}`;
  }

  private garageScreen(): HTMLElement {
    const panel = el("section", "screen garage-screen");
    panel.dataset.screen = "garage";
    const head = el("header", "screen-head");
    head.append(button("กลับ", "dm-btn ghost", this.handlers.onQuitMenu), el("h1", "", "โรงรถ · GARAGE"));
    const selectedCar = listVehiclePresets().find((car) => car.id === this.selection.carId) as VehicleParams;
    const selectedTrack = selectedTrackSummary(this.selection.trackId);
    const summary = el("p", "garage-selection");
    summary.dataset.role = "garage-selection";
    summary.textContent = `${selectedCar.displayName} · ${selectedTrack?.name ?? this.selection.trackId}`;
    const previewWrap = el("div", "preview-wrap");
    const canvas = el("canvas", "garage-car");
    canvas.dataset.role = "car-preview";
    previewWrap.appendChild(canvas);
    const specs = el("dl", "garage-specs");
    this.fillSpecs(specs, selectedCar);
    const selectors = buildGarageSelectors(this.garageModel(), this.garageHandlers());
    this.garageCarGrid = selectors.carGrid;
    this.garageTrackGrid = selectors.trackGrid;
    this.garageCarCount = selectors.carCount;
    this.garageTrackCount = selectors.trackCount;
    this.garageCarHeading = selectors.carHeading;
    this.garageTrackHeading = selectors.trackHeading;
    this.refreshGarageLists();
    const trackMeta = el("div", "track-meta");
    trackMeta.dataset.role = "track-meta";
    if (selectedTrack) {
      trackMeta.append(
        el("strong", "", selectedTrack.name),
        el("p", "", `${selectedTrack.country} · ${selectedTrack.seriesLabel} · ${selectedTrack.layoutLabel}`),
        el("p", "", `${formatTrackLength(selectedTrack.lengthM)} · ${selectedTrack.surfaceLabel}`),
        el("p", "note", selectedTrack.attribution),
        el("p", "note", `${selectedTrack.accuracyNote} · not labeled accurate`),
      );
    }
    const mini = el("canvas", "garage-minimap");
    mini.width = 360;
    mini.height = 180;
    try {
      drawTrackMinimap(mini, loadTrack(this.selection.trackId));
    } catch {
      void preloadPackTrack(this.selection.trackId).then(() => this.render());
    }
    const layout = el("div", "garage-layout");
    const pick = el("div", "garage-pick");
    pick.append(selectors.carsSection, selectors.tracksSection);
    const detail = el("aside", "garage-detail");
    const setup = this.selection.carSetup ?? defaultCarSetup(getVehiclePreset(this.selection.carId), this.selection.compound);
    detail.append(
      previewWrap,
      specs,
      trackMeta,
      mini,
      buildSetupPanel(this.selection.carId, setup, {
        onChange: (next) => this.handlers.onSetupChange(next),
      }),
      button("ไปตั้งค่าการแข่ง", "dm-btn primary", this.handlers.onOpenSetup),
    );
    layout.append(pick, detail);
    panel.append(head, summary, layout);
    queueMicrotask(() => {
      this.preview = new CarPreview(canvas);
      this.preview.setCar(this.selection.carId);
      this.preview.resize();
      this.preview.start();
    });
    return panel;
  }

  private setupScreen(): HTMLElement {
    const panel = el("section", "screen setup-screen");
    panel.dataset.screen = "setup";
    panel.append(el("h1", "", "ตั้งค่าการแข่ง · RACE SETUP"));
    const setupTrackFilter = this.setupTrackFilter();
    const setupCarFilter = this.setupCarFilter();
    const setupTracks = filterTracks(
      listGarageTracks(),
      setupTrackFilter,
      new Set(this.favorites.tracks),
      this.recent.tracks,
    );
    const setupCars = filterCars(
      listGarageCars(),
      setupCarFilter,
      new Set(this.favorites.cars),
      this.recent.cars,
    );
    const selectedTrack = listGarageTracks().find((track) => track.id === this.selection.trackId);
    const selectedCar = listGarageCars().find((car) => car.id === this.selection.carId);
    const trackOptions = selectedTrack && !setupTracks.some((track) => track.id === selectedTrack.id)
      ? [...setupTracks, selectedTrack]
      : setupTracks;
    const carOptions = selectedCar && !setupCars.some((car) => car.id === selectedCar.id)
      ? [...setupCars, selectedCar]
      : setupCars;
    const trackCount = el("p", "garage-count", `${setupTracks.length} / ${listGarageTracks().length} tracks`);
    trackCount.dataset.role = "setup-track-count";
    trackCount.setAttribute("aria-live", "polite");
    const carCount = el("p", "garage-count", `${setupCars.length} / ${listGarageCars().length} cars`);
    carCount.dataset.role = "setup-car-count";
    carCount.setAttribute("aria-live", "polite");
    panel.append(
      this.searchField("Find track", this.trackFilter.query, "setup-track-search", (query) => {
        this.trackFilter = { ...this.trackFilter, query };
        const matches = filterTracks(
          listGarageTracks(),
          this.setupTrackFilter(),
          new Set(this.favorites.tracks),
          this.recent.tracks,
        );
        if (matches.length > 0 && !matches.some((track) => track.id === this.selection.trackId)) {
          this.selection.trackId = matches[0].id;
          void preloadPackTrack(this.selection.trackId);
        }
        this.setupFocusRole = "setup-track-search";
        this.render();
      }),
      pickChips(pickFromFilter(this.trackFilter), "setupTrackPick", (pick) => {
        this.trackFilter = { ...this.trackFilter, ...filterPatchFromPick(pick) };
        const matches = filterTracks(
          listGarageTracks(),
          this.setupTrackFilter(),
          new Set(this.favorites.tracks),
          this.recent.tracks,
        );
        if (matches.length > 0 && !matches.some((track) => track.id === this.selection.trackId)) {
          this.selection.trackId = matches[0].id;
          void preloadPackTrack(this.selection.trackId);
        }
        this.render();
      }),
      trackCount,
    );
    if (setupTracks.length === 0) {
      panel.append(el("p", "garage-empty", catalogEmptyMessage("tracks", setupTrackFilter, listGarageTracks().length)));
    }
    panel.append(
      this.selectField("Track", trackOptions.map((t) => [t.id, `${t.name} · ${t.country}`]), this.selection.trackId, (value) => {
        this.selection.trackId = value as TrackId;
        this.rememberPick("tracks", this.selection.trackId);
        void preloadPackTrack(this.selection.trackId);
      }),
      this.searchField("Find car", this.carFilter.query, "setup-car-search", (query) => {
        this.carFilter = { ...this.carFilter, query };
        const matches = filterCars(
          listGarageCars(),
          this.setupCarFilter(),
          new Set(this.favorites.cars),
          this.recent.cars,
        );
        if (matches.length > 0 && !matches.some((car) => car.id === this.selection.carId)) {
          this.selection.carId = matches[0].id;
        }
        this.setupFocusRole = "setup-car-search";
        this.render();
      }),
      pickChips(pickFromFilter(this.carFilter), "setupCarPick", (pick) => {
        this.carFilter = { ...this.carFilter, ...filterPatchFromPick(pick) };
        const matches = filterCars(
          listGarageCars(),
          this.setupCarFilter(),
          new Set(this.favorites.cars),
          this.recent.cars,
        );
        if (matches.length > 0 && !matches.some((car) => car.id === this.selection.carId)) {
          this.selection.carId = matches[0].id;
        }
        this.render();
      }),
      carCount,
    );
    if (setupCars.length === 0) {
      panel.append(el("p", "garage-empty", catalogEmptyMessage("cars", setupCarFilter, listGarageCars().length)));
    }
    panel.append(
      this.selectField("Car", carOptions.map((c) => [c.id, `${c.displayName} · ${c.carClass}`]), this.selection.carId, (value) => {
        this.selection.carId = value as SelectableCarId;
        this.rememberPick("cars", this.selection.carId);
      }),
      this.selectField("Session", [["practice", "Practice"], ["qualifying", "Qualifying"], ["race", "Race"], ["time_trial", "Time Trial"]], this.selection.sessionMode, (value) => {
        this.selection.sessionMode = value as SessionMode;
        this.render();
      }),
      this.selectField("Start", [["standing", "Standing"], ["rolling", "Rolling"]], this.selection.startType, (value) => {
        this.selection.startType = value as StartType;
      }),
      this.selectField("Race laps", ["1", "2", "3", "5", "8"].map((v) => [v, v]), String(this.selection.raceLaps), (value) => {
        this.selection.raceLaps = Number(value) || 3;
      }),
      this.selectField("AI cars", Array.from({ length: 16 }, (_, i) => [String(i), String(i)]), String(this.selection.sessionMode === "time_trial" ? 0 : this.selection.aiCount), (value) => {
        this.selection.aiCount = Math.max(0, Math.min(15, Number(value) || 0));
      }),
      this.selectField("AI difficulty", AI_DIFFICULTIES.map((d) => [d, d]), this.selection.aiDifficulty, (value) => {
        this.selection.aiDifficulty = value as AiDifficulty;
      }),
      this.selectField(
        "Player difficulty",
        PLAYER_DIFFICULTY_LEVELS.map((level) => [String(level), PLAYER_DIFFICULTY_LABELS[level]]),
        String(this.selection.playerDifficulty),
        (value) => {
          const level = Number(value) as PlayerDifficultyLevel;
          this.selection.playerDifficulty = level;
          this.selection.assists = assistsForDifficulty(level);
          const car = listVehiclePresets().find((entry) => entry.id === this.selection.carId);
          if (car?.nativeAbs && this.selection.assists.abs === "off") this.selection.assists.abs = "low";
          if (car?.nativeTc && this.selection.assists.tc === 0) this.selection.assists.tc = 2;
        },
      ),
      this.selectField("Weather", WEATHER_PRESETS.map((w) => [w, WEATHER_LABELS[w]]), this.selection.weather, (value) => {
        this.selection.weather = value as WeatherPreset;
        this.handlers.onSelectionChange(this.selection);
      }),
      this.selectField("Time of day", TIME_OF_DAY_PRESETS.map((t) => [t, `${TIME_OF_DAY_LABELS[t]} · ${TIME_OF_DAY_HOURS[t]} h`]), this.selection.timeOfDay, (value) => {
        this.selection.timeOfDay = value as TimeOfDayPreset;
        this.handlers.onSelectionChange(this.selection);
      }),
      this.selectField("Time scale", ["1", "5", "10", "30", "60"].map((v) => [v, `${v}×`]), String(this.selection.timeScale), (value) => {
        this.selection.timeScale = Number(value) || 30;
      }),
      this.selectField("Tyres", PLAYER_TIRE_COMPOUNDS.map((c) => [c, TIRE_COMPOUND_LABELS[c]]), this.selection.compound, (value) => {
        this.selection.compound = value as TireCompound;
        if (this.selection.carSetup) this.selection.carSetup = { ...this.selection.carSetup, compound: this.selection.compound, presetId: "custom" };
        this.handlers.onSelectionChange(this.selection);
      }),
      this.selectField("ABS", ABS_MODES.map((v) => [v, v]), this.selection.assists.abs, (value) => {
        this.selection.assists.abs = value as AbsMode;
      }),
      this.selectField("TC", TC_LEVELS.map((v) => [String(v), String(v)]), String(this.selection.assists.tc), (value) => {
        this.selection.assists.tc = Number(value) as TcLevel;
      }),
      this.selectField("Gearbox", GEARBOX_MODES.map((v) => [v, v]), this.selection.assists.gearbox, (value) => {
        this.selection.assists.gearbox = value as GearboxMode;
      }),
    );
    const assistRow = el("div", "assist-row");
    assistRow.dataset.role = "assist-toggles";
    const assistBtn = (label: string, on: boolean, toggle: () => void) => {
      const b = button(`${label}: ${on ? "ON" : "OFF"}`, `dm-btn ${on ? "primary" : ""}`, () => {
        toggle();
        this.handlers.onAssistsChange(this.selection);
        this.render();
      });
      assistRow.appendChild(b);
    };
    assistBtn("ABS", this.selection.assists.abs !== "off", () => {
      this.selection.assists.abs = this.selection.assists.abs === "off" ? "low" : "off";
    });
    assistBtn("TC", this.selection.assists.tc > 0, () => {
      this.selection.assists.tc = this.selection.assists.tc > 0 ? 0 : 2;
    });
    assistBtn("ESP", this.selection.assists.esp, () => {
      this.selection.assists.esp = !this.selection.assists.esp;
      this.selection.assists.stability01 = this.selection.assists.esp ? 0.25 : 0;
    });
    assistBtn("Steer assist", this.selection.assists.steeringAssist, () => {
      this.selection.assists.steeringAssist = !this.selection.assists.steeringAssist;
    });
    assistBtn("Brake assist", this.selection.assists.brakingAssist, () => {
      this.selection.assists.brakingAssist = !this.selection.assists.brakingAssist;
    });
    assistBtn("Racing line", this.selection.racingLine, () => {
      this.selection.racingLine = !this.selection.racingLine;
    });
    assistBtn("Ghost", this.selection.ghostEnabled, () => {
      this.selection.ghostEnabled = !this.selection.ghostEnabled;
      this.handlers.onToggleGhost();
    });
    panel.append(assistRow);
    panel.append(
      buildSetupPanel(this.selection.carId, this.selection.carSetup ?? defaultCarSetup(getVehiclePreset(this.selection.carId), this.selection.compound), {
        onChange: (next) => this.handlers.onSetupChange(next),
      }),
    );
    panel.append(
      this.checkField("Dynamic weather", this.selection.dynamicWeather, (checked) => {
        this.selection.dynamicWeather = checked;
      }),
      this.checkField("Mix AI classes", this.selection.aiClassMix, (checked) => {
        this.selection.aiClassMix = checked;
      }),
      this.checkField("Auto pit limiter", this.selection.autoPitLimiter, (checked) => {
        this.selection.autoPitLimiter = checked;
      }),
      el("p", "note", "Pit lane geometry, AI pace, and session rules are estimated."),
      button("เริ่มการแข่ง", "dm-btn primary", () => this.handlers.onStartRace(this.selection)),
      button("กลับโรงรถ", "dm-btn", this.handlers.onOpenGarage),
    );
    return panel;
  }

  private settingsScreen(): HTMLElement {
    const panel = el("section", "screen settings-screen");
    panel.dataset.screen = "settings";
    panel.append(el("h1", "", "ตั้งค่า · SETTINGS"));
    panel.append(
      this.selectField("Quality", [["auto", "Auto"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]], this.settings.quality, (value) => {
        this.settings.quality = value as SettingsState["quality"];
        this.handlers.onSettingsChange(this.settings);
      }),
      (() => {
        const note = el("p", "note", "Auto steps High, Medium, and Low from frame time. A manual tier stays fixed. The race HUD shows the active tier.");
        note.dataset.role = "quality-note";
        return note;
      })(),
      this.selectField("Weather", WEATHER_PRESETS.map((w) => [w, WEATHER_LABELS[w]]), this.selection.weather, (value) => {
        this.selection.weather = value as WeatherPreset;
        this.handlers.onSelectionChange(this.selection);
      }),
      this.selectField("Time of day", TIME_OF_DAY_PRESETS.map((t) => [t, TIME_OF_DAY_LABELS[t]]), this.selection.timeOfDay, (value) => {
        this.selection.timeOfDay = value as TimeOfDayPreset;
        this.handlers.onSelectionChange(this.selection);
      }),
    );
    panel.append(
      this.rangeField("Master volume", this.settings.masterVolume, 0, 1, 0.05, (value) => {
        this.settings.masterVolume = value;
        this.handlers.onSettingsChange(this.settings);
      }),
      this.rangeField("Engine volume", this.settings.engineVolume, 0, 1, 0.05, (value) => {
        this.settings.engineVolume = value;
        this.handlers.onSettingsChange(this.settings);
      }),
      this.rangeField("SFX volume", this.settings.sfxVolume, 0, 1, 0.05, (value) => {
        this.settings.sfxVolume = value;
        this.handlers.onSettingsChange(this.settings);
      }),
      this.checkField("Mute audio", this.settings.muted, (checked) => {
        this.settings.muted = checked;
        this.handlers.onSettingsChange(this.settings);
      }),
    );
    const dead = this.rangeField("Gamepad deadzone", this.settings.gamepadDeadzone, 0, 0.3, 0.01, (value) => {
      this.settings.gamepadDeadzone = value;
      this.handlers.onSettingsChange(this.settings);
    });
    panel.append(
      dead,
      el("p", "note", "Keyboard: WASD/Arrows, Space, Q/Z or [/], E ERS, H lights, L pit limiter, C camera, M MFD, Esc/P pause"),
      button(this.root.dataset.fromRace === "1" ? "Resume" : "Back", "dm-btn primary", () => {
        if (this.root.dataset.fromRace === "1") this.handlers.onResume();
        else this.handlers.onQuitMenu();
      }),
    );
    return panel;
  }

  private pitScreen(): HTMLElement {
    const panel = el("section", "screen pit-screen");
    panel.dataset.screen = "pit";
    const request = this.pitRequest ?? {
      targetFuelL: 40,
      targetVePct: 100,
      compound: "slick" as TireCompound,
      resetWear: true,
      resetDamage: true,
    };
    panel.append(el("h1", "", "PIT STOP"), el("p", "note", "Service times, fuel flow, and VE recharge are estimated."));
    panel.append(
      this.rangeField("Target fuel (L)", request.targetFuelL, 0, 120, 1, (value) => {
        request.targetFuelL = value;
        this.pitRequest = request;
      }),
    );
    if (request.targetVePct != null) {
      panel.append(
        this.rangeField("Virtual Energy recharge (%)", request.targetVePct, 0, 100, 1, (value) => {
          request.targetVePct = value;
          this.pitRequest = request;
        }),
      );
    }
    panel.append(
      this.selectField("Tyre compound", PLAYER_TIRE_COMPOUNDS.map((c) => [c, TIRE_COMPOUND_LABELS[c]]), PLAYER_TIRE_COMPOUNDS.includes(request.compound) ? request.compound : "slick", (value) => {
        request.compound = value as TireCompound;
        this.pitRequest = request;
      }),
      this.checkField("Reset tyre wear", request.resetWear, (checked) => {
        request.resetWear = checked;
        this.pitRequest = request;
      }),
      this.checkField("Reset damage / wear", request.resetDamage, (checked) => {
        request.resetDamage = checked;
        this.pitRequest = request;
      }),
      button("Confirm strategy", "dm-btn primary", () => this.handlers.onConfirmPit(this.pitRequest ?? request)),
      button("Cancel", "dm-btn", this.handlers.onResume),
    );
    return panel;
  }

  private resultsScreen(): HTMLElement {
    const panel = el("section", "screen results-screen");
    panel.dataset.screen = "results";
    const payload = this.results;
    panel.append(el("h1", "", "ผลการแข่งขัน · RESULTS"));
    if (!payload) {
      panel.append(el("p", "", "No classification yet."));
    } else {
      panel.append(el("p", "note", `${payload.trackName} · ${payload.carName} · estimated classification`));
      const podium = el("div", "results-stats");
      payload.rows.slice(0, 3).forEach((row, index) => {
        podium.append(el("p", "", `P${index + 1} ${row.name} · ${row.classId}`));
      });
      panel.append(podium, el("h2", "", "Class winners"));
      for (const winner of classWinners(payload.rows)) {
        panel.append(el("p", "", `${winner.classId}: ${winner.name}`));
      }
      const table = el("div", "results-table");
      table.dataset.role = "results-table";
      for (const row of payload.rows) {
        table.append(
          el(
            "p",
            row.isPlayer ? "player" : "",
            `P${row.position} / C${row.classPosition} ${row.name} · laps ${row.finishedLaps} · best ${formatLapTime(row.bestLapTimeS)} · pen ${row.penaltyTimeS.toFixed(0)}s`,
          ),
        );
      }
      panel.append(table);
      if (payload.recordNotification) {
        const note = el("p", "pb-note", payload.recordNotification);
        note.dataset.role = "pb-notification";
        panel.append(note);
      }
      if (payload.personalBestS != null) {
        panel.append(el("p", "note", `Personal best ${formatLapTime(payload.personalBestS)} · Δ ${formatDeltaS(payload.deltaToPbS ?? null)}`));
      }
      if (payload.leaderboard && payload.leaderboard.length > 0) {
        panel.append(el("h2", "", "Local leaderboard"));
        for (const row of payload.leaderboard.slice(0, 5)) {
          panel.append(el("p", "", `${row.rank}. ${row.driverName} · ${formatLapTime(row.timeS)}`));
        }
      }
      if (payload.championship) {
        panel.append(el("h2", "", payload.championship.name));
        for (const row of payload.championship.standings) {
          panel.append(el("p", row.isPlayer ? "player" : "", `P${row.position} ${row.name} · ${row.points} pts`));
        }
      }
    }
    if (payload?.championship && !payload.championship.complete) {
      panel.append(button("Continue championship", "dm-btn primary", this.handlers.onContinueChampionship));
    }
    panel.append(
      button("Watch replay", "dm-btn", this.handlers.onOpenReplay),
      button("Export CSV", "dm-btn", this.handlers.onExportCsv),
      button("Race again", "dm-btn primary", this.handlers.onRaceAgain),
      button("Garage", "dm-btn", this.handlers.onBackGarage),
      button("Main menu", "dm-btn ghost", this.handlers.onQuitMenu),
    );
    return panel;
  }

  private championshipScreen(): HTMLElement {
    const panel = el("section", "screen championship-screen");
    panel.dataset.screen = "championship";
    panel.append(el("h1", "", "ชิงแชมป์ · CHAMPIONSHIP"));
    panel.append(el("p", "note", "Points, calendars, and AI names are estimated original rules."));
    const saved = this.championship.saved;
    if (saved) {
      const current = saved.rounds[saved.currentRoundIndex];
      const displayIndex =
        current?.status === "complete" && saved.status !== "complete"
          ? saved.currentRoundIndex + 1
          : saved.currentRoundIndex;
      panel.append(el("p", "", `${saved.name} · ${saved.status} · round ${Math.min(displayIndex + 1, saved.rounds.length)} / ${saved.rounds.length}`));
      panel.append(el("p", "note", `Next track: ${saved.rounds[displayIndex]?.trackId ?? "complete"}`));
      for (const row of saved.standings) {
        panel.append(el("p", row.isPlayer ? "player" : "", `P${row.position} ${row.name} · ${row.points} pts · wins ${row.wins}`));
      }
      if (saved.status !== "complete") {
        panel.append(button("แข่งรอบนี้  START ROUND", "dm-btn primary", this.handlers.onResumeChampionship));
      }
      panel.append(button("ล้างแชมเปียนชิพ  RESET", "dm-btn", this.handlers.onResetChampionship));
    }
    panel.append(
      this.selectField(
        "Preset",
        listChampionshipPresets().map((entry) => [entry.id, entry.name]),
        this.championship.preset,
        (value) => {
          this.championship.preset = value as ChampionshipPresetId;
        },
      ),
    );
    panel.append(el("p", "note", `Car ${this.selection.carId} · AI ${this.selection.aiCount > 0 ? this.selection.aiCount : 5} · custom uses the garage/setup track list below.`));
    panel.append(
      button("เพิ่มสนามที่เลือก  ADD CURRENT TRACK", "dm-btn", () => {
        if (!this.championship.customTrackIds.includes(this.selection.trackId)) {
          this.championship.customTrackIds = [...this.championship.customTrackIds, this.selection.trackId];
        }
        this.render();
      }),
    );
    if (this.championship.customTrackIds.length > 0) {
      panel.append(el("p", "", `Custom rounds: ${this.championship.customTrackIds.join(" → ")}`));
    }
    panel.append(
      button("เริ่มแชมเปียนชิพใหม่  START NEW", "dm-btn primary", () => {
        this.handlers.onStartChampionship(this.championship.preset, this.championship.customTrackIds);
      }),
      button("ล้างสถิติสนาม  RESET RECORDS", "dm-btn", this.handlers.onResetRecords),
      button("เมนูหลัก", "dm-btn ghost", this.handlers.onQuitMenu),
    );
    return panel;
  }

  private replayScreen(): HTMLElement {
    const panel = el("section", "screen replay-screen");
    panel.dataset.screen = "replay";
    const replay = this.replay;
    panel.append(el("h1", "", "WATCH REPLAY"));
    if (!replay) {
      panel.append(el("p", "", "No replay frames recorded."));
    } else {
      const timeNote = el("p", "note", `t ${replay.timeS.toFixed(2)} / ${replay.durationS.toFixed(2)} s · ${replay.telemetry ? "120 Hz input replay" : "pose capture"}`);
      timeNote.dataset.role = "replay-time";
      panel.append(timeNote);
      if (replay.checksum) {
        panel.append(el("p", "note", `Checksum ${replay.checksum}${replay.verified == null ? "" : replay.verified ? " · parity OK" : " · parity mismatch"}`));
      }
      const scrub = el("input");
      scrub.type = "range";
      scrub.min = "0";
      scrub.max = String(Math.max(0.1, replay.durationS));
      scrub.step = "0.01";
      scrub.value = String(replay.timeS);
      scrub.dataset.role = "replay-scrub";
      scrub.addEventListener("input", () => this.handlers.onReplayScrub(Number(scrub.value)));
      const telemetry = replay.telemetry;
      if (telemetry) {
        const readout = el("div", "replay-telemetry");
        readout.dataset.role = "replay-telemetry";
        const line = el("p", "", `Speed ${telemetry.speedKmh.toFixed(1)} km/h · RPM ${Math.round(telemetry.rpm)} · Gear ${telemetry.gear}`);
        line.dataset.role = "replay-telemetry-line";
        readout.append(line);
        const throttle = el("div", "replay-bar");
        throttle.append(el("span", "", "Throttle"), el("i"));
        const throttleFill = throttle.querySelector("i") as HTMLElement;
        throttleFill.dataset.role = "replay-throttle";
        throttleFill.style.transform = `scaleX(${Math.max(0, Math.min(1, telemetry.throttle))})`;
        const brake = el("div", "replay-bar brake");
        brake.append(el("span", "", "Brake"), el("i"));
        const brakeFill = brake.querySelector("i") as HTMLElement;
        brakeFill.dataset.role = "replay-brake";
        brakeFill.style.transform = `scaleX(${Math.max(0, Math.min(1, telemetry.brake))})`;
        readout.append(throttle, brake);
        panel.append(readout);
      }
      panel.append(
        button(replay.playing ? "Pause" : "Play", "dm-btn primary", this.handlers.onReplayPlayPause),
        scrub,
        this.selectField("Speed", REPLAY_SPEEDS.map((speed) => [String(speed), `${speed}x`]), String(replay.speed), (value) => {
          this.handlers.onReplaySpeed(Number(value) as ReplaySpeed);
        }),
        this.selectField(
          "Camera",
          REPLAY_VIEW_CAMERAS.map((mode) => [mode, replayCameraLabel(mode)]),
          REPLAY_VIEW_CAMERAS.includes(replay.camera as ReplayViewCamera) ? replay.camera : "chase",
          (value) => {
            this.handlers.onReplayCamera(value as ReplayViewCamera);
          },
        ),
        this.selectField("Focus car", replay.cars.map((car) => [car.id, car.name]), replay.focusCarId, (value) => {
          this.handlers.onReplayFocus(value);
        }),
      );
    }
    panel.append(button("Exit replay", "dm-btn", this.handlers.onExitReplay));
    return panel;
  }

  private searchField(label: string, value: string, role: string, onInput: (value: string) => void): HTMLElement {
    const wrap = el("label", "field");
    wrap.append(document.createTextNode(label));
    const input = el("input");
    input.type = "search";
    input.value = value;
    input.dataset.role = role;
    input.autocomplete = "off";
    input.setAttribute("aria-label", label);
    input.addEventListener("input", () => onInput(input.value));
    bindSearchKeys(input, onInput);
    wrap.appendChild(input);
    if (this.setupFocusRole === role) {
      queueMicrotask(() => {
        input.focus();
        const end = input.value.length;
        input.setSelectionRange(end, end);
        this.setupFocusRole = null;
      });
    }
    return wrap;
  }

  private selectField(label: string, options: string[][], value: string, onChange: (value: string) => void): HTMLElement {
    const wrap = el("label", "field");
    wrap.append(document.createTextNode(label));
    const select = el("select");
    select.dataset.field = label;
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

  private checkField(label: string, checked: boolean, onChange: (checked: boolean) => void): HTMLElement {
    const wrap = el("label", "check");
    const box = el("input");
    box.type = "checkbox";
    box.checked = checked;
    box.addEventListener("change", () => onChange(box.checked));
    wrap.append(box, document.createTextNode(` ${label}`));
    return wrap;
  }

  private rangeField(
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    onChange: (value: number) => void,
  ): HTMLElement {
    const wrap = el("label", "field");
    wrap.append(document.createTextNode(label));
    const slider = el("input");
    slider.type = "range";
    slider.min = String(min);
    slider.max = String(max);
    slider.step = String(step);
    slider.value = String(value);
    slider.dataset.field = label;
    slider.addEventListener("input", () => onChange(Number(slider.value)));
    wrap.appendChild(slider);
    return wrap;
  }

  private fillSpecs(host: HTMLElement, car: VehicleParams): void {
    let perf = this.perfCache.get(car.id);
    if (!perf) {
      perf = samplePerformance(car, 12);
      this.perfCache.set(car.id, perf);
    }
    const rows: Array<[string, string]> = [
      ["Class", car.carClass],
      ["Drive", car.drivingSystemLabel],
      ["Layout", `${car.drivetrain.toUpperCase()} · ${car.engineLayout}`],
      ["Mass", `${Math.round(car.massKg)} kg`],
      ["Power", `${Math.round(car.powerKw)} kW`],
      ["Hybrid", car.hybridEnabled ? "ERS estimated" : "none"],
      ["0–100", `${perf.accelTo100S.toFixed(2)} s`],
      ["Provenance", car.parameterStatus],
    ];
    for (const [dt, dd] of rows) {
      const row = el("div");
      row.append(el("dt", "", dt), el("dd", "", dd));
      host.appendChild(row);
    }
  }
}
