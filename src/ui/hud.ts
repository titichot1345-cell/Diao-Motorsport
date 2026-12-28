import { formatLapTime, type RaceState } from "../race/session";
import type { VehicleReadout } from "../physics/types";
import type { SurfaceKind } from "../track/types";
import type { WeatherPreset } from "../physics/environment";
import { WHEEL_IDS } from "../physics/tires";
import type { AssistConfig } from "../physics/assists";
import type { CameraMode } from "../render/cameras";
import { MFD_PAGES, mfdPageLabel, type MfdPageIndex } from "./mfd";
import { el, setText } from "./dom";
import { flagLabel, type FlagKind } from "../race/flags";
import type { StandingRow } from "../race/standings";
import type { PitStopState } from "../race/pit";
import { pitProgress01 } from "../race/pit";
import type { SessionControlState } from "../race/sessionControl";
import { hudProgressModel, hudTimingModel } from "./hudReadout";

export type { CameraMode };

export interface HudModel {
  readout: VehicleReadout;
  race: RaceState;
  camera: CameraMode;
  budgetExceeded: boolean;
  trackName: string;
  carName: string;
  drivingSystem?: string;
  redlineRpm: number;
  weather: WeatherPreset;
  waterDepthMm: number;
  rubber01: number;
  timeOfDayH: number;
  headlightsOn: boolean;
  steerRad: number;
  hybridEnabled: boolean;
  assists: AssistConfig;
  mfdPage: MfdPageIndex;
  mfdVisible: boolean;
  gamepadConnected: boolean;
  lapTarget: number;
  flag: FlagKind;
  standings: StandingRow[];
  pit: PitStopState;
  session: SessionControlState;
  aiCount: number;
  playerPosition: number;
  timeTrialNote?: string;
  ghostEnabled?: boolean;
  ghostDeltaLabel?: string;
  ghostAvailable?: boolean;
  qualityLabel?: string;
}

const CAMERA_LABEL: Record<CameraMode, string> = {
  cockpit: "Cockpit",
  hood: "Hood",
  bumper: "Bumper",
  chase: "Chase",
  tv: "Broadcast",
  orbit: "Orbit",
};

function surfaceLabel(surface: SurfaceKind): string {
  switch (surface) {
    case "asphalt":
      return "ASPHALT";
    case "kerb":
      return "KERB";
    case "grass":
      return "OFF TRACK";
    case "gravel":
      return "GRAVEL";
    case "dirt":
      return "DIRT";
    case "snow":
      return "SNOW";
    case "ice":
      return "ICE";
    case "concrete":
      return "CONCRETE";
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
  private readonly lapLabelEl: HTMLElement;
  private readonly lapEl: HTMLElement;
  private readonly currentEl: HTMLElement;
  private readonly bestEl: HTMLElement;
  private readonly lastEl: HTMLElement;
  private readonly deltaEl: HTMLElement;
  private readonly ghostEl: HTMLElement;
  private readonly splitEl: HTMLElement;
  private readonly surfaceEl: HTMLElement;
  private readonly cameraEl: HTMLElement;
  private readonly warnEl: HTMLElement;
  private readonly mfdTitle: HTMLElement;
  private readonly mfdBody: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly flagEl: HTMLElement;
  private readonly standingsEl: HTMLElement;
  private readonly lightsEl: HTMLElement;
  private readonly pitEl: HTMLElement;
  private readonly ersEl: HTMLElement;
  private readonly assistsEl: HTMLElement;
  private readonly positionEl: HTMLElement;
  private cockpitEl!: HTMLElement;
  private cockpitWheelEl!: HTMLElement;
  private cockpitSpeedEl!: HTMLElement;
  private cockpitGearEl!: HTMLElement;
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
      onPitLimiter: () => void;
      onToggleAbs: () => void;
      onToggleTc: () => void;
      onToggleEsp: () => void;
      onToggleSteerAssist: () => void;
      onToggleBrakeAssist: () => void;
      onToggleGearbox: () => void;
      onToggleRacingLine: () => void;
      onToggleGhost: () => void;
    },
  ) {
    this.root = el("div", "hud dm-hud-root");
    this.root.dataset.role = "hud";
    const top = el("header", "hud-top");
    const titles = el("div", "hud-titles");
    this.titleEl = el("h1", "", "Clayridge Training Circuit");
    this.carEl = el("p", "note", "Diao F4 Open");
    titles.append(el("p", "eyebrow", "Diao-Motorsport · Phase 5"), this.titleEl, this.carEl);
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
    mk("Limiter", "pit-limiter", handlers.onPitLimiter);
    mk("ABS", "abs", handlers.onToggleAbs);
    mk("TC", "tc", handlers.onToggleTc);
    mk("ESP", "esp", handlers.onToggleEsp);
    mk("Steer", "steer-assist", handlers.onToggleSteerAssist);
    mk("BrkA", "brake-assist", handlers.onToggleBrakeAssist);
    mk("Gear", "gearbox", handlers.onToggleGearbox);
    mk("Line", "racing-line", handlers.onToggleRacingLine);
    mk("Ghost", "ghost", handlers.onToggleGhost);
    mk("Reset", "reset", handlers.onReset);
    top.append(titles, actions);

    const cluster = el("section", "hud-cluster");
    cluster.dataset.role = "hud-cluster";
    const speed = el("div", "metric speed");
    this.speedEl = el("strong", "", "0");
    speed.append(el("span", "label", "Speed"), this.speedEl, el("span", "unit", "km/h"));
    const gear = el("div", "metric gear");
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
    const ers = el("div", "metric ers");
    this.ersEl = el("strong", "", "ERS n/a");
    ers.append(el("span", "label", "ERS / Hybrid"), this.ersEl);
    cluster.append(speed, gear, rpm, ers);

    const race = el("section", "hud-race");
    race.dataset.role = "hud-race";
    this.lapLabelEl = el("span", "label", "Lap");
    this.lapEl = el("strong", "", "1");
    this.currentEl = el("strong", "", "0:00.000");
    this.lastEl = el("strong", "", "--:--.---");
    this.bestEl = el("strong", "", "--:--.---");
    this.deltaEl = el("strong", "hud-delta", "--.---");
    this.deltaEl.dataset.role = "hud-delta";
    this.ghostEl = el("strong", "hud-delta", "GHOST —");
    this.ghostEl.dataset.role = "hud-ghost-delta";
    this.splitEl = el("strong", "", "Split S1");
    this.surfaceEl = el("div", "surface", "ASPHALT");
    const lapBox = el("div");
    lapBox.append(this.lapLabelEl, this.lapEl);
    const curBox = el("div");
    curBox.append(el("span", "label", "Current"), this.currentEl);
    const deltaBox = el("div");
    deltaBox.append(el("span", "label", "Delta best"), this.deltaEl);
    const ghostBox = el("div");
    ghostBox.dataset.role = "hud-ghost";
    ghostBox.append(el("span", "label", "Ghost Δ"), this.ghostEl);
    const lastBox = el("div");
    lastBox.append(el("span", "label", "Last"), this.lastEl);
    const bestBox = el("div");
    bestBox.append(el("span", "label", "Best"), this.bestEl);
    const splitBox = el("div");
    splitBox.append(el("span", "label", "Split"), this.splitEl);
    race.append(lapBox, curBox, deltaBox, ghostBox, lastBox, bestBox, splitBox, this.surfaceEl);

    const mfd = el("section", "hud-mfd");
    mfd.dataset.role = "mfd";
    this.mfdTitle = el("p", "label", "MFD 1/6");
    this.mfdBody = el("div", "mfd-body");
    mfd.append(this.mfdTitle, this.mfdBody);

    const foot = el("footer", "hud-foot");
    this.cameraEl = el("p", "", "Chase cam");
    this.cameraEl.dataset.role = "quality-tier";
    this.statusEl = el("p", "", "");
    this.warnEl = el("p", "warn", "Simulation budget exceeded — extra ticks dropped");
    this.warnEl.hidden = true;
    foot.append(
      el("p", "", "WASD drive · Q/Z shift · C camera · M MFD · E ERS · H lights · L pit limiter · Esc/P pause"),
      this.cameraEl,
      this.statusEl,
      this.warnEl,
    );

    const raceOps = el("section", "hud-ops");
    raceOps.dataset.role = "race-ops";
    this.flagEl = el("strong", "hud-flag", "GREEN");
    this.flagEl.dataset.role = "flag";
    this.positionEl = el("strong", "hud-position", "P1");
    this.positionEl.dataset.role = "position";
    this.standingsEl = el("div", "hud-standings");
    this.standingsEl.dataset.role = "standings";
    this.lightsEl = el("div", "hud-lights");
    this.lightsEl.dataset.role = "start-lights";
    this.pitEl = el("div", "hud-pit");
    this.pitEl.dataset.role = "pit-status";
    this.assistsEl = el("div", "hud-assists");
    this.assistsEl.dataset.role = "assists";
    raceOps.append(this.flagEl, this.positionEl, this.lightsEl, this.assistsEl, this.standingsEl, this.pitEl);

    this.cockpitEl = el("div", "cockpit-overlay");
    this.cockpitEl.dataset.role = "cockpit-overlay";
    this.cockpitEl.hidden = true;
    const dash = el("div", "cockpit-dash");
    this.cockpitSpeedEl = el("strong", "", "0");
    this.cockpitGearEl = el("strong", "", "1");
    dash.append(el("span", "label", "Cockpit"), this.cockpitSpeedEl, el("span", "", "km/h"), this.cockpitGearEl);
    this.cockpitWheelEl = el("div", "cockpit-wheel");
    this.cockpitWheelEl.append(el("i", "cockpit-wheel-rim"), el("i", "cockpit-wheel-spoke"));
    this.cockpitEl.append(dash, this.cockpitWheelEl);

    this.root.append(top, cluster, race, raceOps, mfd, foot, this.cockpitEl);
    host.appendChild(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  update(model: HudModel): void {
    setText(this.titleEl, model.trackName);
    setText(this.carEl, `${model.carName} · ${model.drivingSystem ?? "estimated"} · not a surveyed track`);
    setText(this.speedEl, Math.round(model.readout.speedKmh).toString());
    setText(this.gearEl, model.readout.gear < 0 ? "R" : model.readout.gear === 0 ? "N" : String(model.readout.gear));
    const rpmRatio = Math.min(1, model.readout.rpm / Math.max(1, model.redlineRpm));
    this.rpmFill.style.transform = `scaleX(${rpmRatio})`;
    setText(this.rpmText, Math.round(model.readout.rpm).toString());
    this.leds.forEach((led, index) => {
      led.classList.toggle("on", rpmRatio > (index + 1) / 13);
    });
    const progress = hudProgressModel({
      trackName: model.trackName,
      lap: model.race.lap,
      lapTarget: model.lapTarget,
      nextCheckpoint: model.race.nextCheckpoint,
      finishedLaps: model.race.finishedLaps,
    });
    const timing = hudTimingModel(model.race);
    this.root.dataset.trackKind = progress.kind;
    setText(this.lapLabelEl, progress.modeLabel);
    setText(this.lapEl, progress.progressLabel);
    setText(this.currentEl, formatLapTime(model.race.currentLapTimeS));
    setText(this.lastEl, formatLapTime(model.race.lastLapTimeS));
    setText(this.bestEl, formatLapTime(model.race.bestLapTimeS));
    if (model.timeTrialNote) this.bestEl.dataset.pb = model.timeTrialNote;
    setText(this.deltaEl, timing.deltaLabel);
    this.deltaEl.dataset.tone = timing.deltaTone;
    const ghostOn = model.ghostEnabled !== false;
    const ghostLabel = !model.ghostAvailable
      ? "GHOST —"
      : ghostOn
        ? `GHOST ${model.ghostDeltaLabel ?? "—"}`
        : "GHOST OFF";
    setText(this.ghostEl, ghostLabel);
    this.ghostEl.dataset.tone = !ghostOn || !model.ghostAvailable ? "none" : (model.ghostDeltaLabel ?? "").startsWith("−") || (model.ghostDeltaLabel ?? "").startsWith("-") ? "fast" : (model.ghostDeltaLabel ?? "").startsWith("+") ? "slow" : "even";
    this.root.dataset.ghost = ghostOn ? "on" : "off";
    setText(this.splitEl, progress.splitLabel);
    setText(this.surfaceEl, surfaceLabel(model.readout.surface));
    this.surfaceEl.dataset.surface = model.readout.surface;
    setText(
      this.ersEl,
      model.hybridEnabled ? `${model.readout.ersSocPct.toFixed(0)}% ${model.readout.ersMode}` : "n/a",
    );
    setText(this.cameraEl, model.qualityLabel ? `${CAMERA_LABEL[model.camera]} cam · ${model.qualityLabel}` : `${CAMERA_LABEL[model.camera]} cam`);
    const cockpit = model.camera === "cockpit";
    this.cockpitEl.hidden = !cockpit;
    this.root.dataset.cockpit = cockpit ? "1" : "0";
    if (cockpit) {
      setText(this.cockpitSpeedEl, Math.round(model.readout.speedKmh).toString());
      setText(this.cockpitGearEl, model.readout.gear < 0 ? "R" : model.readout.gear === 0 ? "N" : String(model.readout.gear));
      this.cockpitWheelEl.style.transform = `translateX(-50%) rotate(${(-model.steerRad * 180) / Math.PI}deg)`;
    }
    this.warnEl.hidden = !model.budgetExceeded;
    const mfd = this.root.querySelector<HTMLElement>("[data-role=mfd]");
    if (mfd) mfd.hidden = !model.mfdVisible || model.camera === "tv";
    setText(this.mfdTitle, mfdPageLabel(model.mfdPage));
    this.renderMfd(model);
    setText(
      this.statusEl,
      `${model.assists.gearbox.toUpperCase()} · ABS ${model.assists.abs}${model.readout.absActive ? " ON" : ""} · TC ${model.assists.tc}${model.readout.tcActive ? " ON" : ""} · ${model.gamepadConnected ? "PAD ON" : "PAD OFF"} · ${formatHour(model.timeOfDayH)}${model.timeTrialNote ? ` · ${model.timeTrialNote}` : ""}`,
    );
    setText(
      this.assistsEl,
      `ABS ${model.assists.abs}${model.readout.absActive ? " · ON" : ""} · TC ${model.assists.tc}${model.readout.tcActive ? " · ON" : ""} · ESP ${model.assists.esp ? "ON" : "OFF"} · ${model.assists.gearbox}`,
    );
    setText(this.positionEl, `P${model.playerPosition}`);
    setText(this.flagEl, flagLabel(model.flag));
    this.flagEl.dataset.flag = model.flag;
    this.root.dataset.flag = model.flag;
    this.root.dataset.aiCount = String(model.aiCount);
    this.root.dataset.position = String(model.playerPosition);
    this.root.dataset.session = model.session.mode;
    this.lightsEl.replaceChildren();
    for (let i = 1; i <= 5; i += 1) {
      const lamp = el("i", i <= model.session.lightsLit ? "on" : "");
      this.lightsEl.appendChild(lamp);
    }
    this.standingsEl.replaceChildren();
    for (const row of model.standings.slice(0, 8)) {
      const line = el(
        "p",
        row.isPlayer ? "player" : "",
        `P${row.position} ${row.name} · ${row.classId} · L${row.finishedLaps} · ${row.gapS.toFixed(1)}s`,
      );
      this.standingsEl.appendChild(line);
    }
    const limiter = model.pit.limiterActive ? "LIMITER ON" : "LIMITER OFF";
    const pitLine =
      model.pit.phase === "servicing"
        ? `PIT SERVICE ${(pitProgress01(model.pit) * 100).toFixed(0)}% · ${model.pit.serviceRemainingS.toFixed(1)} s`
        : `PIT ${model.pit.phase.toUpperCase()} · ${limiter}${model.pit.speeding ? " · SPEEDING" : ""}`;
    setText(this.pitEl, pitLine);
    this.pitEl.dataset.limiter = model.pit.limiterActive ? "on" : "off";
  }

  private renderMfd(model: HudModel): void {
    this.mfdBody.replaceChildren();
    const add = (text: string) => this.mfdBody.appendChild(el("p", "", text));
    const progress = hudProgressModel({
      trackName: model.trackName,
      lap: model.race.lap,
      lapTarget: model.lapTarget,
      nextCheckpoint: model.race.nextCheckpoint,
      finishedLaps: model.race.finishedLaps,
    });
    const timing = hudTimingModel(model.race);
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
        add(`Target fuel ${model.pit.request.targetFuelL.toFixed(1)} L`);
        add(model.pit.request.targetVePct == null ? "VE n/a" : `VE target ${model.pit.request.targetVePct.toFixed(0)}%`);
        add(`Tyres ${model.pit.request.compound} · wear reset ${model.pit.request.resetWear ? "yes" : "no"}`);
        add(`Limiter ${model.pit.limiterActive ? "on" : "off"} · auto ${model.pit.autoLimiter ? "on" : "off"}`);
        break;
      case 4:
        add(`${model.weather.toUpperCase()} · water ${model.waterDepthMm.toFixed(1)} mm`);
        add(`RealRoad rubber ${(model.rubber01 * 100).toFixed(0)}%`);
        add(`Lights ${model.headlightsOn ? "on" : "off"}`);
        break;
      default:
        add(`${progress.modeLabel} ${progress.progressLabel} · last ${formatLapTime(model.race.lastLapTimeS)}`);
        add(`Best ${formatLapTime(model.race.bestLapTimeS)} · Δ ${timing.deltaLabel} · valid ${model.race.lapValid ? "yes" : "no"}`);
        add(`${progress.splitLabel} · ${MFD_PAGES[model.mfdPage]}`);
        break;
    }
  }
}
