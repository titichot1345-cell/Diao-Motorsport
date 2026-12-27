import { describe, expect, it } from "vitest";
import { AudioController, DEFAULT_AUDIO_VOLUMES } from "../src/audio/controller";
import {
  limiterBeepHz,
  mixGain,
  rpmToEngineTone,
  startLightToneHz,
  tireScrubGain,
} from "../src/audio/math";

describe("procedural audio math and controller state", () => {
  it("maps RPM and class to an estimated engine tone without audio hardware", () => {
    const idle = rpmToEngineTone(1800, 1800, 7800, 0, "formula");
    const high = rpmToEngineTone(7400, 1800, 7800, 1, "formula");
    const gt = rpmToEngineTone(7400, 1800, 7800, 1, "lmgt3");
    expect(high.fundamentalHz).toBeGreaterThan(idle.fundamentalHz);
    expect(high.filterHz).toBeGreaterThan(idle.filterHz);
    expect(high.fundamentalHz).toBeGreaterThan(gt.fundamentalHz);
    expect(tireScrubGain(0.2, 0.1)).toBeGreaterThan(0);
    expect(limiterBeepHz(true, 0)).toBe(880);
    expect(limiterBeepHz(false, 0)).toBe(0);
    expect(startLightToneHz(5, false)).toBeGreaterThan(startLightToneHz(1, false));
    expect(startLightToneHz(0, true)).toBe(660);
  });

  it("keeps mute and volume math safe and constructs a controller in Node", () => {
    expect(mixGain(0.8, 0.5, false)).toBeCloseTo(0.4, 5);
    expect(mixGain(0.8, 0.5, true)).toBe(0);
    const audio = new AudioController();
    expect(audio.volumes).toEqual(DEFAULT_AUDIO_VOLUMES);
    audio.setVolumes({ muted: true, master: 0.2 });
    expect(audio.volumes.muted).toBe(true);
    audio.update(
      {
        rpm: 4000,
        idleRpm: 1800,
        redlineRpm: 7800,
        throttle: 0.5,
        uiClass: "hypercar",
        slipRatio: 0,
        slipAngleRad: 0,
        rain01: 0,
        speedMS: 20,
        limiterOn: false,
        timeS: 1,
        lightsLit: 0,
        lightsOut: false,
        onKerb: false,
      },
      3,
    );
    audio.teardown();
    expect(audio.unlocked).toBe(false);
  });
});
