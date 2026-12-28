import { describe, expect, it } from "vitest";
import { KeyboardInput, isEditableKeyboardTarget, shouldIgnoreGameHotkeys } from "../../src/input/keyboard";

type FakeTarget = {
  tagName?: string;
  isContentEditable?: boolean;
  type?: string;
};

function fakeEvent(
  code: string,
  target: FakeTarget | null,
  extras: Partial<{ repeat: boolean; key: string }> = {},
): KeyboardEvent & { defaultPrevented: boolean } {
  let prevented = false;
  const event = {
    code,
    key: extras.key ?? code,
    repeat: extras.repeat ?? false,
    target,
    shiftKey: false,
    preventDefault() {
      prevented = true;
    },
    get defaultPrevented() {
      return prevented;
    },
  };
  return event as unknown as KeyboardEvent & { defaultPrevented: boolean };
}

function createListenerTarget() {
  const listeners = new Map<string, Set<(event: KeyboardEvent) => void>>();
  return {
    addEventListener(type: string, listener: (event: KeyboardEvent) => void) {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    },
    dispatch(type: string, event: KeyboardEvent) {
      for (const listener of listeners.get(type) ?? []) listener(event);
    },
  };
}

describe("editable keyboard target detection", () => {
  it("treats input, textarea, select, and contenteditable as typing targets", () => {
    expect(isEditableKeyboardTarget({ tagName: "INPUT" } as unknown as EventTarget)).toBe(true);
    expect(isEditableKeyboardTarget({ tagName: "TEXTAREA" } as unknown as EventTarget)).toBe(true);
    expect(isEditableKeyboardTarget({ tagName: "SELECT" } as unknown as EventTarget)).toBe(true);
    expect(isEditableKeyboardTarget({ tagName: "DIV", isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(isEditableKeyboardTarget({ tagName: "BUTTON" } as unknown as EventTarget)).toBe(false);
    expect(isEditableKeyboardTarget(null)).toBe(false);
  });

  it("ignores game hotkeys when the event target is a search field", () => {
    const input = { tagName: "INPUT", type: "search" } as unknown as EventTarget;
    expect(shouldIgnoreGameHotkeys({ target: input } as KeyboardEvent)).toBe(true);
    expect(shouldIgnoreGameHotkeys({ target: { tagName: "CANVAS" } as unknown as EventTarget } as KeyboardEvent)).toBe(
      false,
    );
  });
});

describe("KeyboardInput hotkey guard", () => {
  it("does not preventDefault or queue actions while typing hotkey letters in an input", () => {
    const host = createListenerTarget();
    const keyboard = new KeyboardInput(host as unknown as Window);
    const input = { tagName: "INPUT", type: "search" };
    for (const code of ["KeyW", "KeyA", "KeyS", "KeyD", "KeyC", "KeyR", "KeyP"]) {
      const event = fakeEvent(code, input);
      host.dispatch("keydown", event);
      expect(event.defaultPrevented).toBe(false);
    }
    const sample = keyboard.sample();
    expect(sample.drive.throttle).toBe(0);
    expect(sample.drive.brake).toBe(0);
    expect(sample.drive.steer).toBe(0);
    expect(sample.actions.cycleCamera).toBe(false);
    expect(sample.actions.reset).toBe(false);
    expect(sample.actions.pause).toBe(false);
  });

  it("still captures driving keys when the canvas has focus", () => {
    const host = createListenerTarget();
    const keyboard = new KeyboardInput(host as unknown as Window);
    keyboard.drivingEnabled = true;
    const canvas = { tagName: "CANVAS" };
    const down = fakeEvent("KeyW", canvas);
    host.dispatch("keydown", down);
    expect(down.defaultPrevented).toBe(true);
    expect(keyboard.sample().drive.throttle).toBe(1);
  });
});
