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
]);

export class KeyboardInput {
  private readonly down = new Set<string>();
  private resetQueued = false;
  private cameraQueued = false;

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
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.down.delete(event.code);
  };

  private onBlur = (): void => {
    this.down.clear();
  };

  sample(): { drive: DriveInput; actions: FrameActions } {
    const throttle = this.down.has("KeyW") || this.down.has("ArrowUp") ? 1 : 0;
    const brake = this.down.has("KeyS") || this.down.has("ArrowDown") ? 1 : 0;
    let steer = 0;
    if (this.down.has("KeyA") || this.down.has("ArrowLeft")) steer += 1;
    if (this.down.has("KeyD") || this.down.has("ArrowRight")) steer -= 1;
    const actions = { reset: this.resetQueued, cycleCamera: this.cameraQueued };
    this.resetQueued = false;
    this.cameraQueued = false;
    return {
      drive: {
        throttle,
        brake,
        steer: clamp(steer, -1, 1),
        handbrake: this.down.has("Space"),
      },
      actions,
    };
  }
}
