import { describe, expect, it } from "vitest";
import { AudioController, DEFAULT_AUDIO_VOLUMES } from "../src/audio/controller";
import {
  CLASS_SYNTH,
  engineFamilyFor,
  kerbRumbleGain,
  liftAmount,
  limiterBeepHz,
  mixGain,
  peakDriveSlip,
  rpmToEngineTone,
  shiftThumpGain,
  startLightToneHz,
  surfaceScrub,
  tireScrubGain,
  windRushGain,
} from "../src/audio/math";
import type { UiClassGroup } from "../src/physics/params";

const ALL_CLASSES: UiClassGroup[] = [
  "formula",
  "hypercar",
  "lmp2",
  "lmgt3",
  "gt500",
  "gt300",
  "rally1",
  "rally2",
  "rally3",
  "rally4",
  "rally5",
  "stockcup",
  "stock2",
  "truck",
];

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

describe("class-distinct synth profiles", () => {
  it("maps every UI class onto one of the six audible families", () => {
    expect(engineFamilyFor("formula")).toBe("formula");
    expect(engineFamilyFor("hypercar")).toBe("hypercar");
    expect(engineFamilyFor("lmp2")).toBe("hypercar");
    expect(engineFamilyFor("lmgt3")).toBe("lmgt3");
    expect(engineFamilyFor("gt500")).toBe("supergt");
    expect(engineFamilyFor("gt300")).toBe("supergt");
    expect(engineFamilyFor("rally1")).toBe("rally");
    expect(engineFamilyFor("rally5")).toBe("rally");
    expect(engineFamilyFor("stockcup")).toBe("stock");
    expect(engineFamilyFor("truck")).toBe("stock");
    for (const uiClass of ALL_CLASSES) {
      expect(CLASS_SYNTH[uiClass].family).toBe(engineFamilyFor(uiClass));
    }
  });

  it("gives Formula a high-rev scream and a shorter upshift cut than Stock", () => {
    const formula = CLASS_SYNTH.formula;
    const stock = CLASS_SYNTH.stockcup;
    expect(formula.redlineHz).toBeGreaterThan(stock.redlineHz);
    expect(formula.harmonic4Gain).toBeGreaterThan(stock.harmonic4Gain);
    expect(formula.shiftCutS).toBeLessThan(stock.shiftCutS);
    expect(formula.brightness).toBeGreaterThan(stock.brightness);
    const scream = rpmToEngineTone(11800, 4000, 12500, 1, "formula");
    const rumble = rpmToEngineTone(7000, 1200, 7800, 1, "stockcup");
    expect(scream.harmonic4).toBeGreaterThan(rumble.harmonic4);
    expect(scream.family).toBe("formula");
    expect(rumble.lowEnd).toBeGreaterThan(scream.lowEnd);
  });

  it("adds Hypercar hybrid whine from ERS deploy and keeps LMP2 without it", () => {
    expect(CLASS_SYNTH.hypercar.hybridWhine).toBe(true);
    expect(CLASS_SYNTH.lmp2.hybridWhine).toBe(false);
    const idle = rpmToEngineTone(4000, 1800, 8600, 0.4, "hypercar", { ersDeployW: 0 });
    const deploy = rpmToEngineTone(4000, 1800, 8600, 0.4, "hypercar", { ersDeployW: 180000 });
    expect(deploy.hybridGain).toBeGreaterThan(idle.hybridGain);
    expect(deploy.hybridHz).toBeGreaterThan(800);
    const lmp2 = rpmToEngineTone(4000, 2000, 9000, 0.8, "lmp2", { ersDeployW: 180000 });
    expect(lmp2.hybridGain).toBe(0);
  });

  it("flags LMGT3/SuperGT crackle, Rally turbo flutter, and Stock low-end rumble", () => {
    expect(CLASS_SYNTH.lmgt3.crackleOnLift).toBe(true);
    expect(CLASS_SYNTH.gt500.crackleOnLift).toBe(true);
    expect(CLASS_SYNTH.rally1.turbo).toBe(true);
    expect(CLASS_SYNTH.rally1.wastegateFlutter).toBe(true);
    expect(CLASS_SYNTH.stockcup.lowEnd).toBeGreaterThan(CLASS_SYNTH.formula.lowEnd);
    const lift = liftAmount(0.05, 0.9);
    expect(lift).toBeGreaterThan(0.5);
    const gtLift = rpmToEngineTone(5200, 1600, 7800, 0.05, "lmgt3", { previousThrottle: 0.92 });
    const gtHold = rpmToEngineTone(5200, 1600, 7800, 0.9, "lmgt3", { previousThrottle: 0.9 });
    expect(gtLift.crackleGain).toBeGreaterThan(gtHold.crackleGain);
    const rallyLift = rpmToEngineTone(4800, 1500, 7500, 0.04, "rally1", { previousThrottle: 0.95 });
    const rallyHold = rpmToEngineTone(4800, 1500, 7500, 0.95, "rally1", { previousThrottle: 0.95 });
    expect(rallyLift.wastegateGain).toBeGreaterThan(rallyHold.wastegateGain);
    expect(rallyHold.turboGain).toBeGreaterThan(0);
  });
});

describe("surface tire scrub and tactile layers", () => {
  it("changes scrub character with surface and wetness", () => {
    const asphalt = surfaceScrub(0.22, 0.12, "asphalt", 0, 28);
    const gravel = surfaceScrub(0.22, 0.12, "gravel", 0, 28);
    const dirt = surfaceScrub(0.22, 0.12, "dirt", 0, 28);
    const snow = surfaceScrub(0.22, 0.12, "snow", 0, 28);
    const wet = surfaceScrub(0.22, 0.12, "asphalt", 0.8, 28);
    expect(asphalt.kind).toBe("squeal");
    expect(gravel.kind).toBe("crunch");
    expect(dirt.kind).toBe("crunch");
    expect(snow.kind).toBe("hush");
    expect(wet.kind).toBe("hiss");
    expect(asphalt.filterHz).toBeGreaterThan(gravel.filterHz);
    expect(snow.gain).toBeLessThan(asphalt.gain);
    expect(wet.filterHz).toBeGreaterThan(snow.filterHz);
    expect(surfaceScrub(0, 0, "asphalt", 0, 10).gain).toBe(0);
  });

  it("maps shift thump, kerb rumble, wind rush, and peak wheel slip", () => {
    expect(shiftThumpGain(true, "formula")).toBeGreaterThan(shiftThumpGain(false, "formula"));
    expect(shiftThumpGain(true, "stock")).toBeGreaterThan(shiftThumpGain(true, "formula"));
    expect(kerbRumbleGain(true, 32)).toBeGreaterThan(kerbRumbleGain(false, 32));
    expect(kerbRumbleGain(true, 40)).toBeGreaterThan(kerbRumbleGain(true, 8));
    expect(windRushGain(12)).toBeLessThan(windRushGain(55));
    expect(windRushGain(0)).toBe(0);
    const peak = peakDriveSlip([
      { slipRatio: 0.02, slipAngleRad: 0.01 },
      { slipRatio: -0.31, slipAngleRad: 0.18 },
      { slipRatio: 0.04, slipAngleRad: -0.05 },
      { slipRatio: 0.01, slipAngleRad: 0.02 },
    ]);
    expect(peak.slipRatio).toBeCloseTo(-0.31, 5);
    expect(peak.slipAngleRad).toBeCloseTo(0.18, 5);
  });
});
