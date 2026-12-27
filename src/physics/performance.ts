import { FIXED_DT_S } from "../core/timestep";
import { emptyDriveInput } from "../input/types";
import { buildSamples, computeBounds, sectorCheckpoints, startPoseFromSamples } from "../track/geometry";
import type { TrackLayout } from "../track/types";
import type { VehicleParams } from "./params";
import { createVehicleState, integrateVehicle } from "./vehicle";

export interface PerformanceSample {
  accelTo100S: number;
  topSpeedMs: number;
  topSpeedKmh: number;
}

function straightStrip(): TrackLayout {
  const points = [];
  for (let i = 0; i <= 400; i += 1) {
    points.push({ x: i * 8, y: 0, elevationM: 0 });
  }
  for (let i = 1; i <= 40; i += 1) {
    const a = (i / 40) * Math.PI;
    points.push({ x: 3200 + Math.sin(a) * 80, y: 80 - Math.cos(a) * 80, elevationM: 0 });
  }
  for (let i = 399; i >= 0; i -= 1) {
    points.push({ x: i * 8, y: 160, elevationM: 0 });
  }
  for (let i = 1; i < 40; i += 1) {
    const a = (i / 40) * Math.PI;
    points.push({ x: -Math.sin(a) * 80, y: 80 + Math.cos(a) * 80, elevationM: 0 });
  }
  const { samples, lengthM } = buildSamples(points);
  return {
    id: "perf-strip",
    name: "Performance strip",
    country: "Fictional",
    provenance: "synthetic-estimated",
    accurate: false,
    accuracyNote: "Synthetic straight used only for preset performance samples",
    source: "Phase 2 test helper",
    license: "Original Diao-Motorsport test geometry",
    attribution: "Original synthetic performance strip",
    officialLengthM: null,
    generatedLengthM: lengthM,
    lengthM,
    widthM: 20,
    widthNote: "Wide synthetic strip",
    roadHalfWidthM: 10,
    kerbWidthM: 1.25,
    runoffWidthM: 9.5,
    barrierOffsetM: 20.75,
    samples,
    checkpoints: sectorCheckpoints(samples, lengthM),
    startPose: startPoseFromSamples(samples, 12),
    bounds: computeBounds(samples),
    elevationStatus: "Flat",
    geometryStatus: "Synthetic",
  };
}

const STRIP = straightStrip();

/** Straight-line sample on a long synthetic strip. Used by tests and the garage. */
export function samplePerformance(params: VehicleParams, seconds = 18): PerformanceSample {
  let state = createVehicleState(STRIP, params);
  const drive = { ...emptyDriveInput(), throttle: 1 };
  const steps = Math.round(seconds / FIXED_DT_S);
  let accelTo100S = seconds;
  let topSpeedMs = 0;
  for (let i = 0; i < steps; i += 1) {
    state = integrateVehicle(state, drive, FIXED_DT_S, STRIP, params);
    const speed = Math.hypot(state.uMs, state.vMs);
    topSpeedMs = Math.max(topSpeedMs, speed);
    if (accelTo100S === seconds && speed >= 100 / 3.6) {
      accelTo100S = (i + 1) * FIXED_DT_S;
    }
  }
  return {
    accelTo100S,
    topSpeedMs,
    topSpeedKmh: topSpeedMs * 3.6,
  };
}
