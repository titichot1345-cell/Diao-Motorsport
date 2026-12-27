import { FixedTimestep } from "./core/timestep";
import { InputManager } from "./input";
import { createVehicleState, getVehicleReadout, integrateVehicle, interpolateVehicle } from "./physics/vehicle";
import type { VehicleState } from "./physics/types";
import { createRaceState, updateRace, type RaceState } from "./race/session";
import { RaceRenderer } from "./render/scene";
import { createPrototypeCircuit } from "./track/circuit";
import { Hud } from "./ui/hud";

export class Game {
  private readonly track = createPrototypeCircuit();
  private readonly clock = new FixedTimestep();
  private readonly input: InputManager;
  private readonly renderer: RaceRenderer;
  private readonly hud: Hud;
  private vehicle: VehicleState;
  private previous: VehicleState;
  private race: RaceState;
  private lastFrameMs = performance.now();
  private running = false;

  constructor(canvas: HTMLCanvasElement, hudHost: HTMLElement, touchHost: HTMLElement) {
    this.input = new InputManager(touchHost);
    this.renderer = new RaceRenderer(canvas, this.track);
    this.hud = new Hud(
      hudHost,
      () => this.input.requestReset(),
      () => this.input.requestCamera(),
    );
    this.vehicle = createVehicleState(this.track);
    this.previous = { ...this.vehicle };
    this.race = createRaceState();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    requestAnimationFrame(this.frame);
  }

  private reset(): void {
    this.vehicle = createVehicleState(this.track);
    this.previous = { ...this.vehicle };
    this.race = createRaceState();
    this.clock.reset();
  }

  private frame = (nowMs: number): void => {
    if (!this.running) return;
    const frameDtS = Math.min(0.1, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    const { drive, actions } = this.input.sample();
    if (actions.reset) this.reset();
    if (actions.cycleCamera) this.renderer.cycleCamera();

    const result = this.clock.consume(frameDtS, (dtS) => {
      this.previous = this.vehicle;
      const before = { x: this.vehicle.xM, y: this.vehicle.yM };
      this.vehicle = integrateVehicle(this.vehicle, drive, dtS, this.track);
      this.race = updateRace(
        this.race,
        this.track,
        before,
        { x: this.vehicle.xM, y: this.vehicle.yM },
        dtS,
      );
    });

    const visual = interpolateVehicle(this.previous, this.vehicle, result.alpha);
    this.renderer.draw(visual, frameDtS);
    this.hud.update({
      readout: getVehicleReadout(visual),
      race: this.race,
      camera: this.renderer.cameraMode,
      budgetExceeded: result.budgetExceeded,
      trackName: this.track.name,
    });
    requestAnimationFrame(this.frame);
  };
}
