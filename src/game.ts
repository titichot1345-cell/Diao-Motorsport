import { FixedTimestep } from "./core/timestep";
import { InputManager } from "./input";
import { emptyDriveInput } from "./input/types";
import { DEFAULT_CAR_ID, getVehiclePreset, type SelectableCarId, type VehicleParams } from "./physics/params";
import { createVehicleState, getVehicleReadout, integrateVehicle, interpolateVehicle } from "./physics/vehicle";
import type { VehicleState } from "./physics/types";
import { createRaceState, updateRace, type RaceState } from "./race/session";
import { RaceRenderer } from "./render/scene";
import { DEFAULT_TRACK_ID, loadTrack, type TrackId } from "./track/catalog";
import type { TrackLayout } from "./track/types";
import { Garage, type GarageSelection } from "./ui/garage";
import { Hud } from "./ui/hud";

export class Game {
  private track: TrackLayout;
  private params: VehicleParams;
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
  private lastFrameMs = performance.now();
  private running = false;
  private braking = false;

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
    );
    this.garage = new Garage(garageHost, { trackId: this.trackId, carId: this.carId }, (selection) => {
      this.applySelection(selection);
    });
    this.vehicle = createVehicleState(this.track, this.params);
    this.previous = { ...this.vehicle };
    this.race = createRaceState();
    this.input.setDrivingEnabled(false);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    requestAnimationFrame(this.frame);
  }

  private applySelection(selection: GarageSelection): void {
    this.trackId = selection.trackId;
    this.carId = selection.carId;
    this.track = loadTrack(this.trackId);
    this.params = getVehiclePreset(this.carId);
    this.renderer.setTrack(this.track);
    this.renderer.setCar(this.params.visualId);
    this.reset();
  }

  private reset(): void {
    this.vehicle = createVehicleState(this.track, this.params);
    this.previous = { ...this.vehicle };
    this.race = createRaceState();
    this.clock.reset();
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

    const driving = this.garage.open ? emptyDriveInput() : drive;
    this.braking = driving.brake > 0.05 || driving.handbrake;

    const result = this.clock.consume(this.garage.open ? 0 : frameDtS, (dtS) => {
      this.previous = this.vehicle;
      const before = { x: this.vehicle.xM, y: this.vehicle.yM };
      this.vehicle = integrateVehicle(this.vehicle, driving, dtS, this.track, this.params);
      this.race = updateRace(
        this.race,
        this.track,
        before,
        { x: this.vehicle.xM, y: this.vehicle.yM },
        dtS,
      );
    });

    const visual = interpolateVehicle(this.previous, this.vehicle, result.alpha);
    this.renderer.draw(visual, frameDtS, this.braking);
    this.hud.update({
      readout: getVehicleReadout(visual),
      race: this.race,
      camera: this.renderer.cameraMode,
      budgetExceeded: result.budgetExceeded,
      trackName: this.track.name,
      carName: this.params.displayName,
      redlineRpm: this.params.redlineRpm,
    });
    requestAnimationFrame(this.frame);
  };
}
