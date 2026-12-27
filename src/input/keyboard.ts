import { clamp } from "../core/units";
import type { DriveInput, FrameActions } from "./types";

const PREVENT = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Space",
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyR",
  "KeyC",
  "KeyG",
  "KeyE",
  "KeyH",
  "KeyM",
  "KeyQ",
  "KeyZ",
  "KeyP",
  "KeyL",
  "BracketLeft",
  "BracketRight",
  "Escape",
  "Tab",
]);

export class KeyboardInput {
  private readonly down = new Set<string>();
  private resetQueued = false;
  private cameraQueued = false;
  private garageQueued = false;
  private ersQueued = false;
  private headlightsQueued = false;
  private mfdQueued = false;
  private pauseQueued = false;
  private pitLimiterQueued = false;
  private shiftUpQueued = false;
  private shiftDownQueued = false;
  private mfdAdjustQueued: -1 | 0 | 1 = 0;
  drivingEnabled = true;

  constructor(target: Window = window) {
    target.addEventListener("keydown", this.onKeyDown);
    target.addEventListener("keyup", this.onKeyUp);
    target.addEventListener("blur", this.onBlur);
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (PREVENT.has(event.code)) event.preventDefault();
    if (event.repeat) {
      this.down.add(event.code);
      return;
    }
    this.down.add(event.code);
    if (event.code === "KeyR") this.resetQueued = true;
    if (event.code === "KeyC") this.cameraQueued = true;
    if (event.code === "KeyG") this.garageQueued = true;
    if (event.code === "KeyE") this.ersQueued = true;
    if (event.code === "KeyH") this.headlightsQueued = true;
    if (event.code === "KeyM" || event.code === "Tab") this.mfdQueued = true;
    if (event.code === "Escape" || event.code === "KeyP") this.pauseQueued = true;
    if (event.code === "KeyL") this.pitLimiterQueued = true;
    if (event.code === "KeyQ" || event.code === "BracketRight") this.shiftUpQueued = true;
    if (event.code === "KeyZ" || event.code === "BracketLeft") this.shiftDownQueued = true;
    if (event.code === "BracketRight" && event.shiftKey) this.mfdAdjustQueued = 1;
    if (event.code === "BracketLeft" && event.shiftKey) this.mfdAdjustQueued = -1;
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.down.delete(event.code);
  };

  private onBlur = (): void => {
    this.down.clear();
  };

  sample(): { drive: DriveInput; actions: FrameActions } {
    const throttle = this.drivingEnabled && (this.down.has("KeyW") || this.down.has("ArrowUp")) ? 1 : 0;
    const brake = this.drivingEnabled && (this.down.has("KeyS") || this.down.has("ArrowDown")) ? 1 : 0;
    let steer = 0;
    if (this.drivingEnabled && (this.down.has("KeyA") || this.down.has("ArrowLeft"))) steer += 1;
    if (this.drivingEnabled && (this.down.has("KeyD") || this.down.has("ArrowRight"))) steer -= 1;
    const actions: FrameActions = {
      reset: this.resetQueued,
      cycleCamera: this.cameraQueued,
      toggleGarage: this.garageQueued,
      cycleErs: this.ersQueued,
      toggleHeadlights: this.headlightsQueued,
      cycleMfd: this.mfdQueued,
      pause: this.pauseQueued,
      mfdAdjust: this.mfdAdjustQueued,
      togglePitLimiter: this.pitLimiterQueued,
    };
    const drive: DriveInput = {
      throttle,
      brake,
      steer: clamp(steer, -1, 1),
      handbrake: this.drivingEnabled && this.down.has("Space"),
      shiftUp: this.shiftUpQueued,
      shiftDown: this.shiftDownQueued,
    };
    this.resetQueued = false;
    this.cameraQueued = false;
    this.garageQueued = false;
    this.ersQueued = false;
    this.headlightsQueued = false;
    this.mfdQueued = false;
    this.pauseQueued = false;
    this.pitLimiterQueued = false;
    this.shiftUpQueued = false;
    this.shiftDownQueued = false;
    this.mfdAdjustQueued = 0;
    return { drive, actions };
  }
}
