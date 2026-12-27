import { formatLapTime, type RaceState } from "../race/session";
import type { VehicleReadout } from "../physics/types";
import type { SurfaceKind } from "../track/types";

export type CameraMode = "chase" | "hood" | "overhead";

export interface HudModel {
  readout: VehicleReadout;
  race: RaceState;
  camera: CameraMode;
  budgetExceeded: boolean;
  trackName: string;
  carName: string;
  redlineRpm: number;
}

const CAMERA_LABEL: Record<CameraMode, string> = {
  chase: "Chase",
  hood: "Hood",
  overhead: "Overhead",
};

function surfaceLabel(surface: SurfaceKind): string {
  switch (surface) {
    case "asphalt":
      return "ASPHALT";
    case "kerb":
      return "KERB";
    case "grass":
      return "OFF TRACK";
    case "barrier":
      return "BARRIER";
  }
}

export class Hud {
  private readonly root: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly carEl: HTMLElement;
  private readonly speedEl: HTMLElement;
  private readonly gearEl: HTMLElement;
  private readonly rpmFill: HTMLElement;
  private readonly rpmText: HTMLElement;
  private readonly lapEl: HTMLElement;
  private readonly currentEl: HTMLElement;
  private readonly bestEl: HTMLElement;
  private readonly lastEl: HTMLElement;
  private readonly surfaceEl: HTMLElement;
  private readonly lapStatusEl: HTMLElement;
  private readonly cameraEl: HTMLElement;
  private readonly warnEl: HTMLElement;

  constructor(
    host: HTMLElement,
    onReset: () => void,
    onCamera: () => void,
    onGarage: () => void,
  ) {
    this.root = document.createElement("div");
    this.root.className = "hud";
    this.root.innerHTML = `
      <header class="hud-top">
        <div>
          <p class="eyebrow">Diao-Motorsport · Phase 2</p>
          <h1 data-role="track">Clayridge Training Circuit</h1>
          <p class="note" data-role="car">Diao F4 Open · estimated layouts and vehicles</p>
        </div>
        <div class="hud-actions">
          <button type="button" data-act="garage">Garage <kbd>G</kbd></button>
          <button type="button" data-act="camera">Camera <kbd>C</kbd></button>
          <button type="button" data-act="reset">Reset <kbd>R</kbd></button>
        </div>
      </header>
      <section class="hud-cluster">
        <div class="metric speed">
          <span class="label">Speed</span>
          <strong data-role="speed">0</strong>
          <span class="unit">km/h</span>
        </div>
        <div class="metric">
          <span class="label">Gear</span>
          <strong data-role="gear">1</strong>
        </div>
        <div class="metric rpm">
          <span class="label">RPM</span>
          <div class="rpm-bar"><i data-role="rpm-fill"></i></div>
          <span data-role="rpm-text">1800</span>
        </div>
      </section>
      <section class="hud-race">
        <div><span class="label">Lap</span><strong data-role="lap">1</strong></div>
        <div><span class="label">Current</span><strong data-role="current">0:00.000</strong></div>
        <div><span class="label">Last</span><strong data-role="last">--:--.---</strong></div>
        <div><span class="label">Best</span><strong data-role="best">--:--.---</strong></div>
        <div class="surface" data-role="surface">ASPHALT</div>
        <div class="lap-status" data-role="lap-status" hidden>INVALID LAP</div>
      </section>
      <footer class="hud-foot">
        <p>WASD / Arrows drive · Space handbrake · R reset · C camera · G / Esc garage</p>
        <p data-role="camera">Chase cam</p>
        <p class="warn" data-role="warn" hidden>Simulation budget exceeded — extra ticks dropped</p>
      </footer>
    `;
    host.appendChild(this.root);
    this.titleEl = this.must("[data-role=track]");
    this.carEl = this.must("[data-role=car]");
    this.speedEl = this.must("[data-role=speed]");
    this.gearEl = this.must("[data-role=gear]");
    this.rpmFill = this.must("[data-role=rpm-fill]");
    this.rpmText = this.must("[data-role=rpm-text]");
    this.lapEl = this.must("[data-role=lap]");
    this.currentEl = this.must("[data-role=current]");
    this.bestEl = this.must("[data-role=best]");
    this.lastEl = this.must("[data-role=last]");
    this.surfaceEl = this.must("[data-role=surface]");
    this.lapStatusEl = this.must("[data-role=lap-status]");
    this.cameraEl = this.must("[data-role=camera]");
    this.warnEl = this.must("[data-role=warn]");
    this.root.querySelector("[data-act=reset]")?.addEventListener("click", onReset);
    this.root.querySelector("[data-act=camera]")?.addEventListener("click", onCamera);
    this.root.querySelector("[data-act=garage]")?.addEventListener("click", onGarage);
  }

  private must(selector: string): HTMLElement {
    const el = this.root.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(`HUD missing ${selector}`);
    return el;
  }

  update(model: HudModel): void {
    this.titleEl.textContent = model.trackName;
    this.carEl.textContent = `${model.carName} · estimated layout · not a surveyed track`;
    this.speedEl.textContent = Math.round(model.readout.speedKmh).toString();
    this.gearEl.textContent = String(model.readout.gear);
    const rpmRatio = Math.min(1, model.readout.rpm / Math.max(1, model.redlineRpm));
    this.rpmFill.style.width = `${Math.round(rpmRatio * 100)}%`;
    this.rpmText.textContent = Math.round(model.readout.rpm).toString();
    this.lapEl.textContent = String(model.race.lap);
    this.currentEl.textContent = formatLapTime(model.race.currentLapTimeS);
    this.lastEl.textContent = formatLapTime(model.race.lastLapTimeS);
    this.bestEl.textContent = formatLapTime(model.race.bestLapTimeS);
    this.surfaceEl.textContent = surfaceLabel(model.readout.surface);
    this.surfaceEl.dataset.surface = model.readout.surface;
    this.lapStatusEl.hidden = model.race.lapValid;
    this.lapStatusEl.textContent = model.race.lapValid ? "LAP VALID" : "INVALID LAP";
    this.cameraEl.textContent = `${CAMERA_LABEL[model.camera]} cam`;
    this.warnEl.hidden = !model.budgetExceeded;
  }
}
