import { FixedTimestep } from "./core/timestep";
import { InputManager } from "./input";
import { emptyDriveInput } from "./input/types";
import { DEFAULT_CAR_ID, getVehiclePreset, type SelectableCarId, type VehicleParams } from "./physics/params";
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
import { DEFAULT_TRACK_ID, loadTrack, type TrackId } from "./track/catalog";
import { queryTrack } from "./track/query";
import type { TrackLayout } from "./track/types";
import { Garage, type GarageSelection } from "./ui/garage";
import { Hud } from "./ui/hud";

const DEFAULT_SELECTION: GarageSelection = {
  trackId: DEFAULT_TRACK_ID,
  carId: DEFAULT_CAR_ID,
  weather: "dry",
  timeOfDay: "day",
  timeScale: 30,
  compound: "medium",
  dynamicWeather: false,
};

export class Game {
  private track: TrackLayout;
  private params: VehicleParams;
  private selection: GarageSelection = { ...DEFAULT_SELECTION };
  private trackId: TrackId = DEFAULT_TRACK_ID;
  private carId: SelectableCarId = DEFAULT_CAR_ID;
  private readonly clock = new FixedTimestep();
  private readonly input: InputManager;
  private readonly renderer: RaceRenderer;
  private readonly hud: Hud;
  private readonly garage: Garage;
  private vehicle: VehicleState;
  private previous: VehicleState;
  private race: RaceState;
  private env: EnvironmentState;
  private realroad: RealRoadState;
  private lastFrameMs = performance.now();
  private running = false;
  private braking = false;
  private headlightsManual: boolean | null = null;

  constructor(canvas: HTMLCanvasElement, hudHost: HTMLElement, touchHost: HTMLElement, garageHost: HTMLElement) {
    this.input = new InputManager(touchHost);
    this.track = loadTrack(this.trackId);
    this.params = getVehiclePreset(this.carId);
    this.renderer = new RaceRenderer(canvas, this.track, this.params.visualId);
    this.hud = new Hud(
      hudHost,
      () => this.input.requestReset(),
      () => this.input.requestCamera(),
      () => this.input.requestGarage(),
      () => this.input.requestErs(),
      () => this.input.requestHeadlights(),
    );
    this.garage = new Garage(garageHost, this.selection, (selection) => {
      this.applySelection(selection);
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
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    requestAnimationFrame(this.frame);
  }

  private makeEnvironment(): EnvironmentState {
    return createEnvironmentState({
      weather: this.selection.weather,
      timeOfDayH: TIME_OF_DAY_HOURS[this.selection.timeOfDay],
      timeScale: this.selection.timeScale,
      dynamicWeather: this.selection.dynamicWeather,
    });
  }

  private applySelection(selection: GarageSelection): void {
    this.selection = { ...selection };
    this.trackId = selection.trackId;
    this.carId = selection.carId;
    this.track = loadTrack(this.trackId);
    this.params = getVehiclePreset(this.carId);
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
  }

  private headlightsOn(): boolean {
    if (this.headlightsManual != null) return this.headlightsManual;
    return headlightsShouldAutoOn(this.env.timeOfDayH, this.env.weather, this.env.rainIntensity01);
  }

  private frame = (nowMs: number): void => {
    if (!this.running) return;
    const frameDtS = Math.min(0.1, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    const { drive, actions } = this.input.sample();
    if (actions.toggleGarage) {
      this.garage.toggle();
    }
    this.input.setDrivingEnabled(!this.garage.open);
    if (actions.reset && !this.garage.open) this.reset();
    if (actions.cycleCamera) this.renderer.cycleCamera();
    if (actions.cycleErs && !this.garage.open && this.params.hybridEnabled) {
      this.vehicle = setVehicleErsMode(this.vehicle, nextErsMode(this.vehicle.ersMode), true);
    }
    if (actions.toggleHeadlights && !this.garage.open) {
      this.headlightsManual = !this.headlightsOn();
    }

    const driving = this.garage.open ? emptyDriveInput() : drive;
    this.braking = driving.brake > 0.05 || driving.handbrake;

    const result = this.clock.consume(this.garage.open ? 0 : frameDtS, (dtS) => {
      this.previous = this.vehicle;
      const before = { x: this.vehicle.xM, y: this.vehicle.yM };
      this.env = stepEnvironment(this.env, dtS);
      const query = queryTrack(this.track, { x: this.vehicle.xM, y: this.vehicle.yM });
      this.realroad = stepRealRoad(this.realroad, this.env, dtS, query.s, query.onRoad);
      this.vehicle = integrateVehicle(this.vehicle, driving, dtS, this.track, this.params, {
        env: this.env,
        realroad: this.realroad,
      });
      this.race = updateRace(
        this.race,
        this.track,
        before,
        { x: this.vehicle.xM, y: this.vehicle.yM },
        dtS,
      );
    });

    const visual = interpolateVehicle(this.previous, this.vehicle, result.alpha);
    const wet = isWetWeather(this.env.weather, this.env.rainIntensity01) || this.realroad.waterDepthMm > 0.35;
    const headlightsOn = this.headlightsOn();
    this.renderer.draw(visual, frameDtS, this.braking, {
      headlightsOn,
      rainLightOn: rainLightBlinkOn(this.vehicle.timeS, wet),
      timeOfDayH: this.env.timeOfDayH,
      rainIntensity01: this.env.rainIntensity01,
    });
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
    });
    requestAnimationFrame(this.frame);
  };
}
