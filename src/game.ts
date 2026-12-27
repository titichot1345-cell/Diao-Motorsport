import { FixedTimestep } from "./core/timestep";
import { InputManager } from "./input";
import { emptyDriveInput } from "./input/types";
import { DEFAULT_CAR_ID, getVehiclePreset, type VehicleParams } from "./physics/params";
import { DEFAULT_ASSISTS, type AssistConfig } from "./physics/assists";
import {
  createEnvironmentState,
  headlightsShouldAutoOn,
  isWetWeather,
  rainLightBlinkOn,
  stepEnvironment,
  TIME_OF_DAY_HOURS,
  type EnvironmentState,
} from "./physics/environment";
import { nextErsMode } from "./physics/energy";
import { createRealRoadState, sampleRealRoad, stepRealRoad, type RealRoadState } from "./physics/realroad";
import {
  createVehicleState,
  getVehicleReadout,
  integrateVehicle,
  interpolateVehicle,
  setVehicleErsMode,
} from "./physics/vehicle";
import type { VehicleState } from "./physics/types";
import { createRaceState, updateRace, type RaceState } from "./race/session";
import { RaceRenderer } from "./render/scene";
import { DEFAULT_TRACK_ID, loadTrack } from "./track/catalog";
import { queryTrack } from "./track/query";
import type { TrackLayout } from "./track/types";
import { Hud } from "./ui/hud";
import { createMfdState, cycleMfdPage, type MfdState } from "./ui/mfd";
import { defaultAssists, type ScreenId, type SessionSelection, type SettingsState } from "./ui/session";
import { UiShell } from "./ui/shell";

const DEFAULT_SELECTION: SessionSelection = {
  trackId: DEFAULT_TRACK_ID,
  carId: DEFAULT_CAR_ID,
  weather: "dry",
  timeOfDay: "day",
  timeScale: 30,
  compound: "medium",
  dynamicWeather: false,
  assists: defaultAssists(),
  raceLaps: 3,
};

export class Game {
  private track: TrackLayout;
  private params: VehicleParams;
  private selection: SessionSelection = { ...DEFAULT_SELECTION, assists: { ...DEFAULT_ASSISTS } };
  private readonly clock = new FixedTimestep();
  private readonly input: InputManager;
  private readonly renderer: RaceRenderer;
  private readonly hud: Hud;
  private readonly shell: UiShell;
  private vehicle: VehicleState;
  private previous: VehicleState;
  private race: RaceState;
  private env: EnvironmentState;
  private realroad: RealRoadState;
  private lastFrameMs = performance.now();
  private running = false;
  private braking = false;
  private headlightsManual: boolean | null = null;
  private paused = false;
  private screen: ScreenId = "menu";
  private mfd: MfdState = createMfdState();
  private showcaseYaw = 0.6;
  private pendingShiftUp = false;
  private pendingShiftDown = false;

  constructor(canvas: HTMLCanvasElement, hudHost: HTMLElement, touchHost: HTMLElement, uiHost: HTMLElement) {
    this.input = new InputManager(touchHost);
    this.track = loadTrack(this.selection.trackId);
    this.params = getVehiclePreset(this.selection.carId);
    this.renderer = new RaceRenderer(canvas, this.track, this.params.visualId);
    this.hud = new Hud(hudHost, {
      onReset: () => this.input.requestReset(),
      onCamera: () => this.input.requestCamera(),
      onPause: () => this.input.requestPause(),
      onErs: () => this.input.requestErs(),
      onHeadlights: () => this.input.requestHeadlights(),
      onMfd: () => this.input.requestMfd(),
      onPit: () => this.setScreen("pit"),
    });
    this.hud.setVisible(false);
    this.shell = new UiShell(uiHost, this.selection, {
      onQuickRace: () => this.startRace(this.selection),
      onOpenGarage: () => this.setScreen("garage"),
      onOpenSetup: () => this.setScreen("setup"),
      onOpenSettings: () => this.setScreen("settings"),
      onStartRace: (selection) => this.startRace(selection),
      onResume: () => this.resumeRace(),
      onRestart: () => this.startRace(this.selection),
      onQuitMenu: () => this.setScreen("menu"),
      onBackGarage: () => this.setScreen("garage"),
      onRaceAgain: () => this.startRace(this.selection),
      onSelectionChange: (selection) => {
        this.selection = { ...selection, assists: { ...selection.assists } };
      },
      onSettingsChange: (settings) => this.applySettings(settings),
      onAssistsChange: (selection) => {
        this.selection = { ...selection, assists: { ...selection.assists } };
      },
    });
    this.env = this.makeEnvironment();
    this.realroad = createRealRoadState(this.track.lengthM, this.selection.weather);
    this.vehicle = createVehicleState(this.track, this.params, {
      compound: this.selection.compound,
      waterDepthMm: this.env.waterHintMm,
    });
    this.previous = { ...this.vehicle, tires: { ...this.vehicle.tires } };
    this.race = createRaceState();
    this.input.setDrivingEnabled(false);
    this.input.setTouchVisible(false);
    this.setScreen("menu");
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    requestAnimationFrame(this.frame);
  }

  private applySettings(settings: SettingsState): void {
    this.renderer.setQuality(settings.quality);
    this.input.gamepad.calibration.steerDeadzone01 = settings.gamepadDeadzone;
    this.input.gamepad.calibration.steerSensitivityExp = settings.gamepadSensitivity;
  }

  private makeEnvironment(): EnvironmentState {
    return createEnvironmentState({
      weather: this.selection.weather,
      timeOfDayH: TIME_OF_DAY_HOURS[this.selection.timeOfDay],
      timeScale: this.selection.timeScale,
      dynamicWeather: this.selection.dynamicWeather,
    });
  }

  private applySelection(selection: SessionSelection): void {
    this.selection = { ...selection, assists: { ...selection.assists } };
    this.track = loadTrack(this.selection.trackId);
    this.params = getVehiclePreset(this.selection.carId);
    this.renderer.setTrack(this.track);
    this.renderer.setCar(this.params.visualId);
    this.reset();
  }

  private reset(): void {
    this.env = this.makeEnvironment();
    this.realroad = createRealRoadState(this.track.lengthM, this.selection.weather);
    this.vehicle = createVehicleState(this.track, this.params, {
      compound: this.selection.compound,
      waterDepthMm: this.env.waterHintMm,
    });
    this.previous = { ...this.vehicle, tires: { ...this.vehicle.tires } };
    this.race = createRaceState();
    this.clock.reset();
    this.headlightsManual = null;
    this.paused = false;
  }

  private setScreen(screen: ScreenId): void {
    this.screen = screen;
    const racing = screen === "race";
    this.hud.setVisible(racing);
    this.input.setDrivingEnabled(racing && !this.paused);
    this.input.setTouchVisible(racing);
    this.shell.setScreen(screen);
    if (!racing) this.paused = screen !== "menu" && screen !== "garage" && screen !== "setup" ? this.paused : false;
  }

  private startRace(selection: SessionSelection): void {
    this.applySelection(selection);
    this.setScreen("race");
    this.paused = false;
    this.input.setDrivingEnabled(true);
  }

  private resumeRace(): void {
    this.paused = false;
    this.setScreen("race");
  }

  private headlightsOn(): boolean {
    if (this.headlightsManual != null) return this.headlightsManual;
    return headlightsShouldAutoOn(this.env.timeOfDayH, this.env.weather, this.env.rainIntensity01);
  }

  private assists(): AssistConfig {
    return this.selection.assists;
  }

  private frame = (nowMs: number): void => {
    if (!this.running) return;
    const frameDtS = Math.min(0.1, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    const racing = this.screen === "race" && !this.paused;
    this.input.setDrivingEnabled(racing);
    const { drive, actions } = this.input.sample(Math.hypot(this.vehicle.uMs, this.vehicle.vMs));

    if (actions.pause && this.screen === "race") {
      this.paused = true;
      this.input.setDrivingEnabled(false);
      this.hud.setVisible(true);
      this.shell.showPause();
    }
    if (actions.cycleCamera && this.screen === "race") this.renderer.cycleCamera();
    if (actions.cycleMfd && this.screen === "race") this.mfd = cycleMfdPage(this.mfd);
    if (actions.reset && racing) this.reset();
    if (actions.cycleErs && racing && this.params.hybridEnabled) {
      this.vehicle = setVehicleErsMode(this.vehicle, nextErsMode(this.vehicle.ersMode), true);
    }
    if (actions.toggleHeadlights && racing) {
      this.headlightsManual = !this.headlightsOn();
    }
    if (drive.shiftUp) this.pendingShiftUp = true;
    if (drive.shiftDown) this.pendingShiftDown = true;

    const driving = racing ? drive : emptyDriveInput();
    this.braking = driving.brake > 0.05 || driving.handbrake;

    const result = this.clock.consume(racing ? frameDtS : 0, (dtS) => {
      this.previous = this.vehicle;
      const before = { x: this.vehicle.xM, y: this.vehicle.yM };
      this.env = stepEnvironment(this.env, dtS);
      const query = queryTrack(this.track, { x: this.vehicle.xM, y: this.vehicle.yM });
      this.realroad = stepRealRoad(this.realroad, this.env, dtS, query.s, query.onRoad);
      const tickDrive = {
        ...driving,
        shiftUp: this.pendingShiftUp,
        shiftDown: this.pendingShiftDown,
      };
      this.pendingShiftUp = false;
      this.pendingShiftDown = false;
      this.vehicle = integrateVehicle(this.vehicle, tickDrive, dtS, this.track, this.params, {
        env: this.env,
        realroad: this.realroad,
        assists: this.assists(),
      });
      this.race = updateRace(this.race, this.track, before, { x: this.vehicle.xM, y: this.vehicle.yM }, dtS);
    });

    if (this.screen === "race" && this.race.finishedLaps >= this.selection.raceLaps) {
      this.shell.showResults(this.race, this.track.name, this.params.displayName);
      this.screen = "results";
      this.hud.setVisible(false);
      this.input.setDrivingEnabled(false);
    }

    const visual = interpolateVehicle(this.previous, this.vehicle, result.alpha);
    const wet = isWetWeather(this.env.weather, this.env.rainIntensity01) || this.realroad.waterDepthMm > 0.35;
    const headlightsOn = this.headlightsOn();
    if (this.screen === "menu" || this.screen === "garage") {
      this.showcaseYaw += frameDtS * 0.25;
      this.renderer.drawShowcase(this.showcaseYaw, frameDtS);
    } else {
      this.renderer.draw(visual, frameDtS, this.braking, {
        headlightsOn,
        rainLightOn: rainLightBlinkOn(this.vehicle.timeS, wet),
        timeOfDayH: this.env.timeOfDayH,
        rainIntensity01: this.env.rainIntensity01,
        wet,
      });
    }
    if (this.screen === "race") {
      const road = sampleRealRoad(this.realroad, queryTrack(this.track, { x: visual.xM, y: visual.yM }).s);
      this.hud.update({
        readout: getVehicleReadout(visual, this.params),
        race: this.race,
        camera: this.renderer.cameraMode,
        budgetExceeded: result.budgetExceeded,
        trackName: this.track.name,
        carName: this.params.displayName,
        redlineRpm: this.params.redlineRpm,
        weather: this.env.weather,
        waterDepthMm: road.waterDepthMm,
        rubber01: road.rubber01,
        timeOfDayH: this.env.timeOfDayH,
        headlightsOn,
        hybridEnabled: this.params.hybridEnabled,
        assists: this.selection.assists,
        mfdPage: this.mfd.page,
        mfdVisible: this.mfd.visible,
        gamepadConnected: this.input.gamepadConnected,
        lapTarget: this.selection.raceLaps,
      });
      this.hud.root.dataset.camera = this.renderer.cameraMode;
      this.hud.root.dataset.mfd = String(this.mfd.page);
    }
    requestAnimationFrame(this.frame);
  };
}
