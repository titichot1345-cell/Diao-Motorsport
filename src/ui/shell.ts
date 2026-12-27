import { listTracks, loadTrack, type TrackId } from "../track/catalog";
import { listVehiclePresets, type SelectableCarId, type VehicleParams } from "../physics/params";
import { samplePerformance } from "../physics/performance";
import {
  TIME_OF_DAY_HOURS,
  TIME_OF_DAY_PRESETS,
  WEATHER_PRESETS,
  type TimeOfDayPreset,
  type WeatherPreset,
} from "../physics/environment";
import { TIRE_COMPOUNDS, type TireCompound } from "../physics/tires";
import { ABS_MODES, GEARBOX_MODES, TC_LEVELS, type AbsMode, type GearboxMode, type TcLevel } from "../physics/assists";
import { formatLapTime, type RaceState } from "../race/session";
import { CarPreview } from "./carPreview";
import { drawTrackMinimap } from "./minimap";
import { button, el } from "./dom";
import { DEFAULT_SETTINGS, type ScreenId, type SessionSelection, type SettingsState } from "./session";
import type { UiClassGroup } from "../physics/params";

const CLASS_FILTERS: Array<{ id: "all" | UiClassGroup; label: string }> = [
  { id: "all", label: "All 12" },
  { id: "hypercar", label: "Hypercar" },
  { id: "lmp2", label: "LMP2" },
  { id: "lmgt3", label: "LMGT3" },
  { id: "formula", label: "Formula" },
  { id: "heritage", label: "Heritage" },
];

export interface ShellHandlers {
  onQuickRace: () => void;
  onOpenGarage: () => void;
  onOpenSetup: () => void;
  onOpenSettings: () => void;
  onStartRace: (selection: SessionSelection) => void;
  onResume: () => void;
  onRestart: () => void;
  onQuitMenu: () => void;
  onBackGarage: () => void;
  onRaceAgain: () => void;
  onSelectionChange: (selection: SessionSelection) => void;
  onSettingsChange: (settings: SettingsState) => void;
  onAssistsChange: (selection: SessionSelection) => void;
}

export class UiShell {
  readonly root: HTMLElement;
  screen: ScreenId = "menu";
  selection: SessionSelection;
  settings: SettingsState = { ...DEFAULT_SETTINGS };
  private classFilter: "all" | UiClassGroup = "all";
  private preview: CarPreview | null = null;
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

  showResults(race: RaceState, trackName: string, carName: string): void {
    this.screen = "results";
    this.root.dataset.screen = "results";
    this.root.replaceChildren();
    const panel = el("section", "screen results-screen");
    panel.dataset.screen = "results";
    panel.append(el("h1", "", "ผลการแข่งขัน · RESULTS"), el("p", "note", `${trackName} · ${carName}`));
    const stats = el("div", "results-stats");
    stats.append(
      el("p", "", `Laps ${race.finishedLaps}`),
      el("p", "", `Best ${formatLapTime(race.bestLapTimeS)}`),
      el("p", "", `Last ${formatLapTime(race.lastLapTimeS)}`),
    );
    panel.append(
      stats,
      button("Race again", "dm-btn primary", this.handlers.onRaceAgain),
      button("Garage", "dm-btn", this.handlers.onBackGarage),
      button("Main menu", "dm-btn ghost", this.handlers.onQuitMenu),
    );
    this.root.appendChild(panel);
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
    if (this.screen === "results") this.root.appendChild(this.resultsPlaceholder());
  }

  private menuScreen(): HTMLElement {
    const panel = el("section", "screen menu-screen");
    panel.dataset.screen = "menu";
    panel.append(el("p", "eyebrow", "DIAO MOTORSPORT"), el("h1", "display", "DIAO MOTORSPORT"), el("p", "note", "ENDURANCE · ORIGINAL CARS"));
    const list = el("div", "menu-list");
    list.append(
      button("แข่งด่วน  QUICK RACE", "dm-btn primary", this.handlers.onQuickRace),
      button("โรงรถ  GARAGE", "dm-btn", this.handlers.onOpenGarage),
      button("ตั้งค่าการแข่ง  RACE SETUP", "dm-btn", this.handlers.onOpenSetup),
      button("ตั้งค่า  SETTINGS", "dm-btn", this.handlers.onOpenSettings),
    );
    panel.append(list, el("p", "footer-credit", "ข้อมูลสนาม © OpenStreetMap contributors · ODbL 1.0"));
    return panel;
  }

  private garageScreen(): HTMLElement {
    const panel = el("section", "screen garage-screen");
    panel.dataset.screen = "garage";
    const head = el("header", "screen-head");
    head.append(button("กลับ", "dm-btn ghost", this.handlers.onQuitMenu), el("h1", "", "โรงรถ · GARAGE"));
    const filters = el("div", "class-chips");
    for (const filter of CLASS_FILTERS) {
      const chip = button(filter.label, `class-chip ${this.classFilter === filter.id ? "selected" : ""}`, () => {
        this.classFilter = filter.id;
        this.render();
      });
      chip.dataset.class = filter.id;
      filters.appendChild(chip);
    }
    const grid = el("div", "car-grid");
    grid.dataset.role = "car-grid";
    const cars = listVehiclePresets().filter((car) => this.classFilter === "all" || car.uiClass === this.classFilter);
    grid.dataset.count = String(listVehiclePresets().length);
    for (const car of cars) {
      const card = button("", `car-card class-${car.uiClass} ${car.id === this.selection.carId ? "selected" : ""}`, () => {
        this.selection.carId = car.id;
        this.handlers.onSelectionChange(this.selection);
        this.render();
      });
      card.dataset.carId = car.id;
      card.append(el("strong", "", car.displayName), el("span", "", car.carClass), el("span", "", `${car.massKg} kg · ${car.powerKw} kW`));
      grid.appendChild(card);
    }
    const previewWrap = el("div", "preview-wrap");
    const canvas = el("canvas", "garage-car");
    canvas.dataset.role = "car-preview";
    previewWrap.appendChild(canvas);
    const specs = el("dl", "garage-specs");
    this.fillSpecs(specs, listVehiclePresets().find((car) => car.id === this.selection.carId) as VehicleParams);
    const tracks = el("div", "track-row");
    for (const track of listTracks()) {
      const card = button(track.name, `track-chip ${track.id === this.selection.trackId ? "selected" : ""}`, () => {
        this.selection.trackId = track.id;
        this.handlers.onSelectionChange(this.selection);
        this.render();
      });
      tracks.appendChild(card);
    }
    const mini = el("canvas", "garage-minimap");
    mini.width = 360;
    mini.height = 180;
    drawTrackMinimap(mini, loadTrack(this.selection.trackId));
    panel.append(
      head,
      filters,
      grid,
      previewWrap,
      specs,
      tracks,
      mini,
      button("ไปตั้งค่าการแข่ง", "dm-btn primary", this.handlers.onOpenSetup),
    );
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
    panel.append(
      this.selectField("Track", listTracks().map((t) => [t.id, t.name]), this.selection.trackId, (value) => {
        this.selection.trackId = value as TrackId;
      }),
      this.selectField("Car", listVehiclePresets().map((c) => [c.id, c.displayName]), this.selection.carId, (value) => {
        this.selection.carId = value as SelectableCarId;
      }),
      this.selectField("Weather", WEATHER_PRESETS.map((w) => [w, w]), this.selection.weather, (value) => {
        this.selection.weather = value as WeatherPreset;
      }),
      this.selectField("Time of day", TIME_OF_DAY_PRESETS.map((t) => [t, `${t} · ${TIME_OF_DAY_HOURS[t]} h`]), this.selection.timeOfDay, (value) => {
        this.selection.timeOfDay = value as TimeOfDayPreset;
      }),
      this.selectField("Time scale", ["1", "5", "10", "30", "60"].map((v) => [v, `${v}×`]), String(this.selection.timeScale), (value) => {
        this.selection.timeScale = Number(value) || 30;
      }),
      this.selectField("Tyres", TIRE_COMPOUNDS.map((c) => [c, c]), this.selection.compound, (value) => {
        this.selection.compound = value as TireCompound;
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
    const dyn = el("label", "check");
    const box = el("input");
    box.type = "checkbox";
    box.checked = this.selection.dynamicWeather;
    box.addEventListener("change", () => {
      this.selection.dynamicWeather = box.checked;
    });
    dyn.append(box, document.createTextNode(" Dynamic weather"));
    panel.append(
      dyn,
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
      this.selectField("Quality", [["low", "Low"], ["auto", "Auto"], ["high", "High"]], this.settings.quality, (value) => {
        this.settings.quality = value as SettingsState["quality"];
        this.handlers.onSettingsChange(this.settings);
      }),
      this.selectField("ABS", ABS_MODES.map((v) => [v, v]), this.selection.assists.abs, (value) => {
        this.selection.assists.abs = value as AbsMode;
        this.handlers.onAssistsChange(this.selection);
      }),
      this.selectField("TC", TC_LEVELS.map((v) => [String(v), String(v)]), String(this.selection.assists.tc), (value) => {
        this.selection.assists.tc = Number(value) as TcLevel;
        this.handlers.onAssistsChange(this.selection);
      }),
      this.selectField("Gearbox", GEARBOX_MODES.map((v) => [v, v]), this.selection.assists.gearbox, (value) => {
        this.selection.assists.gearbox = value as GearboxMode;
        this.handlers.onAssistsChange(this.selection);
      }),
    );
    const stab = el("label", "", "Stability");
    const slider = el("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = "1";
    slider.step = "0.05";
    slider.value = String(this.selection.assists.stability01);
    slider.addEventListener("input", () => {
      this.selection.assists.stability01 = Number(slider.value);
      this.handlers.onAssistsChange(this.selection);
    });
    stab.appendChild(slider);
    const dead = el("label", "", "Gamepad deadzone");
    const dz = el("input");
    dz.type = "range";
    dz.min = "0";
    dz.max = "0.3";
    dz.step = "0.01";
    dz.value = String(this.settings.gamepadDeadzone);
    dz.addEventListener("input", () => {
      this.settings.gamepadDeadzone = Number(dz.value);
      this.handlers.onSettingsChange(this.settings);
    });
    dead.appendChild(dz);
    panel.append(
      stab,
      dead,
      el("p", "note", "Keyboard: WASD/Arrows, Space, Q/Z or [/], E ERS, H lights, C camera, M MFD, Esc/P pause"),
      button(this.screen === "settings" && this.root.dataset.fromRace === "1" ? "Resume" : "Back", "dm-btn primary", () => {
        if (this.root.dataset.fromRace === "1") this.handlers.onResume();
        else this.handlers.onQuitMenu();
      }),
    );
    return panel;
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
      button("ตั้งค่า SETTINGS", "dm-btn", () => this.setScreen("settings")),
      button("โรงรถ GARAGE", "dm-btn", this.handlers.onBackGarage),
      button("เมนูหลัก QUIT", "dm-btn ghost", this.handlers.onQuitMenu),
    );
    this.root.appendChild(panel);
  }

  private pitScreen(): HTMLElement {
    const panel = el("section", "screen pit-screen");
    panel.dataset.screen = "pit";
    panel.append(
      el("h1", "", "PIT STOP"),
      el("p", "", "Fuel / tyres / repair strategy uses estimated service times."),
      button("Confirm strategy", "dm-btn primary", this.handlers.onResume),
      button("Cancel", "dm-btn", this.handlers.onResume),
    );
    return panel;
  }

  private resultsPlaceholder(): HTMLElement {
    const panel = el("section", "screen results-screen");
    panel.append(el("h1", "", "RESULTS"));
    return panel;
  }

  private selectField(label: string, options: string[][], value: string, onChange: (value: string) => void): HTMLElement {
    const wrap = el("label", "field");
    wrap.append(document.createTextNode(label));
    const select = el("select");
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

  private fillSpecs(host: HTMLElement, car: VehicleParams): void {
    let perf = this.perfCache.get(car.id);
    if (!perf) {
      perf = samplePerformance(car, 12);
      this.perfCache.set(car.id, perf);
    }
    const rows: Array<[string, string]> = [
      ["Class", car.carClass],
      ["Mass", `${car.massKg} kg`],
      ["Power", `${car.powerKw} kW`],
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
