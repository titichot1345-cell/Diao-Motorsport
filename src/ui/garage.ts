import { listTracks, loadTrack, type TrackId } from "../track/catalog";
import { listVehiclePresets, type SelectableCarId, type VehicleParams } from "../physics/params";
import { samplePerformance } from "../physics/performance";
import { CarPreview } from "./carPreview";
import { drawTrackMinimap } from "./minimap";

export interface GarageSelection {
  trackId: TrackId;
  carId: SelectableCarId;
}

export class Garage {
  readonly root: HTMLElement;
  private trackId: TrackId;
  private carId: SelectableCarId;
  private readonly preview: CarPreview;
  private readonly onStart: (selection: GarageSelection) => void;
  private readonly perfCache = new Map<SelectableCarId, ReturnType<typeof samplePerformance>>();
  private openState = true;

  constructor(host: HTMLElement, initial: GarageSelection, onStart: (selection: GarageSelection) => void) {
    this.trackId = initial.trackId;
    this.carId = initial.carId;
    this.onStart = onStart;
    this.root = document.createElement("div");
    this.root.className = "garage";
    this.root.innerHTML = `
      <div class="garage-panel" role="dialog" aria-labelledby="garage-title">
        <header class="garage-head">
          <div>
            <p class="eyebrow">Diao-Motorsport · Phase 2</p>
            <h2 id="garage-title">Garage / Race Setup</h2>
            <p class="note">Estimated layouts and vehicle numbers. Nothing here is labelled surveyed or accurate.</p>
          </div>
          <button type="button" class="garage-close" data-act="close">Close</button>
        </header>
        <div class="garage-grid">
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
          <p>Esc or G toggles this overlay. Start switches track and car immediately.</p>
          <button type="button" class="garage-start" data-act="start">Start / Switch</button>
        </footer>
      </div>
    `;
    host.appendChild(this.root);
    const previewCanvas = this.must<HTMLCanvasElement>("[data-role=car-preview]");
    this.preview = new CarPreview(previewCanvas);
    this.root.querySelector("[data-act=start]")?.addEventListener("click", () => this.confirm());
    this.root.querySelector("[data-act=close]")?.addEventListener("click", () => this.hide());
    this.renderLists();
    this.refreshDetails();
    this.show();
  }

  get selection(): GarageSelection {
    return { trackId: this.trackId, carId: this.carId };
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
