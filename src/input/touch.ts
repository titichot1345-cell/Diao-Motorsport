import { clamp } from "../core/units";
import { emptyFrameActions, type DriveInput, type FrameActions } from "./types";

export class TouchControls {
  readonly root: HTMLElement;
  private steer = 0;
  private throttle = 0;
  private brake = 0;
  private handbrake = false;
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
  private steerPointer: number | null = null;

  constructor(host: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "touch-controls";
    this.root.setAttribute("data-role", "touch-controls");
    this.root.append(
      this.steerPad(),
      this.actionRow(),
      this.pedalRow(),
    );
    host.appendChild(this.root);
    this.bind();
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  private steerPad(): HTMLElement {
    const pad = document.createElement("div");
    pad.className = "touch-steer";
    pad.dataset.role = "steer";
    const knob = document.createElement("div");
    knob.className = "touch-knob";
    knob.dataset.role = "knob";
    const label = document.createElement("span");
    label.textContent = "STEER";
    pad.append(knob, label);
    return pad;
  }

  private actionRow(): HTMLElement {
    const row = document.createElement("div");
    row.className = "touch-actions";
    const buttons: Array<[string, string]> = [
      ["pause", "PAUSE"],
      ["camera", "CAM"],
      ["mfd", "MFD"],
      ["ers", "ERS"],
      ["lights", "LIGHTS"],
      ["pit-limiter", "PIT LIM"],
      ["shift-up", "▲"],
      ["shift-down", "▼"],
      ["reset", "RESET"],
    ];
    for (const [act, label] of buttons) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.act = act;
      button.textContent = label;
      row.appendChild(button);
    }
    return row;
  }

  private pedalRow(): HTMLElement {
    const row = document.createElement("div");
    row.className = "touch-pedals";
    const brake = document.createElement("button");
    brake.type = "button";
    brake.className = "pedal brake";
    brake.dataset.act = "brake";
    brake.textContent = "BRAKE";
    const throttle = document.createElement("button");
    throttle.type = "button";
    throttle.className = "pedal throttle";
    throttle.dataset.act = "throttle";
    throttle.textContent = "GAS";
    row.append(brake, throttle);
    return row;
  }

  private bind(): void {
    const steerPad = this.root.querySelector<HTMLElement>("[data-role=steer]");
    const knob = this.root.querySelector<HTMLElement>("[data-role=knob]");
    if (!steerPad || !knob) return;

    const setSteerFromEvent = (event: PointerEvent) => {
      const rect = steerPad.getBoundingClientRect();
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.steer = clamp(-nx, -1, 1);
      knob.style.transform = `translate(${-this.steer * 36}px, 0)`;
    };

    steerPad.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      this.steerPointer = event.pointerId;
      steerPad.setPointerCapture(event.pointerId);
      setSteerFromEvent(event);
    });
    steerPad.addEventListener("pointermove", (event) => {
      if (this.steerPointer !== event.pointerId) return;
      setSteerFromEvent(event);
    });
    const endSteer = (event: PointerEvent) => {
      if (this.steerPointer !== event.pointerId) return;
      this.steerPointer = null;
      this.steer = 0;
      knob.style.transform = "translate(0, 0)";
    };
    steerPad.addEventListener("pointerup", endSteer);
    steerPad.addEventListener("pointercancel", endSteer);
    steerPad.addEventListener("lostpointercapture", endSteer);

    const hold = (selector: string, on: () => void, off: () => void) => {
      const el = this.root.querySelector<HTMLElement>(selector);
      if (!el) return;
      el.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        el.setPointerCapture(event.pointerId);
        on();
      });
      const release = () => off();
      el.addEventListener("pointerup", release);
      el.addEventListener("pointercancel", release);
      el.addEventListener("lostpointercapture", release);
    };

    hold("[data-act=throttle]", () => {
      this.throttle = 1;
    }, () => {
      this.throttle = 0;
    });
    hold("[data-act=brake]", () => {
      this.brake = 1;
    }, () => {
      this.brake = 0;
    });

    this.root.querySelector("[data-act=reset]")?.addEventListener("click", () => {
      this.resetQueued = true;
    });
    this.root.querySelector("[data-act=camera]")?.addEventListener("click", () => {
      this.cameraQueued = true;
    });
    this.root.querySelector("[data-act=mfd]")?.addEventListener("click", () => {
      this.mfdQueued = true;
    });
    this.root.querySelector("[data-act=pause]")?.addEventListener("click", () => {
      this.pauseQueued = true;
    });
    this.root.querySelector("[data-act=ers]")?.addEventListener("click", () => {
      this.ersQueued = true;
    });
    this.root.querySelector("[data-act=lights]")?.addEventListener("click", () => {
      this.headlightsQueued = true;
    });
    this.root.querySelector("[data-act=pit-limiter]")?.addEventListener("click", () => {
      this.pitLimiterQueued = true;
    });
    this.root.querySelector("[data-act=shift-up]")?.addEventListener("click", () => {
      this.shiftUpQueued = true;
    });
    this.root.querySelector("[data-act=shift-down]")?.addEventListener("click", () => {
      this.shiftDownQueued = true;
    });
  }

  sample(): { drive: DriveInput; actions: FrameActions } {
    const actions: FrameActions = {
      ...emptyFrameActions(),
      reset: this.resetQueued,
      cycleCamera: this.cameraQueued,
      toggleGarage: this.garageQueued,
      cycleErs: this.ersQueued,
      toggleHeadlights: this.headlightsQueued,
      cycleMfd: this.mfdQueued,
      pause: this.pauseQueued,
      togglePitLimiter: this.pitLimiterQueued,
    };
    const drive: DriveInput = {
      throttle: this.throttle,
      brake: this.brake,
      steer: this.steer,
      handbrake: this.handbrake,
      shiftUp: this.shiftUpQueued,
      shiftDown: this.shiftDownQueued,
      drs: false,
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
    return { drive, actions };
  }
}

export function prefersTouchControls(): boolean {
  return window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 900;
}
