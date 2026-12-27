import { describe, expect, it } from "vitest";
import { FIXED_DT_S } from "../src/core/timestep";
import { emptyDriveInput } from "../src/input/types";
import { createVehicleState, integrateVehicle } from "../src/physics/vehicle";
import { createPrototypeCircuit } from "../src/track/circuit";
import { queryTrack } from "../src/track/query";

function run(seconds: number, input: Partial<ReturnType<typeof emptyDriveInput>>, surfaceGrass = false) {
  const track = createPrototypeCircuit();
  let state = createVehicleState(track);
  if (surfaceGrass) {
    const straight = track.samples[40];
    state = {
      ...state,
      xM: straight.position.x - straight.normal.x * (track.roadHalfWidthM + track.kerbWidthM + 2.5),
      yM: straight.position.y - straight.normal.y * (track.roadHalfWidthM + track.kerbWidthM + 2.5),
      headingRad: Math.atan2(straight.tangent.y, straight.tangent.x),
    };
  }
  const drive = { ...emptyDriveInput(), ...input };
  const steps = Math.round(seconds / FIXED_DT_S);
  for (let i = 0; i < steps; i += 1) {
    state = integrateVehicle(state, drive, FIXED_DT_S, track);
  }
  return { state, track };
}

describe("vehicle dynamics", () => {
  it("accelerates forward under throttle on asphalt", () => {
    const { state } = run(1.5, { throttle: 1 });
    expect(state.uMs).toBeGreaterThan(8);
    expect(state.gear).toBeGreaterThanOrEqual(1);
    expect(state.rpm).toBeGreaterThan(1800);
  });

  it("raises RPM under throttle from rest and can upshift", () => {
    const launch = run(0.4, { throttle: 1 }).state;
    expect(launch.rpm).toBeGreaterThan(2200);
    const later = run(6, { throttle: 1 }).state;
    expect(later.gear).toBeGreaterThan(1);
  });

  it("steers left with positive steer and increases heading", () => {
    const track = createPrototypeCircuit();
    let state = createVehicleState(track);
    for (let i = 0; i < 180; i += 1) {
      state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 1 }, FIXED_DT_S, track);
    }
    const headingBefore = state.headingRad;
    for (let i = 0; i < 90; i += 1) {
      state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 0.4, steer: 1 }, FIXED_DT_S, track);
    }
    let delta = state.headingRad - headingBefore;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    expect(delta).toBeGreaterThan(0.05);
    expect(Math.abs(state.steerRad)).toBeGreaterThan(0.1);
  });

  it("limits longitudinal force by the friction circle", () => {
    const asphalt = run(0.8, { throttle: 1 }).state;
    const grass = run(0.8, { throttle: 1 }, true).state;
    expect(grass.uMs).toBeLessThan(asphalt.uMs);
    expect(Math.abs(asphalt.lastAxMs2)).toBeLessThan(1.5 * 9.81);
  });

  it("keeps the car inside the barrier envelope after a shove outward", () => {
    const track = createPrototypeCircuit();
    let state = createVehicleState(track);
    const straight = track.samples[40];
    state = {
      ...state,
      xM: straight.position.x - straight.normal.x * (track.barrierOffsetM + 3),
      yM: straight.position.y - straight.normal.y * (track.barrierOffsetM + 3),
      headingRad: Math.atan2(straight.tangent.y, straight.tangent.x),
      uMs: 20,
    };
    state = integrateVehicle(state, emptyDriveInput(), FIXED_DT_S, track);
    const after = queryTrack(track, { x: state.xM, y: state.yM });
    expect(Math.abs(after.lateralM)).toBeLessThanOrEqual(track.barrierOffsetM);
  });
});
