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
import { CarPreview } from "./carPreview";
import { drawTrackMinimap } from "./minimap";

export interface GarageSelection {
  trackId: TrackId;
  carId: SelectableCarId;
  weather: WeatherPreset;
  timeOfDay: TimeOfDayPreset;
  timeScale: number;
  compound: TireCompound;
  dynamicWeather: boolean;
}

export class Garage {
  readonly root: HTMLElement;
  private trackId: TrackId;
  private carId: SelectableCarId;
  private weather: WeatherPreset;
  private timeOfDay: TimeOfDayPreset;
  private timeScale: number;
  private compound: TireCompound;
  private dynamicWeather: boolean;
  private readonly preview: CarPreview;
  private readonly onStart: (selection: GarageSelection) => void;
  private readonly perfCache = new Map<SelectableCarId, ReturnType<typeof samplePerformance>>();
  private openState = true;

  constructor(host: HTMLElement, initial: GarageSelection, onStart: (selection: GarageSelection) => void) {
    this.trackId = initial.trackId;
    this.carId = initial.carId;
    this.weather = initial.weather;
    this.timeOfDay = initial.timeOfDay;
    this.timeScale = initial.timeScale;
    this.compound = initial.compound;
    this.dynamicWeather = initial.dynamicWeather;
    this.onStart = onStart;
    this.root = document.createElement("div");
    this.root.className = "garage";
    this.root.innerHTML = `
      <div class="garage-panel" role="dialog" aria-labelledby="garage-title">
        <header class="garage-head">
          <div>
            <p class="eyebrow">Diao-Motorsport · Phase 3</p>
            <h2 id="garage-title">Garage / Race Setup</h2>
            <p class="note">Estimated layouts, vehicles, tyres, weather, and energy numbers. Nothing here is labelled surveyed or accurate.</p>
          </div>
          <button type="button" class="garage-close" data-act="close">Close</button>
        </header>
        <div class="garage-grid">
          <section class="garage-setup">
            <h3>Session setup</h3>
            <label>Weather
              <select data-role="weather"></select>
            </label>
            <label>Time of day
              <select data-role="tod"></select>
            </label>
            <label>Time scale
              <select data-role="timescale">
                <option value="1">1× real time</option>
                <option value="12">12×</option>
                <option value="30">30×</option>
                <option value="60">60×</option>
                <option value="240">240×</option>
              </select>
            </label>
            <label>Starting tyres
              <select data-role="compound"></select>
            </label>
            <label class="garage-check"><input type="checkbox" data-role="dynamic-weather" /> Dynamic weather progression</label>
            <p class="garage-meta">Weather, RealRoad water/rubber, Virtual Energy, and ERS values are estimated.</p>
          </section>
          <section>
            <h3>Circuits</h3>
            <div class="garage-list" data-role="tracks"></div>
          </section>
          <section>
            <h3>Track preview</h3>
            <canvas class="garage-minimap" data-role="minimap" width="360" height="220"></canvas>
            <p class="garage-meta" data-role="track-meta"></p>
          </section>
          <section>
            <h3>Cars / classes</h3>
            <div class="garage-list" data-role="cars"></div>
          </section>
          <section>
            <h3>Car preview</h3>
            <canvas class="garage-car" data-role="car-preview"></canvas>
            <dl class="garage-specs" data-role="car-specs"></dl>
          </section>
        </div>
        <footer class="garage-foot">
          <p>Esc or G toggles this overlay. Start switches track, car, weather, time, and tyres immediately.</p>
          <button type="button" class="garage-start" data-act="start">Start / Switch</button>
        </footer>
      </div>
    `;
    host.appendChild(this.root);
    const previewCanvas = this.must<HTMLCanvasElement>("[data-role=car-preview]");
    this.preview = new CarPreview(previewCanvas);
    this.root.querySelector("[data-act=start]")?.addEventListener("click", () => this.confirm());
    this.root.querySelector("[data-act=close]")?.addEventListener("click", () => this.hide());
    this.fillSetupControls();
    this.renderLists();
    this.refreshDetails();
    this.show();
  }

  get selection(): GarageSelection {
    return {
      trackId: this.trackId,
      carId: this.carId,
      weather: this.weather,
      timeOfDay: this.timeOfDay,
      timeScale: this.timeScale,
      compound: this.compound,
      dynamicWeather: this.dynamicWeather,
    };
  }

  get open(): boolean {
    return this.openState;
  }

  show(): void {
    this.openState = true;
    this.root.hidden = false;
    this.preview.resize();
    this.preview.start();
    this.refreshDetails();
  }

  hide(): void {
    this.openState = false;
    this.root.hidden = true;
    this.preview.stop();
  }

  toggle(): void {
    if (this.openState) this.hide();
    else this.show();
  }

  private confirm(): void {
    this.onStart(this.selection);
    this.hide();
  }

  private fillSetupControls(): void {
    const weather = this.must<HTMLSelectElement>("[data-role=weather]");
    weather.replaceChildren();
    for (const preset of WEATHER_PRESETS) {
      const option = document.createElement("option");
      option.value = preset;
      option.textContent = preset;
      weather.appendChild(option);
    }
    weather.value = this.weather;
    weather.addEventListener("change", () => {
      this.weather = weather.value as WeatherPreset;
    });

    const tod = this.must<HTMLSelectElement>("[data-role=tod]");
    tod.replaceChildren();
    for (const preset of TIME_OF_DAY_PRESETS) {
      const option = document.createElement("option");
      option.value = preset;
      option.textContent = `${preset} · ${TIME_OF_DAY_HOURS[preset].toFixed(2)} h`;
      tod.appendChild(option);
    }
    tod.value = this.timeOfDay;
    tod.addEventListener("change", () => {
      this.timeOfDay = tod.value as TimeOfDayPreset;
    });

    const scale = this.must<HTMLSelectElement>("[data-role=timescale]");
    scale.value = String(this.timeScale);
    scale.addEventListener("change", () => {
      this.timeScale = Number(scale.value) || 30;
    });

    const compound = this.must<HTMLSelectElement>("[data-role=compound]");
    compound.replaceChildren();
    for (const entry of TIRE_COMPOUNDS) {
      const option = document.createElement("option");
      option.value = entry;
      option.textContent = entry;
      compound.appendChild(option);
    }
    compound.value = this.compound;
    compound.addEventListener("change", () => {
      this.compound = compound.value as TireCompound;
    });

    const dynamic = this.must<HTMLInputElement>("[data-role=dynamic-weather]");
    dynamic.checked = this.dynamicWeather;
    dynamic.addEventListener("change", () => {
      this.dynamicWeather = dynamic.checked;
    });
  }

  private renderLists(): void {
    const tracksHost = this.must("[data-role=tracks]");
    tracksHost.replaceChildren();
    for (const track of listTracks()) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "garage-card";
      button.dataset.id = track.id;
      button.innerHTML = `<strong>${track.name}</strong><span>${track.country}</span><span>${Math.round(track.lengthM)} m</span>`;
      button.addEventListener("click", () => {
        this.trackId = track.id;
        this.refreshDetails();
      });
      tracksHost.appendChild(button);
    }

    const carsHost = this.must("[data-role=cars]");
    carsHost.replaceChildren();
    for (const car of listVehiclePresets()) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "garage-card";
      button.dataset.id = car.id;
      button.innerHTML = `<strong>${car.displayName}</strong><span>${car.carClass}</span><span>${car.massKg} kg · ${car.powerKw} kW</span>`;
      button.addEventListener("click", () => {
        this.carId = car.id;
        this.refreshDetails();
      });
      carsHost.appendChild(button);
    }
  }

  private refreshDetails(): void {
    for (const button of this.root.querySelectorAll<HTMLButtonElement>(".garage-card")) {
      const selected = button.dataset.id === this.trackId || button.dataset.id === this.carId;
      button.classList.toggle("selected", selected);
    }
    const track = loadTrack(this.trackId);
    const minimap = this.must<HTMLCanvasElement>("[data-role=minimap]");
    drawTrackMinimap(minimap, track);
    this.must("[data-role=track-meta]").textContent =
      `${track.name} · ${track.country} · ${Math.round(track.lengthM)} m · ${track.geometryStatus} · ${track.accuracyNote} · ${track.attribution}`;

    const car = listVehiclePresets().find((entry) => entry.id === this.carId) as VehicleParams;
    this.preview.setCar(car.visualId);
    let perf = this.perfCache.get(car.id);
    if (!perf) {
      perf = samplePerformance(car, 12);
      this.perfCache.set(car.id, perf);
    }
    this.must("[data-role=car-specs]").innerHTML = `
      <div><dt>Mass</dt><dd>${car.massKg} kg</dd></div>
      <div><dt>Power</dt><dd>${car.powerKw} kW</dd></div>
      <div><dt>Torque</dt><dd>${car.peakEngineTorqueNm} N·m</dd></div>
      <div><dt>Gears</dt><dd>${car.gearRatios.length}</dd></div>
      <div><dt>Grip</dt><dd>${car.tireGrip.toFixed(2)}</dd></div>
      <div><dt>Fuel</dt><dd>${car.fuelCapacityL} L</dd></div>
      <div><dt>Hybrid</dt><dd>${car.hybridEnabled ? "ERS estimated" : "none"}</dd></div>
      <div><dt>Virtual Energy</dt><dd>${car.virtualEnergyEnabled ? `${Math.round(car.virtualEnergyStintJ / 1_000_000)} MJ` : "n/a"}</dd></div>
      <div><dt>0–100</dt><dd>${perf.accelTo100S.toFixed(2)} s</dd></div>
      <div><dt>Top speed</dt><dd>${Math.round(perf.topSpeedKmh)} km/h</dd></div>
      <div class="span"><dt>Provenance</dt><dd>${car.parameterStatus}. ${car.notes}</dd></div>
    `;
  }

  private must<T extends HTMLElement = HTMLElement>(selector: string): T {
    const el = this.root.querySelector<T>(selector);
    if (!el) throw new Error(`Garage missing ${selector}`);
    return el;
  }
}
