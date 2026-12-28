import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { AudioController } from "../src/audio/controller";
import {
  ENGINE_SAMPLE_CLASSES,
  ENGINE_SAMPLE_MANIFEST,
  decodeClipWithFallback,
  engineLayerMode,
  engineSampleClassFor,
  engineSampleClassForCar,
  idleLoopWeight,
  loadEngineSamplePack,
  mixEngineSamples,
  referencedEngineFiles,
  samplePlaybackRate,
} from "../src/audio/samples";
import { GLB_CAR_ROSTER, getGlbCar } from "../src/data/cars/catalog";
import type { UiClassGroup } from "../src/physics/params";

const ENGINE_DIR = resolve("public/audio/engines");

async function sha256(path: string): Promise<string> {
  const bytes = readFileSync(path);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

describe("real engine sample class mapping", () => {
  it("maps E09 Eldrynn G92 to the Porsche GT3 recording", () => {
    const e09 = getGlbCar("E09");
    expect(e09.name).toBe("Eldrynn G92");
    expect(engineSampleClassForCar(e09)).toBe("gt3_porsche");
    expect(engineSampleClassFor("lmgt3", "E09")).toBe("gt3_porsche");
  });

  it("maps Formula, prototypes, V8 GT/stock, rally, and street/drift classes", () => {
    expect(engineSampleClassFor("formula")).toBe("formula");
    expect(engineSampleClassFor("formula", "F01")).toBe("formula");
    expect(engineSampleClassFor("hypercar")).toBe("prototype");
    expect(engineSampleClassFor("lmp2")).toBe("prototype");
    expect(engineSampleClassFor("lmgt3", "E05")).toBe("gt_v8");
    expect(engineSampleClassFor("gt500")).toBe("gt_v8");
    expect(engineSampleClassFor("gt300", "S01")).toBe("gt_v8");
    expect(engineSampleClassFor("stockcup")).toBe("gt_v8");
    expect(engineSampleClassFor("truck")).toBe("gt_v8");
    expect(engineSampleClassFor("rally1")).toBe("rally_turbo");
    expect(engineSampleClassFor("rally5")).toBe("rally_turbo");
    expect(engineSampleClassFor({ uiClass: "gt300", sampleClass: "street_drift" })).toBe("street_drift");
    expect(engineSampleClassFor({ uiClass: "gt300", family: "street_drift" })).toBe("street_drift");
  });

  it("assigns every roster car to one of the six recorded classes", () => {
    const seen = new Set<string>();
    for (const car of GLB_CAR_ROSTER) {
      const sampleClass = engineSampleClassForCar(car);
      expect(ENGINE_SAMPLE_CLASSES).toContain(sampleClass);
      seen.add(sampleClass);
    }
    expect(seen.has("formula")).toBe(true);
    expect(seen.has("gt3_porsche")).toBe(true);
    expect(seen.has("prototype")).toBe(true);
    expect(seen.has("gt_v8")).toBe(true);
    expect(seen.has("rally_turbo")).toBe(true);
  });
});

describe("engine sample manifest integrity", () => {
  it("keeps every referenced OGG/MP3 clip on disk with matching size and hash", async () => {
    const files = referencedEngineFiles();
    expect(files.length).toBe(16);
    for (const file of files) {
      const path = resolve(ENGINE_DIR, file);
      expect(existsSync(path), path).toBe(true);
    }
    for (const sampleClass of ENGINE_SAMPLE_CLASSES) {
      const pack = ENGINE_SAMPLE_MANIFEST[sampleClass];
      const loopOgg = resolve(ENGINE_DIR, pack.loop.ogg);
      expect(statSync(loopOgg).size).toBe(pack.loop.bytesOgg);
      expect(await sha256(loopOgg)).toBe(pack.loop.sha256Ogg);
      expect(pack.loop.mp3).toBeTruthy();
      const loopMp3 = resolve(ENGINE_DIR, pack.loop.mp3!);
      expect(statSync(loopMp3).size).toBe(pack.loop.bytesMp3);
      expect(await sha256(loopMp3)).toBe(pack.loop.sha256Mp3);
      if (pack.idle) {
        const idleOgg = resolve(ENGINE_DIR, pack.idle.ogg);
        expect(statSync(idleOgg).size).toBe(pack.idle.bytesOgg);
        expect(await sha256(idleOgg)).toBe(pack.idle.sha256Ogg);
      }
    }
    expect(existsSync(resolve(ENGINE_DIR, "ATTRIBUTION.md"))).toBe(true);
    expect(existsSync(resolve(ENGINE_DIR, "ATTRIBUTION.json"))).toBe(true);
  });

  it("documents CC BY / CC BY-SA attribution for all six recordings", () => {
    const markdown = readFileSync(resolve(ENGINE_DIR, "ATTRIBUTION.md"), "utf8");
    const credits = readFileSync(resolve("CREDITS.md"), "utf8");
    expect(markdown).toContain("CC BY-SA 3.0");
    expect(markdown).toContain("CC BY 3.0");
    expect(markdown).toContain("Edvvc");
    expect(markdown).toContain("Tyler Riddle");
    expect(credits).toContain("CC BY-SA 3.0");
    expect(credits).toContain("Ferrari F60");
    expect(credits).toContain("Honda F20C");
  });
});

describe("sample mix and decode fallback", () => {
  it("crossfades idle to loop with RPM and raises playback rate toward redline", () => {
    expect(idleLoopWeight(0.02, 0.1, true)).toBeGreaterThan(idleLoopWeight(0.8, 0.1, true));
    expect(idleLoopWeight(0.2, 0.1, true)).toBeGreaterThan(idleLoopWeight(0.2, 1, true));
    expect(idleLoopWeight(0.2, 0.5, false)).toBe(0);
    const idle = mixEngineSamples(1800, 1800, 7800, 0.1, true);
    const high = mixEngineSamples(7400, 1800, 7800, 1, true);
    expect(idle.idleWeight).toBeGreaterThan(high.idleWeight);
    expect(high.loopWeight).toBeGreaterThan(idle.loopWeight);
    expect(high.playbackRate).toBeGreaterThan(idle.playbackRate);
    expect(high.filterHz).toBeGreaterThan(idle.filterHz);
    expect(samplePlaybackRate(1)).toBeGreaterThan(samplePlaybackRate(0));
    expect(high.filterType).toBe("bandpass");
    expect(idle.filterType).toBe("lowpass");
  });

  it("falls back from OGG decode failure to MP3, then to a missing clip", async () => {
    const fakeBuffer = { duration: 2 } as AudioBuffer;
    const fetchOk: typeof fetch = (async (url: string) => ({
      ok: true,
      arrayBuffer: async () => new TextEncoder().encode(String(url)).buffer,
    })) as unknown as typeof fetch;
    const oggFailDecode = async (data: ArrayBuffer) => {
      const label = new TextDecoder().decode(data);
      if (label.includes(".ogg")) throw new Error("ogg decode failed");
      return fakeBuffer;
    };
    const mp3 = await decodeClipWithFallback(
      ENGINE_SAMPLE_MANIFEST.gt_v8.loop,
      fetchOk as never,
      oggFailDecode,
    );
    expect(mp3?.format).toBe("mp3");

    const alwaysFail = async () => {
      throw new Error("decode failed");
    };
    const missing = await decodeClipWithFallback(
      ENGINE_SAMPLE_MANIFEST.gt3_porsche.loop,
      fetchOk as never,
      alwaysFail,
    );
    expect(missing).toBeNull();

    const pack = await loadEngineSamplePack("formula", fetchOk as never, alwaysFail);
    expect(pack).toBeNull();
    expect(engineLayerMode(false)).toBe("procedural");
    expect(engineLayerMode(true)).toBe("hybrid");
  });

  it("keeps the procedural engine when samples are unavailable in Node", () => {
    const audio = new AudioController();
    expect(audio.engineLayer).toBe("procedural");
    audio.update(
      {
        rpm: 4000,
        idleRpm: 1800,
        redlineRpm: 7800,
        throttle: 0.5,
        uiClass: "lmgt3" satisfies UiClassGroup,
        carId: "E09",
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
    expect(audio.engineLayer).toBe("procedural");
    expect(audio.sampleClass).toBe("gt3_porsche");
    audio.teardown();
  });
});
