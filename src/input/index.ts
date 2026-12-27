import { clamp } from "../core/units";
import { KeyboardInput } from "./keyboard";
import { prefersTouchControls, TouchControls } from "./touch";
import type { DriveInput, FrameActions } from "./types";

export * from "./types";
export { KeyboardInput } from "./keyboard";
export { TouchControls, prefersTouchControls } from "./touch";

export class InputManager {
  readonly keyboard: KeyboardInput;
  readonly touch: TouchControls | null;
  queuedReset = false;
  queuedCamera = false;
  queuedGarage = false;

  constructor(touchHost: HTMLElement) {
    this.keyboard = new KeyboardInput();
    this.touch = prefersTouchControls() ? new TouchControls(touchHost) : null;
    if (!this.touch) {
      touchHost.replaceChildren();
    }
  }

  requestReset(): void {
    this.queuedReset = true;
  }

  requestCamera(): void {
    this.queuedCamera = true;
  }

  requestGarage(): void {
    this.queuedGarage = true;
  }

  setDrivingEnabled(enabled: boolean): void {
    this.keyboard.drivingEnabled = enabled;
  }

  sample(): { drive: DriveInput; actions: FrameActions } {
    const key = this.keyboard.sample();
    const touch = this.touch?.sample();
    const drive: DriveInput = {
      throttle: Math.max(key.drive.throttle, touch?.drive.throttle ?? 0),
      brake: Math.max(key.drive.brake, touch?.drive.brake ?? 0),
      steer: clamp(key.drive.steer + (touch?.drive.steer ?? 0), -1, 1),
      handbrake: key.drive.handbrake || Boolean(touch?.drive.handbrake),
    };
    const actions: FrameActions = {
      reset: key.actions.reset || Boolean(touch?.actions.reset) || this.queuedReset,
      cycleCamera: key.actions.cycleCamera || Boolean(touch?.actions.cycleCamera) || this.queuedCamera,
      toggleGarage: key.actions.toggleGarage || Boolean(touch?.actions.toggleGarage) || this.queuedGarage,
    };
    this.queuedReset = false;
    this.queuedCamera = false;
    this.queuedGarage = false;
    return { drive, actions };
  }
}
