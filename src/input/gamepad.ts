import { clamp } from "../core/units";
import { emptyDriveInput, emptyFrameActions, type DriveInput, type FrameActions } from "./types";

export interface GamepadCalibration {
  steerDeadzone01: number;
  steerSensitivityExp: number;
  speedSteerDamping: number;
}

export const DEFAULT_GAMEPAD_CALIBRATION: GamepadCalibration = {
  steerDeadzone01: 0.05,
  steerSensitivityExp: 1.3,
  speedSteerDamping: 0.35,
};

export interface GamepadSample {
  connected: boolean;
  id: string;
  drive: DriveInput;
  actions: FrameActions;
}

function applyDeadzone(value: number, deadzone: number): number {
  const mag = Math.abs(value);
  if (mag < deadzone) return 0;
  const scaled = (mag - deadzone) / Math.max(1e-6, 1 - deadzone);
  return Math.sign(value) * scaled;
}

function applyCurve(value: number, exp: number): number {
  const mag = Math.abs(value);
  return Math.sign(value) * mag ** Math.max(0.2, exp);
}

function buttonPressed(pad: Gamepad, index: number): boolean {
  return Boolean(pad.buttons[index]?.pressed);
}

function buttonValue(pad: Gamepad, index: number): number {
  return pad.buttons[index]?.value ?? 0;
}

export class GamepadInput {
  calibration: GamepadCalibration = { ...DEFAULT_GAMEPAD_CALIBRATION };
  connected = false;
  id = "";
  private prevButtons: boolean[] = [];

  sample(speedMs = 0): GamepadSample {
    const pads = typeof navigator !== "undefined" && navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = [...pads].find((entry) => entry && entry.connected) ?? null;
    if (!pad) {
      this.connected = false;
      this.id = "";
      this.prevButtons = [];
      return { connected: false, id: "", drive: emptyDriveInput(), actions: emptyFrameActions() };
    }
    this.connected = true;
    this.id = pad.id;
    const rawSteer = applyDeadzone(pad.axes[0] ?? 0, this.calibration.steerDeadzone01);
    const curved = applyCurve(rawSteer, this.calibration.steerSensitivityExp);
    const damp = 1 - clamp(speedMs / 90, 0, 1) * this.calibration.speedSteerDamping;
    // Standard mapping: left stick +X is right, Diao +steer is left.
    const steer = clamp(-curved * damp, -1, 1);
    const throttle = Math.max(buttonValue(pad, 7), buttonPressed(pad, 0) ? 1 : 0);
    const brake = Math.max(buttonValue(pad, 6), buttonPressed(pad, 1) ? 1 : 0);
    const pressed = pad.buttons.map((button) => button.pressed);
    const edge = (index: number) => Boolean(pressed[index]) && !this.prevButtons[index];
    const actions: FrameActions = {
      reset: false,
      cycleCamera: edge(2),
      toggleGarage: false,
      cycleErs: edge(3),
      toggleHeadlights: false,
      cycleMfd: edge(8),
      pause: edge(9),
      mfdAdjust: edge(15) ? 1 : edge(14) ? -1 : 0,
      togglePitLimiter: edge(11),
    };
    const drive: DriveInput = {
      throttle: clamp(throttle, 0, 1),
      brake: clamp(brake, 0, 1),
      steer,
      handbrake: buttonPressed(pad, 10),
      shiftUp: edge(5),
      shiftDown: edge(4),
    };
    this.prevButtons = pressed;
    return { connected: true, id: pad.id, drive, actions };
  }
}

/** Pure helper for tests: convert a synthetic axis sample into Diao steer. */
export function steerFromGamepadAxis(axisX: number, calibration: GamepadCalibration = DEFAULT_GAMEPAD_CALIBRATION): number {
  const raw = applyDeadzone(axisX, calibration.steerDeadzone01);
  const steer = clamp(-applyCurve(raw, calibration.steerSensitivityExp), -1, 1);
  return steer === 0 ? 0 : steer;
}
