import { describe, expect, it } from "vitest";
import {
  cameraModeForReplay,
  createReplayViewerState,
  scrubReplay,
  setReplayCamera,
  setReplaySpeed,
  stepReplayViewer,
  toggleReplayPlaying,
} from "../src/replay/viewer";

describe("replay viewer transport", () => {
  it("plays, pauses, scrubs, and changes speed", () => {
    let state = createReplayViewerState(10, "chase");
    state = stepReplayViewer(state, 0.5);
    expect(state.timeS).toBeCloseTo(0.5, 6);
    state = setReplaySpeed(state, 4);
    state = stepReplayViewer(state, 0.5);
    expect(state.timeS).toBeCloseTo(2.5, 6);
    state = toggleReplayPlaying(state);
    state = stepReplayViewer(state, 1);
    expect(state.timeS).toBeCloseTo(2.5, 6);
    state = scrubReplay(state, 7.25);
    expect(state.playing).toBe(false);
    expect(state.timeS).toBeCloseTo(7.25, 6);
    state = setReplaySpeed(state, 0.25);
    expect(state.speed).toBe(0.25);
  });

  it("switches replay cameras including trackside TV and orbit", () => {
    let state = createReplayViewerState(4, "chase");
    state = setReplayCamera(state, "tv");
    expect(state.camera).toBe("tv");
    expect(cameraModeForReplay(state.camera)).toBe("tv");
    state = setReplayCamera(state, "cockpit");
    expect(cameraModeForReplay(state.camera)).toBe("cockpit");
    state = setReplayCamera(state, "orbit");
    expect(cameraModeForReplay(state.camera)).toBe("orbit");
    state = setReplayCamera(state, "hood");
    expect(state.camera).toBe("orbit");
  });
});
