import { clamp } from "../core/units";
import type { DriveInput, FrameActions } from "./types";

const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

type EditableLike = {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
  parentElement?: EditableLike | null;
};

export function isEditableKeyboardTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof target !== "object") return false;
  let node: EditableLike | null = target as EditableLike;
  while (node) {
    const tag = typeof node.tagName === "string" ? node.tagName.toUpperCase() : "";
    if (EDITABLE_TAGS.has(tag)) return true;
    if (node.isContentEditable) return true;
    const editable = node.getAttribute?.("contenteditable");
    if (editable === "" || editable === "true" || editable === "plaintext-only") return true;
    node = node.parentElement ?? null;
  }
  return false;
}

export function shouldIgnoreGameHotkeys(event: Pick<KeyboardEvent, "target">): boolean {
  if (isEditableKeyboardTarget(event.target)) return true;
  if (typeof document !== "undefined" && isEditableKeyboardTarget(document.activeElement)) return true;
  return false;
}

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
  "KeyT",
  "KeyF",
  "Digit1",
  "Digit2",
  "Digit3",
  "Digit4",
  "Digit5",
  "Digit6",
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
  private racingLineQueued = false;
  private absQueued = false;
  private tcQueued = false;
  private espQueued = false;
  private steerAssistQueued = false;
  private brakeAssistQueued = false;
  private gearboxQueued = false;
  private shiftUpQueued = false;
  private shiftDownQueued = false;
  private mfdAdjustQueued: -1 | 0 | 1 = 0;
  drivingEnabled = true;

  constructor(target: Pick<Window, "addEventListener"> = window) {
    target.addEventListener("keydown", this.onKeyDown as EventListener);
    target.addEventListener("keyup", this.onKeyUp as EventListener);
    target.addEventListener("blur", this.onBlur);
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (shouldIgnoreGameHotkeys(event)) {
      this.down.clear();
      return;
    }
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
    if (event.code === "KeyT") this.racingLineQueued = true;
    if (event.code === "Digit1") this.absQueued = true;
    if (event.code === "Digit2") this.tcQueued = true;
    if (event.code === "Digit3") this.espQueued = true;
    if (event.code === "Digit4") this.steerAssistQueued = true;
    if (event.code === "Digit5") this.brakeAssistQueued = true;
    if (event.code === "Digit6") this.gearboxQueued = true;
    if (event.code === "KeyQ" || event.code === "BracketRight") this.shiftUpQueued = true;
    if (event.code === "KeyZ" || event.code === "BracketLeft") this.shiftDownQueued = true;
    if (event.code === "BracketRight" && event.shiftKey) this.mfdAdjustQueued = 1;
    if (event.code === "BracketLeft" && event.shiftKey) this.mfdAdjustQueued = -1;
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (shouldIgnoreGameHotkeys(event)) {
      this.down.delete(event.code);
      return;
    }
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
      toggleRacingLine: this.racingLineQueued,
      toggleAbs: this.absQueued,
      toggleTc: this.tcQueued,
      toggleEsp: this.espQueued,
      toggleSteerAssist: this.steerAssistQueued,
      toggleBrakeAssist: this.brakeAssistQueued,
      toggleGearbox: this.gearboxQueued,
    };
    const drive: DriveInput = {
      throttle,
      brake,
      steer: clamp(steer, -1, 1),
      handbrake: this.drivingEnabled && this.down.has("Space"),
      shiftUp: this.shiftUpQueued,
      shiftDown: this.shiftDownQueued,
      drs: this.drivingEnabled && this.down.has("KeyF"),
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
    this.racingLineQueued = false;
    this.absQueued = false;
    this.tcQueued = false;
    this.espQueued = false;
    this.steerAssistQueued = false;
    this.brakeAssistQueued = false;
    this.gearboxQueued = false;
    this.pitLimiterQueued = false;
    return { drive, actions };
  }
}
