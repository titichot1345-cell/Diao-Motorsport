import { beforeAll, describe, expect, it } from "vitest";
import { FIXED_DT_S } from "../src/core/timestep";
import { emptyDriveInput } from "../src/input/types";
import { CLASS_PHYSICS_PROFILES } from "../src/physics/classProfiles";
import { getVehiclePreset } from "../src/physics/params";
import { samplePerformance } from "../src/physics/performance";
import { createVehicleState, integrateVehicle } from "../src/physics/vehicle";
import { assistsForDifficulty } from "../src/physics/playerDifficulty";
import { createRealRoadState } from "../src/physics/realroad";
import { createEnvironmentState } from "../src/physics/environment";
import { createPrototypeCircuit } from "../src/track/circuit";
import { loadTrack, preloadAllPackTracks } from "../src/track/catalog";
import { queryTrack } from "../src/track/query";
import { surfaceProperties } from "../src/track/surface";
import { DIFFICULTY_PROFILES } from "../src/ai/difficulty";
import { stepAiDriver, type AiDriverState } from "../src/ai/driver";
import { gridPose } from "../src/ai/grid";
import { synthesizePitLane } from "../src/track/pitLane";
import type { TrackLayout } from "../src/track/types";
import type { VehicleParams } from "../src/physics/params";
import type { VehicleState } from "../src/physics/types";

beforeAll(async () => {
  await preloadAllPackTracks();
}, 60000);

function finiteState(state: VehicleState): boolean {
  return [
    state.xM, state.yM, state.zM, state.uMs, state.vMs, state.vxMs, state.vyMs, state.vzMs,
    state.yawRateRadS, state.rollRateRadS, state.pitchRateRadS, state.qw,
    state.wheels.fl.loadN, state.wheels.fr.loadN, state.wheels.rl.loadN, state.wheels.rr.loadN,
  ].every(Number.isFinite);
}

function cloneOnSurface(track: TrackLayout, surface: TrackLayout["defaultSurface"]): TrackLayout {
  return { ...track, closed: false, defaultSurface: surface, surfaceProfile: "uniform" };
}

function drive(
  track: TrackLayout,
  params: VehicleParams,
  seconds: number,
  input: Partial<ReturnType<typeof emptyDriveInput>>,
  context: Parameters<typeof integrateVehicle>[5] = {},
): VehicleState {
  let state = createVehicleState(track, params);
  const driveInput = { ...emptyDriveInput(), ...input };
  const steps = Math.round(seconds / FIXED_DT_S);
  for (let i = 0; i < steps; i += 1) {
    state = integrateVehicle(state, driveInput, FIXED_DT_S, track, params, context);
  }
  return state;
}

describe("surface property differentiation", () => {
  it("ranks grip, slip stiffness, and rolling resistance across rally surfaces", () => {
    const asphalt = surfaceProperties("asphalt");
    const gravel = surfaceProperties("gravel");
    const dirt = surfaceProperties("dirt");
    const snow = surfaceProperties("snow");
    expect(asphalt.grip).toBeGreaterThan(gravel.grip);
    expect(gravel.grip).toBeGreaterThan(dirt.grip);
    expect(dirt.grip).toBeGreaterThan(snow.grip);
    expect(asphalt.slipStiffnessScale).toBeGreaterThan(gravel.slipStiffnessScale);
    expect(gravel.slipStiffnessScale).toBeGreaterThan(snow.slipStiffnessScale);
    expect(gravel.rollingResistance).toBeGreaterThan(asphalt.rollingResistance * 1.6);
    expect(dirt.rollingResistance).toBeGreaterThan(gravel.rollingResistance);
    expect(snow.damperScale).toBeLessThan(asphalt.damperScale);
  });

  it("maps mixed rally stages onto more than one on-road surface", () => {
    const track = loadTrack("r003-monte-carlo-ss03");
    expect(track.surfaceProfile).toBe("mixed");
    const kinds = new Set(
      [0.1, 0.35, 0.55, 0.78].map((t) => queryTrack(track, track.samples[Math.floor(track.samples.length * t)].position).surface),
    );
    expect(kinds.size).toBeGreaterThan(1);
    expect(kinds.has("gravel") || kinds.has("dirt") || kinds.has("snow") || kinds.has("asphalt")).toBe(true);
  });
});

describe("6DOF class handling and stability", () => {
  it("supports the car near static weight and transfers load in a left turn", () => {
    const track = createPrototypeCircuit();
    const params = getVehiclePreset("F01");
    let state = createVehicleState(track, params);
    for (let i = 0; i < 90; i += 1) {
      state = integrateVehicle(state, emptyDriveInput(), FIXED_DT_S, track, params);
    }
    const restLoad =
      state.wheels.fl.loadN + state.wheels.fr.loadN + state.wheels.rl.loadN + state.wheels.rr.loadN;
    expect(restLoad).toBeGreaterThan(params.massKg * 9.81 * 0.7);
    expect(restLoad).toBeLessThan(params.massKg * 9.81 * 1.45);

    for (let i = 0; i < 180; i += 1) {
      state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 1 }, FIXED_DT_S, track, params);
    }
    for (let i = 0; i < 80; i += 1) {
      state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 0.35, steer: 1 }, FIXED_DT_S, track, params);
    }
    const left = state.wheels.fl.loadN + state.wheels.rl.loadN;
    const right = state.wheels.fr.loadN + state.wheels.rr.loadN;
    expect(right).toBeGreaterThan(left * 1.04);
    expect(finiteState(state)).toBe(true);
  });

  it("keeps assist-on and assist-off launches finite and ordered by class", () => {
    const formula = samplePerformance(getVehiclePreset("F01"), 16);
    const hyper = samplePerformance(getVehiclePreset("H01"), 16);
    const gt = samplePerformance(getVehiclePreset("E03"), 16);
    const rally = samplePerformance(getVehiclePreset("R01"), 16);
    const stock = samplePerformance(getVehiclePreset("N01"), 16);
    expect(formula.topSpeedKmh).toBeGreaterThan(hyper.topSpeedKmh);
    expect(hyper.topSpeedKmh).toBeGreaterThan(gt.topSpeedKmh);
    expect(gt.topSpeedKmh).toBeGreaterThan(rally.topSpeedKmh);
    expect(rally.topSpeedKmh).toBeGreaterThan(140);
    expect(stock.topSpeedKmh).toBeGreaterThan(rally.topSpeedKmh * 0.9);
    expect(CLASS_PHYSICS_PROFILES.formula.downforceClA).toBeGreaterThan(CLASS_PHYSICS_PROFILES.rally1.downforceClA);

    const track = createPrototypeCircuit();
    for (const id of ["F01", "R01", "N01"] as const) {
      const params = getVehiclePreset(id);
      const assisted = drive(track, params, 1.2, { throttle: 1, steer: 0.2 }, { assists: assistsForDifficulty(1) });
      const raw = drive(track, params, 1.2, { throttle: 1, steer: 0.2 }, { assists: assistsForDifficulty(5) });
      expect(finiteState(assisted)).toBe(true);
      expect(finiteState(raw)).toBe(true);
      expect(assisted.uMs).toBeGreaterThan(4);
      expect(raw.uMs).toBeGreaterThan(4);
    }
  });

  it("stays finite through hard braking, kerb strike, and a slow launch", () => {
    const track = createPrototypeCircuit();
    const params = getVehiclePreset("H01");
    let state = createVehicleState(track, params);
    for (let i = 0; i < 300; i += 1) {
      state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 1 }, FIXED_DT_S, track, params);
    }
    for (let i = 0; i < 280; i += 1) {
      state = integrateVehicle(state, { ...emptyDriveInput(), brake: 1 }, FIXED_DT_S, track, params);
      expect(finiteState(state)).toBe(true);
    }
    expect(Math.hypot(state.uMs, state.vMs)).toBeLessThan(8);

    const curved = track.samples.find((sample) => sample.kerb && sample.s > 80);
    expect(curved).toBeTruthy();
    if (!curved) return;
    const side = curved.curvature >= 0 ? 1 : -1;
    state = {
      ...createVehicleState(track, params),
      xM: curved.position.x + curved.normal.x * side * (track.roadHalfWidthM + 0.35),
      yM: curved.position.y + curved.normal.y * side * (track.roadHalfWidthM + 0.35),
      headingRad: Math.atan2(curved.tangent.y, curved.tangent.x),
      uMs: 42,
    };
    for (let i = 0; i < 180; i += 1) {
      state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 0.25, steer: 0.15 }, FIXED_DT_S, track, params);
      expect(finiteState(state)).toBe(true);
      expect(Math.abs(state.vyMs)).toBeLessThan(8);
    }

    state = createVehicleState(track, getVehiclePreset("R01"));
    for (let i = 0; i < 90; i += 1) {
      state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 0.35 }, FIXED_DT_S, track, getVehiclePreset("R01"));
    }
    expect(state.uMs).toBeGreaterThan(1.5);
    expect(finiteState(state)).toBe(true);
  });
});

describe("rally surface handling", () => {
  it("makes a Rally1 car slower to accelerate on gravel, dirt, and snow than on tarmac", () => {
    const base = createPrototypeCircuit();
    const params = getVehiclePreset("R01");
    const asphalt = drive(cloneOnSurface(base, "asphalt"), params, 1.4, { throttle: 1 });
    const gravel = drive(cloneOnSurface(base, "gravel"), params, 1.4, { throttle: 1 });
    const dirt = drive(cloneOnSurface(base, "dirt"), params, 1.4, { throttle: 1 });
    const snow = drive(cloneOnSurface(base, "snow"), params, 1.4, { throttle: 1 });
    expect(asphalt.uMs).toBeGreaterThan(gravel.uMs);
    expect(gravel.uMs).toBeGreaterThan(snow.uMs);
    expect(dirt.uMs).toBeLessThan(asphalt.uMs);
    expect(Math.abs(gravel.wheels.fl.slipAngleRad) + Math.abs(gravel.wheels.rl.slipAngleRad)).toBeGreaterThanOrEqual(0);
    expect(finiteState(snow)).toBe(true);
  });

  it("reduces wet-asphalt acceleration versus dry asphalt", () => {
    const track = createPrototypeCircuit();
    const params = getVehiclePreset("E03");
    const dry = drive(track, params, 1.3, { throttle: 1 }, {
      env: createEnvironmentState({ weather: "dry", timeOfDayH: 13, timeScale: 0 }),
      realroad: createRealRoadState(track.lengthM, "dry"),
    });
    const wet = drive(track, params, 1.3, { throttle: 1 }, {
      env: createEnvironmentState({ weather: "storm", timeOfDayH: 13, timeScale: 0 }),
      realroad: createRealRoadState(track.lengthM, "storm"),
    });
    expect(wet.uMs).toBeLessThan(dry.uMs);
    expect(finiteState(wet)).toBe(true);
  });
});

function makeAi(track: TrackLayout, carId: string, difficulty: AiDriverState["difficulty"], slot = 1): { driver: AiDriverState; params: VehicleParams } {
  const params = getVehiclePreset(carId);
  const pose = gridPose(track, slot);
  return {
    params,
    driver: {
      id: `ai-${slot}`,
      name: "AI",
      carId: params.id,
      classId: params.uiClass,
      difficulty,
      vehicle: createVehicleState(track, params, { pose }),
      targetLateralM: 0,
      pitRequested: false,
      inPit: false,
      finished: false,
    },
  };
}

describe("multi-class AI pacing", () => {
  it("maps skill tiers onto 60-120% pace scales", () => {
    expect(DIFFICULTY_PROFILES.easy.paceScale).toBeCloseTo(0.6, 5);
    expect(DIFFICULTY_PROFILES.club.paceScale).toBeCloseTo(0.75, 5);
    expect(DIFFICULTY_PROFILES.medium.paceScale).toBeCloseTo(0.9, 5);
    expect(DIFFICULTY_PROFILES.hard.paceScale).toBeCloseTo(1.05, 5);
    expect(DIFFICULTY_PROFILES.pro.paceScale).toBeCloseTo(1.2, 5);
  });

  it("lets a 120% driver cover more clayridge distance than a 60% driver", () => {
    const track = loadTrack("clayridge");
    const pit = synthesizePitLane(track);
    const slow = makeAi(track, "H01", "easy");
    const fast = makeAi(track, "H01", "pro");
    let a = slow.driver;
    let b = fast.driver;
    for (let i = 0; i < 120 * 12; i += 1) {
      const ctx = {
        track, pit, neighbors: [], hold: false, rollingSpeedMS: 0, dtS: FIXED_DT_S, raceLaps: 3, finishedLaps: 0,
      };
      a = stepAiDriver(a, slow.params, ctx);
      b = stepAiDriver(b, fast.params, ctx);
    }
    const sa = queryTrack(track, { x: a.vehicle.xM, y: a.vehicle.yM }).s;
    const sb = queryTrack(track, { x: b.vehicle.xM, y: b.vehicle.yM }).s;
    const start = gridPose(track, 1).sM;
    const prog = (s: number) => ((s - start) % track.lengthM + track.lengthM) % track.lengthM;
    expect(prog(sb)).toBeGreaterThan(prog(sa) * 1.12);
    expect(Number.isFinite(a.vehicle.uMs + b.vehicle.uMs)).toBe(true);
  });

  it("completes a clayridge lap and a rally-stage stretch without NaN or getting stuck", () => {
    const circuit = loadTrack("clayridge");
    const pit = synthesizePitLane(circuit);
    const car = makeAi(circuit, "E03", "hard");
    let driver = car.driver;
    let minSpeed = Infinity;
    let progressed = 0;
    let prevS = queryTrack(circuit, { x: driver.vehicle.xM, y: driver.vehicle.yM }).s;
    for (let i = 0; i < 120 * 70; i += 1) {
      driver = stepAiDriver(driver, car.params, {
        track: circuit, pit, neighbors: [], hold: false, rollingSpeedMS: 0, dtS: FIXED_DT_S, raceLaps: 3, finishedLaps: 0,
      });
      const s = queryTrack(circuit, { x: driver.vehicle.xM, y: driver.vehicle.yM }).s;
      progressed += ((s - prevS) % circuit.lengthM + circuit.lengthM) % circuit.lengthM;
      prevS = s;
      if (i > 240) minSpeed = Math.min(minSpeed, driver.vehicle.uMs);
      expect(Number.isFinite(driver.vehicle.xM + driver.vehicle.yM + driver.vehicle.uMs)).toBe(true);
    }
    expect(progressed).toBeGreaterThan(circuit.lengthM * 0.55);
    expect(minSpeed).toBeGreaterThan(6);

    const stage = loadTrack("r014-sweden-ss04");
    const stagePit = synthesizePitLane(stage);
    const rally = makeAi(stage, "R01", "medium", 0);
    let rallyDriver = rally.driver;
    let rallyMin = Infinity;
    for (let i = 0; i < 120 * 25; i += 1) {
      rallyDriver = stepAiDriver(rallyDriver, rally.params, {
        track: stage, pit: stagePit, neighbors: [], hold: false, rollingSpeedMS: 0, dtS: FIXED_DT_S, raceLaps: 1, finishedLaps: 0,
      });
      if (i > 240) rallyMin = Math.min(rallyMin, rallyDriver.vehicle.uMs);
    }
    const qs = queryTrack(stage, { x: rallyDriver.vehicle.xM, y: rallyDriver.vehicle.yM });
    expect(qs.s).toBeGreaterThan(180);
    expect(Math.abs(qs.lateralM)).toBeLessThan(stage.roadHalfWidthM + 1.4);
    expect(rallyMin).toBeGreaterThan(5);
  });
});
