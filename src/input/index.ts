import { clamp } from "../core/units";
import { GamepadInput } from "./gamepad";
import { KeyboardInput } from "./keyboard";
import { prefersTouchControls, TouchControls } from "./touch";
import { emptyDriveInput, emptyFrameActions, type DriveInput, type FrameActions } from "./types";

export * from "./types";
export { KeyboardInput, isEditableKeyboardTarget, shouldIgnoreGameHotkeys } from "./keyboard";
export { TouchControls, prefersTouchControls } from "./touch";
export { GamepadInput, steerFromGamepadAxis, DEFAULT_GAMEPAD_CALIBRATION } from "./gamepad";

function mergeActions(a: FrameActions, b: FrameActions): FrameActions {
  return {
    reset: a.reset || b.reset,
    cycleCamera: a.cycleCamera || b.cycleCamera,
    toggleGarage: a.toggleGarage || b.toggleGarage,
    cycleErs: a.cycleErs || b.cycleErs,
    toggleHeadlights: a.toggleHeadlights || b.toggleHeadlights,
    cycleMfd: a.cycleMfd || b.cycleMfd,
    pause: a.pause || b.pause,
    mfdAdjust: a.mfdAdjust !== 0 ? a.mfdAdjust : b.mfdAdjust,
    togglePitLimiter: a.togglePitLimiter || b.togglePitLimiter,
    toggleRacingLine: a.toggleRacingLine || b.toggleRacingLine,
    toggleAbs: a.toggleAbs || b.toggleAbs,
    toggleTc: a.toggleTc || b.toggleTc,
    toggleEsp: a.toggleEsp || b.toggleEsp,
    toggleSteerAssist: a.toggleSteerAssist || b.toggleSteerAssist,
    toggleBrakeAssist: a.toggleBrakeAssist || b.toggleBrakeAssist,
    toggleGearbox: a.toggleGearbox || b.toggleGearbox,
  };
}

export class InputManager {
  readonly keyboard: KeyboardInput;
  readonly touch: TouchControls | null;
  readonly gamepad: GamepadInput;
  queuedReset = false;
  queuedCamera = false;
  queuedGarage = false;
  queuedErs = false;
  queuedHeadlights = false;
  queuedMfd = false;
  queuedPause = false;
  queuedPitLimiter = false;
  gamepadConnected = false;
  gamepadId = "";

  constructor(touchHost: HTMLElement) {
    this.keyboard = new KeyboardInput();
    this.touch = prefersTouchControls() ? new TouchControls(touchHost) : null;
    if (!this.touch) {
      touchHost.replaceChildren();
    }
    this.gamepad = new GamepadInput();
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

  requestErs(): void {
    this.queuedErs = true;
  }

  requestHeadlights(): void {
    this.queuedHeadlights = true;
  }

  requestMfd(): void {
    this.queuedMfd = true;
  }

  requestPause(): void {
    this.queuedPause = true;
  }

  requestPitLimiter(): void {
    this.queuedPitLimiter = true;
  }

  setDrivingEnabled(enabled: boolean): void {
    this.keyboard.drivingEnabled = enabled;
  }

  setTouchVisible(visible: boolean): void {
    this.touch?.setVisible(visible);
  }

  sample(speedMs = 0): { drive: DriveInput; actions: FrameActions } {
    const key = this.keyboard.sample();
    const touch = this.touch?.sample();
    const pad = this.gamepad.sample(speedMs);
    this.gamepadConnected = pad.connected;
    this.gamepadId = pad.id;
    const drive: DriveInput = {
      throttle: Math.max(key.drive.throttle, touch?.drive.throttle ?? 0, pad.drive.throttle),
      brake: Math.max(key.drive.brake, touch?.drive.brake ?? 0, pad.drive.brake),
      steer: clamp(key.drive.steer + (touch?.drive.steer ?? 0) + pad.drive.steer, -1, 1),
      handbrake: key.drive.handbrake || Boolean(touch?.drive.handbrake) || pad.drive.handbrake,
      shiftUp: key.drive.shiftUp || Boolean(touch?.drive.shiftUp) || pad.drive.shiftUp,
      shiftDown: key.drive.shiftDown || Boolean(touch?.drive.shiftDown) || pad.drive.shiftDown,
      drs: Boolean(key.drive.drs) || Boolean(touch?.drive.drs) || Boolean(pad.drive.drs),
    };
    let actions = mergeActions(key.actions, touch?.actions ?? emptyFrameActions());
    actions = mergeActions(actions, pad.actions);
    actions.reset = actions.reset || this.queuedReset;
    actions.cycleCamera = actions.cycleCamera || this.queuedCamera;
    actions.toggleGarage = actions.toggleGarage || this.queuedGarage;
    actions.cycleErs = actions.cycleErs || this.queuedErs;
    actions.toggleHeadlights = actions.toggleHeadlights || this.queuedHeadlights;
    actions.cycleMfd = actions.cycleMfd || this.queuedMfd;
    actions.pause = actions.pause || this.queuedPause;
    actions.togglePitLimiter = actions.togglePitLimiter || this.queuedPitLimiter;
    this.queuedReset = false;
    this.queuedCamera = false;
    this.queuedGarage = false;
    this.queuedErs = false;
    this.queuedHeadlights = false;
    this.queuedMfd = false;
    this.queuedPause = false;
    this.queuedPitLimiter = false;
    if (!this.keyboard.drivingEnabled) {
      return { drive: emptyDriveInput(), actions };
    }
    return { drive, actions };
  }
}
