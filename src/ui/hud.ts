import { formatLapTime, type RaceState } from "../race/session";
import type { VehicleReadout } from "../physics/types";
import type { SurfaceKind } from "../track/types";
import type { WeatherPreset } from "../physics/environment";
import { WHEEL_IDS } from "../physics/tires";
import type { AssistConfig } from "../physics/assists";
import type { CameraMode } from "../render/cameras";
import { MFD_PAGES, mfdPageLabel, type MfdPageIndex } from "./mfd";
import { el, setText } from "./dom";

export type { CameraMode };

export interface HudModel {
  readout: VehicleReadout;
  race: RaceState;
  camera: CameraMode;
  budgetExceeded: boolean;
  trackName: string;
  carName: string;
  redlineRpm: number;
  weather: WeatherPreset;
  waterDepthMm: number;
  rubber01: number;
  timeOfDayH: number;
  headlightsOn: boolean;
  hybridEnabled: boolean;
  assists: AssistConfig;
  mfdPage: MfdPageIndex;
  mfdVisible: boolean;
  gamepadConnected: boolean;
  lapTarget: number;
}

const CAMERA_LABEL: Record<CameraMode, string> = {
  cockpit: "Cockpit",
  hood: "Hood",
  bumper: "Bumper",
  chase: "Chase",
  tv: "Broadcast",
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

function formatHour(hour: number): string {
  const wrapped = ((hour % 24) + 24) % 24;
  const h = Math.floor(wrapped);
  const m = Math.floor((wrapped - h) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export class Hud {
  readonly root: HTMLElement;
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
  private readonly cameraEl: HTMLElement;
  private readonly warnEl: HTMLElement;
  private readonly mfdTitle: HTMLElement;
  private readonly mfdBody: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly leds: HTMLElement[] = [];

  constructor(
    host: HTMLElement,
    handlers: {
      onReset: () => void;
      onCamera: () => void;
      onPause: () => void;
      onErs: () => void;
      onHeadlights: () => void;
      onMfd: () => void;
      onPit: () => void;
    },
  ) {
    this.root = el("div", "hud dm-hud-root");
    this.root.dataset.role = "hud";
    const top = el("header", "hud-top");
    const titles = el("div");
    this.titleEl = el("h1", "", "Clayridge Training Circuit");
    this.carEl = el("p", "note", "Diao F4 Open");
    titles.append(el("p", "eyebrow", "Diao-Motorsport · Phase 4"), this.titleEl, this.carEl);
    const actions = el("div", "hud-actions");
    const mk = (label: string, act: string, fn: () => void) => {
      const b = el("button", "", label);
      b.type = "button";
      b.dataset.act = act;
      b.addEventListener("click", fn);
      actions.appendChild(b);
    };
    mk("Pause", "pause", handlers.onPause);
    mk("Camera", "camera", handlers.onCamera);
    mk("MFD", "mfd", handlers.onMfd);
    mk("ERS", "ers", handlers.onErs);
    mk("Lights", "lights", handlers.onHeadlights);
    mk("Pit", "pit", handlers.onPit);
    mk("Reset", "reset", handlers.onReset);
    top.append(titles, actions);

    const cluster = el("section", "hud-cluster");
    const speed = el("div", "metric speed");
    this.speedEl = el("strong", "", "0");
    speed.append(el("span", "label", "Speed"), this.speedEl, el("span", "unit", "km/h"));
    const gear = el("div", "metric");
    this.gearEl = el("strong", "", "1");
    gear.append(el("span", "label", "Gear"), this.gearEl);
    const rpm = el("div", "metric rpm");
    const bar = el("div", "rpm-bar");
    this.rpmFill = el("i");
    bar.appendChild(this.rpmFill);
    this.rpmText = el("span", "", "1800");
    const ledRow = el("div", "shift-leds");
    for (let i = 0; i < 12; i += 1) {
      const led = el("i");
      this.leds.push(led);
      ledRow.appendChild(led);
    }
    rpm.append(el("span", "label", "RPM"), ledRow, bar, this.rpmText);
    cluster.append(speed, gear, rpm);

    const race = el("section", "hud-race");
    this.lapEl = el("strong", "", "1");
    this.currentEl = el("strong", "", "0:00.000");
    this.lastEl = el("strong", "", "--:--.---");
    this.bestEl = el("strong", "", "--:--.---");
    this.surfaceEl = el("div", "surface", "ASPHALT");
    const lapBox = el("div");
    lapBox.append(el("span", "label", "Lap"), this.lapEl);
    const curBox = el("div");
    curBox.append(el("span", "label", "Current"), this.currentEl);
    const lastBox = el("div");
    lastBox.append(el("span", "label", "Last"), this.lastEl);
    const bestBox = el("div");
    bestBox.append(el("span", "label", "Best"), this.bestEl);
    race.append(lapBox, curBox, lastBox, bestBox, this.surfaceEl);

    const mfd = el("section", "hud-mfd");
    mfd.dataset.role = "mfd";
    this.mfdTitle = el("p", "label", "MFD 1/6");
    this.mfdBody = el("div", "mfd-body");
    mfd.append(this.mfdTitle, this.mfdBody);

    const foot = el("footer", "hud-foot");
    this.cameraEl = el("p", "", "Chase cam");
    this.statusEl = el("p", "", "");
    this.warnEl = el("p", "warn", "Simulation budget exceeded — extra ticks dropped");
    this.warnEl.hidden = true;
    foot.append(
      el("p", "", "WASD drive · Q/Z shift · C camera · M MFD · E ERS · H lights · Esc/P pause"),
      this.cameraEl,
      this.statusEl,
      this.warnEl,
    );

    this.root.append(top, cluster, race, mfd, foot);
    host.appendChild(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  update(model: HudModel): void {
    setText(this.titleEl, model.trackName);
    setText(this.carEl, `${model.carName} · estimated layout · not a surveyed track`);
    setText(this.speedEl, Math.round(model.readout.speedKmh).toString());
    setText(this.gearEl, String(model.readout.gear));
    const rpmRatio = Math.min(1, model.readout.rpm / Math.max(1, model.redlineRpm));
    this.rpmFill.style.transform = `scaleX(${rpmRatio})`;
    setText(this.rpmText, Math.round(model.readout.rpm).toString());
    this.leds.forEach((led, index) => {
      led.classList.toggle("on", rpmRatio > (index + 1) / 13);
    });
    setText(this.lapEl, `${model.race.lap} / ${model.lapTarget}`);
    setText(this.currentEl, formatLapTime(model.race.currentLapTimeS));
    setText(this.lastEl, formatLapTime(model.race.lastLapTimeS));
    setText(this.bestEl, formatLapTime(model.race.bestLapTimeS));
    setText(this.surfaceEl, surfaceLabel(model.readout.surface));
    this.surfaceEl.dataset.surface = model.readout.surface;
    setText(this.cameraEl, `${CAMERA_LABEL[model.camera]} cam`);
    this.warnEl.hidden = !model.budgetExceeded;
    const mfd = this.root.querySelector<HTMLElement>("[data-role=mfd]");
    if (mfd) mfd.hidden = !model.mfdVisible || model.camera === "tv";
    setText(this.mfdTitle, mfdPageLabel(model.mfdPage));
    this.renderMfd(model);
    setText(
      this.statusEl,
      `${model.assists.gearbox.toUpperCase()} · ABS ${model.assists.abs}${model.readout.absActive ? " ON" : ""} · TC ${model.assists.tc}${model.readout.tcActive ? " ON" : ""} · ${model.gamepadConnected ? "PAD ON" : "PAD OFF"} · ${formatHour(model.timeOfDayH)}`,
    );
  }

  private renderMfd(model: HudModel): void {
    this.mfdBody.replaceChildren();
    const add = (text: string) => this.mfdBody.appendChild(el("p", "", text));
    switch (model.mfdPage) {
      case 0:
        for (const id of WHEEL_IDS) {
          const tire = model.readout.tires[id];
          add(`${id.toUpperCase()} ${tire.tempC.toFixed(0)}°C · wear ${tire.wearPct.toFixed(1)}% · ${tire.compound}`);
        }
        break;
      case 1:
        add(`Fuel ${model.readout.fuelKg.toFixed(1)} kg · ${model.readout.fuelPct.toFixed(0)}%`);
        add(model.readout.virtualEnergyPct == null ? "VE n/a" : `VE ${model.readout.virtualEnergyPct.toFixed(0)}%`);
        add(model.hybridEnabled ? `ERS ${model.readout.ersSocPct.toFixed(0)}% ${model.readout.ersMode}` : "ERS n/a");
        break;
      case 2:
        add(`ABS ${model.assists.abs} · TC ${model.assists.tc} · Gearbox ${model.assists.gearbox}`);
        add(`Stability ${(model.assists.stability01 * 100).toFixed(0)}%`);
        add(`ABS active ${model.readout.absActive ? "yes" : "no"} · TC active ${model.readout.tcActive ? "yes" : "no"}`);
        break;
      case 3:
        add("Pit request ready · fuel / tyres / repair estimated");
        add(`Compound ${model.readout.compound}`);
        break;
      case 4:
        add(`${model.weather.toUpperCase()} · water ${model.waterDepthMm.toFixed(1)} mm`);
        add(`RealRoad rubber ${(model.rubber01 * 100).toFixed(0)}%`);
        add(`Lights ${model.headlightsOn ? "on" : "off"}`);
        break;
      default:
        add(`Lap ${model.race.lap} · last ${formatLapTime(model.race.lastLapTimeS)}`);
        add(`Best ${formatLapTime(model.race.bestLapTimeS)} · valid ${model.race.lapValid ? "yes" : "no"}`);
        add(MFD_PAGES[model.mfdPage]);
        break;
    }
  }
}
