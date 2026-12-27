import { clamp } from "../core/units";
import type { DriveInput, FrameActions } from "./types";

export class TouchControls {
  readonly root: HTMLElement;
  private steer = 0;
  private throttle = 0;
  private brake = 0;
  private handbrake = false;
  private resetQueued = false;
  private cameraQueued = false;
  private steerPointer: number | null = null;

  constructor(host: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "touch-controls";
    this.root.innerHTML = `
      <div class="touch-steer" data-role="steer">
        <div class="touch-knob" data-role="knob"></div>
        <span>STEER</span>
      </div>
      <div class="touch-actions">
        <button type="button" data-act="camera">CAM</button>
        <button type="button" data-act="reset">RESET</button>
        <button type="button" data-act="handbrake">HB</button>
      </div>
      <div class="touch-pedals">
        <button type="button" class="pedal brake" data-act="brake">BRAKE</button>
        <button type="button" class="pedal throttle" data-act="throttle">GO</button>
      </div>
    `;
    host.appendChild(this.root);
    this.bind();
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

    const capturePointer = (el: HTMLElement, pointerId: number) => {
      try {
        el.setPointerCapture(pointerId);
      } catch {
        /* Capture is optional; leave, cancel, and window pointerup still release. */
      }
    };

    steerPad.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      this.steerPointer = event.pointerId;
      capturePointer(steerPad, event.pointerId);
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
    steerPad.addEventListener("pointerleave", endSteer);
    steerPad.addEventListener("lostpointercapture", endSteer);
    window.addEventListener("pointerup", endSteer);
    window.addEventListener("pointercancel", endSteer);

    const hold = (selector: string, on: () => void, off: () => void) => {
      const el = this.root.querySelector<HTMLElement>(selector);
      if (!el) return;
      let activePointerId: number | null = null;
      const release = (event?: PointerEvent) => {
        if (activePointerId == null) return;
        if (event && event.pointerId !== activePointerId) return;
        activePointerId = null;
        off();
      };
      el.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        activePointerId = event.pointerId;
        capturePointer(el, event.pointerId);
        on();
      });
      el.addEventListener("pointerup", release);
      el.addEventListener("pointercancel", release);
      el.addEventListener("pointerleave", release);
      el.addEventListener("lostpointercapture", release);
      window.addEventListener("pointerup", release);
      window.addEventListener("pointercancel", release);
      window.addEventListener("blur", () => release());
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
    hold("[data-act=handbrake]", () => {
      this.handbrake = true;
    }, () => {
      this.handbrake = false;
    });

    this.root.querySelector("[data-act=reset]")?.addEventListener("click", () => {
      this.resetQueued = true;
    });
    this.root.querySelector("[data-act=camera]")?.addEventListener("click", () => {
      this.cameraQueued = true;
    });
  }

  sample(): { drive: DriveInput; actions: FrameActions } {
    const actions = { reset: this.resetQueued, cycleCamera: this.cameraQueued };
    this.resetQueued = false;
    this.cameraQueued = false;
    return {
      drive: {
        throttle: this.throttle,
        brake: this.brake,
        steer: this.steer,
        handbrake: this.handbrake,
      },
      actions,
    };
  }
}

export function prefersTouchControls(): boolean {
  return window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 900;
}
