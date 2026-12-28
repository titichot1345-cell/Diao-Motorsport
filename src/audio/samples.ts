/**
 * Real recorded engine-loop mapping, mix math, and decode fallback.
 * Safe to import in Node. Pitch and filter curves are **estimated**.
 */

import { getGlbCar, isGlbCarId, type GlbCarRecord } from "../data/cars/catalog";
import type { UiClassGroup } from "../physics/params";

export type EngineSampleClass =
  | "formula"
  | "gt3_porsche"
  | "prototype"
  | "gt_v8"
  | "rally_turbo"
  | "street_drift";

export type EngineLayerMode = "procedural" | "hybrid";

export interface EngineClipFiles {
  ogg: string;
  mp3?: string;
  sha256Ogg: string;
  sha256Mp3?: string;
  bytesOgg: number;
  bytesMp3?: number;
}

export interface EngineSamplePack {
  sampleClass: EngineSampleClass;
  vehicle: string;
  license: string;
  loop: EngineClipFiles;
  idle?: EngineClipFiles;
}

export interface EngineSampleCarRef {
  uiClass: UiClassGroup;
  carId?: string;
  family?: string;
  sampleClass?: EngineSampleClass;
}

export interface SampleMix {
  normalizedRpm: number;
  idleWeight: number;
  loopWeight: number;
  playbackRate: number;
  filterHz: number;
  filterQ: number;
  filterType: "lowpass" | "bandpass";
  gain: number;
}

export interface FetchLike {
  (url: string): Promise<{ ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }>;
}

export interface DecodeLike {
  (data: ArrayBuffer): Promise<AudioBuffer>;
}

export interface DecodedClip {
  buffer: AudioBuffer;
  format: "ogg" | "mp3";
  url: string;
}

export interface LoadedEnginePack {
  sampleClass: EngineSampleClass;
  loop: DecodedClip;
  idle: DecodedClip | null;
}

export const ENGINE_AUDIO_DIR = "audio/engines";

export const ENGINE_SAMPLE_CLASSES: readonly EngineSampleClass[] = [
  "formula",
  "gt3_porsche",
  "prototype",
  "gt_v8",
  "rally_turbo",
  "street_drift",
];

const PORSCHE_FLAT6_IDS = new Set(["E09", "S15"]);
const STREET_DRIFT_IDS = new Set<string>();

export const ENGINE_SAMPLE_MANIFEST: Record<EngineSampleClass, EngineSamplePack> = {
  formula: {
    sampleClass: "formula",
    vehicle: "Ferrari F60 (2009), Formula One V8",
    license: "CC BY-SA 3.0",
    loop: {
      ogg: "formula_loop.ogg",
      mp3: "formula_loop.mp3",
      sha256Ogg: "1daa12f20e110c19e6bd3d74492612f5e6ee99b17c467e995df792ecebc7ac78",
      sha256Mp3: "640a11d6806ea66b93250210b7f3d6f10d3b6631258cfcfc0ecc48cafe45f9a4",
      bytesOgg: 24818,
      bytesMp3: 25748,
    },
    idle: {
      ogg: "formula_idle.ogg",
      sha256Ogg: "d973dd019633342e862058f47c2d7d9f519260ee399b879de0fed948c8b3cb02",
      bytesOgg: 21711,
    },
  },
  gt3_porsche: {
    sampleClass: "gt3_porsche",
    vehicle: "Porsche 997 GT3 RS (2009), flat-6",
    license: "CC BY-SA 3.0",
    loop: {
      ogg: "gt3_porsche_loop.ogg",
      mp3: "gt3_porsche_loop.mp3",
      sha256Ogg: "42fb28630ef7335faf2f16407bf4e0bd96b65abf31b4b4a3ad4f63cda9e149f3",
      sha256Mp3: "32387b9f89605a67b13bad0ed9f80efa8ce3c1b6e4bc26195ee6df70436c9fce",
      bytesOgg: 24770,
      bytesMp3: 27629,
    },
  },
  prototype: {
    sampleClass: "prototype",
    vehicle: "Porsche 956B (1984), Le Mans prototype",
    license: "CC BY-SA 3.0",
    loop: {
      ogg: "prototype_loop.ogg",
      mp3: "prototype_loop.mp3",
      sha256Ogg: "bc7cf79a91752ef6e8fa30e7f0a66cc38e8ec6284f5d5e42ea9ef9c0b9866a8c",
      sha256Mp3: "6b7574d981618a73ab2600844c08fd1ff103319105090381b21b44d987727525",
      bytesOgg: 23989,
      bytesMp3: 25748,
    },
    idle: {
      ogg: "prototype_idle.ogg",
      sha256Ogg: "7450bfd74f01e4b16f75f57064691c9a5240103e8a5054c964b1c5b308ef92aa",
      bytesOgg: 22547,
    },
  },
  gt_v8: {
    sampleClass: "gt_v8",
    vehicle: "Ferrari F430 GT (2010), LM GT2 V8",
    license: "CC BY-SA 3.0",
    loop: {
      ogg: "gt_v8_loop.ogg",
      mp3: "gt_v8_loop.mp3",
      sha256Ogg: "4b36cfc3a02d284a5263aee53ac158e76ebe44b3ec0e9c1c16c6dedf57701068",
      sha256Mp3: "9b34021da225ed8b8068ca1efa7dbbf1b77cc1a360511ae77b0b75851308d9f5",
      bytesOgg: 24318,
      bytesMp3: 26062,
    },
  },
  rally_turbo: {
    sampleClass: "rally_turbo",
    vehicle: "Audi Sport Quattro S1 (1985), Group B turbo rally car",
    license: "CC BY-SA 3.0",
    loop: {
      ogg: "rally_turbo_loop.ogg",
      mp3: "rally_turbo_loop.mp3",
      sha256Ogg: "4898c0f3931727027f787bb2973af115dd370d8d3f09db2d4fb897081ee31ef8",
      sha256Mp3: "95409171a5298247c07b0c40253c8b1446581e0756bf1602b2862e9be93669d0",
      bytesOgg: 29263,
      bytesMp3: 28256,
    },
    idle: {
      ogg: "rally_turbo_idle.ogg",
      sha256Ogg: "e17af4888573cc58f95202a7a21c8e689a07edf0726fa22df7775f2893dd3e2d",
      bytesOgg: 27016,
    },
  },
  street_drift: {
    sampleClass: "street_drift",
    vehicle: "Honda F20C (2002), high-revving inline-4",
    license: "CC BY 3.0",
    loop: {
      ogg: "street_drift_loop.ogg",
      mp3: "street_drift_loop.mp3",
      sha256Ogg: "2f25a837360d2cd610ede23502c06b3ffd01bad172fc8cfb5be5a15037383401",
      sha256Mp3: "c7ca06bdc7f60de351fe1fd251e5b05de50a9f1c731c3aed5ec1012e13d0f91a",
      bytesOgg: 28860,
      bytesMp3: 36093,
    },
    idle: {
      ogg: "street_drift_idle.ogg",
      sha256Ogg: "86f0be57d3a13247a0718824c196f8fb97d7d5d6810c361802acd3fd473116f0",
      bytesOgg: 27976,
    },
  },
};

function publicBase(baseUrl = import.meta.env.BASE_URL || "./"): string {
  return baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
}

export function engineAssetUrl(file: string, baseUrl = import.meta.env.BASE_URL || "./"): string {
  return `${publicBase(baseUrl)}${ENGINE_AUDIO_DIR}/${file}`;
}

export function referencedEngineFiles(): string[] {
  const files = new Set<string>();
  for (const pack of Object.values(ENGINE_SAMPLE_MANIFEST)) {
    files.add(pack.loop.ogg);
    if (pack.loop.mp3) files.add(pack.loop.mp3);
    if (pack.idle) {
      files.add(pack.idle.ogg);
      if (pack.idle.mp3) files.add(pack.idle.mp3);
    }
  }
  return [...files].sort();
}

function familyOf(carId: string | undefined, family: string | undefined): string | undefined {
  if (family) return family;
  if (carId && isGlbCarId(carId)) return getGlbCar(carId).family;
  return undefined;
}

function looksLikeStreetDrift(carId: string | undefined, family: string | undefined): boolean {
  if (carId && STREET_DRIFT_IDS.has(carId)) return true;
  const haystack = `${carId ?? ""} ${family ?? ""}`.toLowerCase();
  return haystack.includes("street") || haystack.includes("drift");
}

export function engineSampleClassFor(ref: EngineSampleCarRef | UiClassGroup, carId?: string): EngineSampleClass {
  const input: EngineSampleCarRef = typeof ref === "string" ? { uiClass: ref, carId } : ref;
  if (input.sampleClass) return input.sampleClass;
  const family = familyOf(input.carId, input.family);
  if (looksLikeStreetDrift(input.carId, family)) return "street_drift";
  if (input.carId && PORSCHE_FLAT6_IDS.has(input.carId)) return "gt3_porsche";
  if (family === "gtrear") return "gt3_porsche";
  switch (input.uiClass) {
    case "formula":
      return "formula";
    case "hypercar":
    case "lmp2":
      return "prototype";
    case "lmgt3":
    case "gt500":
    case "gt300":
    case "stockcup":
    case "stock2":
    case "truck":
      return "gt_v8";
    case "rally1":
    case "rally2":
    case "rally3":
    case "rally4":
    case "rally5":
      return "rally_turbo";
  }
}

export function engineSampleClassForCar(car: GlbCarRecord): EngineSampleClass {
  return engineSampleClassFor({ uiClass: car.uiClass, carId: car.id, family: car.family });
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function normalizedRpm(rpm: number, idleRpm: number, redlineRpm: number): number {
  const span = Math.max(1, redlineRpm - idleRpm);
  return clamp01((rpm - idleRpm) / span);
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function idleLoopWeight(normalized: number, throttle: number, hasIdle: boolean): number {
  if (!hasIdle) return 0;
  const rpmBlend = 1 - smoothstep(0.08, 0.48, clamp01(normalized));
  const loadBlend = 1 - 0.45 * clamp01(throttle);
  return clamp01(rpmBlend * loadBlend);
}

export function samplePlaybackRate(normalized: number): number {
  const t = clamp01(normalized);
  return 0.74 + t * 0.68;
}

export function exhaustFilterHz(normalized: number, throttle: number): number {
  return 620 + clamp01(normalized) * 2650 + clamp01(throttle) * 780;
}

export function exhaustFilterQ(throttle: number): number {
  return 0.85 + clamp01(throttle) * 1.55;
}

export function sampleEngineGain(normalized: number, throttle: number, shiftDip: number): number {
  const t = clamp01(normalized);
  const load = clamp01(throttle);
  return (0.2 + load * 0.34 + t * 0.16) * shiftDip;
}

export function mixEngineSamples(
  rpm: number,
  idleRpm: number,
  redlineRpm: number,
  throttle: number,
  hasIdle: boolean,
  shiftDip = 1,
): SampleMix {
  const t = normalizedRpm(rpm, idleRpm, redlineRpm);
  const idleWeight = idleLoopWeight(t, throttle, hasIdle);
  return {
    normalizedRpm: t,
    idleWeight,
    loopWeight: hasIdle ? 1 - idleWeight : 1,
    playbackRate: samplePlaybackRate(t),
    filterHz: exhaustFilterHz(t, throttle),
    filterQ: exhaustFilterQ(throttle),
    filterType: throttle > 0.55 ? "bandpass" : "lowpass",
    gain: sampleEngineGain(t, throttle, shiftDip),
  };
}

export function engineLayerMode(samplesReady: boolean): EngineLayerMode {
  return samplesReady ? "hybrid" : "procedural";
}

async function tryDecodeUrl(
  url: string,
  fetchFn: FetchLike,
  decodeFn: DecodeLike,
): Promise<AudioBuffer | null> {
  try {
    const response = await fetchFn(url);
    if (!response.ok) return null;
    const data = await response.arrayBuffer();
    return await decodeFn(data.slice(0));
  } catch {
    return null;
  }
}

export async function decodeClipWithFallback(
  clip: EngineClipFiles,
  fetchFn: FetchLike,
  decodeFn: DecodeLike,
  baseUrl = import.meta.env.BASE_URL || "./",
): Promise<DecodedClip | null> {
  const oggUrl = engineAssetUrl(clip.ogg, baseUrl);
  const ogg = await tryDecodeUrl(oggUrl, fetchFn, decodeFn);
  if (ogg) return { buffer: ogg, format: "ogg", url: oggUrl };
  if (!clip.mp3) return null;
  const mp3Url = engineAssetUrl(clip.mp3, baseUrl);
  const mp3 = await tryDecodeUrl(mp3Url, fetchFn, decodeFn);
  if (mp3) return { buffer: mp3, format: "mp3", url: mp3Url };
  return null;
}

export async function loadEngineSamplePack(
  sampleClass: EngineSampleClass,
  fetchFn: FetchLike,
  decodeFn: DecodeLike,
  baseUrl = import.meta.env.BASE_URL || "./",
): Promise<LoadedEnginePack | null> {
  const pack = ENGINE_SAMPLE_MANIFEST[sampleClass];
  const loop = await decodeClipWithFallback(pack.loop, fetchFn, decodeFn, baseUrl);
  if (!loop) return null;
  const idle = pack.idle ? await decodeClipWithFallback(pack.idle, fetchFn, decodeFn, baseUrl) : null;
  return { sampleClass, loop, idle };
}

export function defaultFetch(): FetchLike | null {
  const fetchFn = globalThis.fetch;
  if (typeof fetchFn !== "function") return null;
  return (url: string) => fetchFn(url);
}
