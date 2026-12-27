import { describe, expect, it } from "vitest";
import { FIXED_DT_S } from "../src/core/timestep";
import { wrapPi } from "../src/core/units";
import { emptyDriveInput } from "../src/input/types";
import { createVehicleState, integrateVehicle } from "../src/physics/vehicle";
import { loadTrack } from "../src/track/catalog";
import { wecHeadingCwFromZ, wecHeadingToDiaoSi, wecToDiaoSi } from "../src/track/wecCoords";
import spaFile from "../src/data/tracks/spa.json";

function headingDelta(before: number, after: number): number {
  return wrapPi(after - before);
}

function driveAndSteer(steer: number) {
  const track = loadTrack("spa");
  let state = createVehicleState(track);
  for (let i = 0; i < 180; i += 1) {
    state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 1 }, FIXED_DT_S, track);
  }
  const headingBefore = state.headingRad;
  const xBefore = state.xM;
  const yBefore = state.yM;
  for (let i = 0; i < 90; i += 1) {
    state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 0.45, steer }, FIXED_DT_S, track);
  }
  return { state, headingBefore, xBefore, yBefore, track };
}

describe("ADR-0004 WEC to Diao SI coordinates", () => {
  it("maps WEC (x, z) to Diao (x_m, y_m) and converts clockwise heading", () => {
    expect(wecToDiaoSi(12, 5)).toEqual({ xM: 12, yM: -5 });
    expect(wecHeadingToDiaoSi(0)).toBeCloseTo(Math.PI / 2, 12);
    expect(wecHeadingToDiaoSi(Math.PI / 2)).toBeCloseTo(0, 12);
    expect(wecHeadingCwFromZ(0, 1)).toBeCloseTo(0, 12);
    expect(wecHeadingCwFromZ(1, 0)).toBeCloseTo(Math.PI / 2, 12);
  });

  it("loads Spa with the ADR-0004 centreline transform", () => {
    const track = loadTrack("spa");
    const raw = spaFile.points[0];
    const expected = wecToDiaoSi(raw[0], raw[1]);
    expect(track.samples[0].position.x).toBeCloseTo(expected.xM, 6);
    expect(track.samples[0].position.y).toBeCloseTo(expected.yM, 6);
    expect(track.samples[0].elevationM).toBeCloseTo(raw[2], 6);
  });
});

describe("steering direction invariants in Diao SI", () => {
  it("turns left / increases yaw CCW for positive steer", () => {
    const { state, headingBefore } = driveAndSteer(1);
    expect(state.steerRad).toBeGreaterThan(0.1);
    expect(headingDelta(headingBefore, state.headingRad)).toBeGreaterThan(0.05);
  });

  it("turns right / decreases yaw CCW for negative steer", () => {
    const { state, headingBefore } = driveAndSteer(-1);
    expect(state.steerRad).toBeLessThan(-0.1);
    expect(headingDelta(headingBefore, state.headingRad)).toBeLessThan(-0.05);
  });
});
