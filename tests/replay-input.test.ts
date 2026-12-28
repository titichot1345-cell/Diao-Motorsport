import { describe, expect, it } from "vitest";
import { FIXED_DT_S, PHYSICS_VERSION } from "../src/core/timestep";
import { DEFAULT_ASSISTS } from "../src/physics/assists";
import { createEnvironmentState } from "../src/physics/environment";
import { getVehiclePreset } from "../src/physics/params";
import { createRealRoadState } from "../src/physics/realroad";
import { defaultCarSetup } from "../src/physics/setup";
import { createVehicleState, integrateVehicle, setVehicleErsMode } from "../src/physics/vehicle";
import { loadTrack } from "../src/track/catalog";
import { queryTrack } from "../src/track/query";
import { stepEnvironment } from "../src/physics/environment";
import { stepRealRoad } from "../src/physics/realroad";
import {
  decodeTicksRle,
  encodeTicksRle,
  quantizeReplayTick,
  replayTickFromDrive,
  driveFromReplayTick,
} from "../src/replay/codec";
import { emptyDriveInput } from "../src/input/types";
import { InputReplayRecorder, makeReplayMetadata, parseInputReplay, serializeInputReplay } from "../src/replay/inputReplay";
import { simulateInputReplay, verifyInputReplay } from "../src/replay/simulate";
import { parityWithinTolerance } from "../src/replay/checksum";

function recordStraightReplay(ticks = 240) {
  const track = loadTrack("clayridge");
  const params = getVehiclePreset("F01");
  const setup = defaultCarSetup(params);
  const env = createEnvironmentState({ weather: "clear", timeOfDayH: 13, timeScale: 0 });
  const realroad = createRealRoadState(track.lengthM, "clear");
  let vehicle = createVehicleState(track, params, { compound: "slick", waterDepthMm: env.waterHintMm });
  const recorder = new InputReplayRecorder();
  recorder.begin(
    makeReplayMetadata({
      trackId: track.id,
      carId: params.id,
      setup,
      weather: "clear",
      timeOfDay: "day",
      compound: "slick",
      assists: { ...DEFAULT_ASSISTS },
      startSeed: 1,
      recordedAtMs: 1,
    }),
    { vehicle, env, realroad },
  );
  let liveEnv = env;
  let liveRoad = realroad;
  for (let i = 0; i < ticks; i += 1) {
    const prevX = vehicle.xM;
    const prevY = vehicle.yM;
    liveEnv = stepEnvironment(liveEnv, FIXED_DT_S);
    const query = queryTrack(track, { x: vehicle.xM, y: vehicle.yM });
    liveRoad = stepRealRoad(liveRoad, liveEnv, FIXED_DT_S, query.s, query.onRoad);
    const tick = quantizeReplayTick(
      replayTickFromDrive({ ...emptyDriveInput(), throttle: i < 180 ? 1 : 0.35, steer: i > 90 ? 0.12 : 0, brake: i > 210 ? 0.4 : 0 }),
    );
    if (vehicle.ersMode !== tick.ersMode) vehicle = setVehicleErsMode(vehicle, tick.ersMode, params.hybridEnabled);
    vehicle = integrateVehicle(vehicle, driveFromReplayTick(tick), FIXED_DT_S, track, params, {
      env: liveEnv,
      realroad: liveRoad,
      assists: DEFAULT_ASSISTS,
    });
    const after = queryTrack(track, { x: vehicle.xM, y: vehicle.yM });
    recorder.recordTick(tick, vehicle, after.s, FIXED_DT_S, prevX, prevY);
  }
  const replay = recorder.finish(ticks * FIXED_DT_S, vehicle);
  if (!replay) throw new Error("replay missing");
  return { replay, vehicle };
}

describe("deterministic input-based replay", () => {
  it("round-trips RLE ticks and keeps physics metadata", () => {
    const ticks = [
      quantizeReplayTick(replayTickFromDrive({ ...emptyDriveInput(), throttle: 1 })),
      quantizeReplayTick(replayTickFromDrive({ ...emptyDriveInput(), throttle: 1 })),
      quantizeReplayTick(replayTickFromDrive({ ...emptyDriveInput(), throttle: 0.5, steer: -0.2, handbrake: true })),
    ];
    const encoded = encodeTicksRle(ticks);
    expect(encoded[0][0]).toBe(2);
    expect(decodeTicksRle(encoded)).toHaveLength(3);
    const { replay } = recordStraightReplay(120);
    expect(replay.metadata.physicsVersion).toBe(PHYSICS_VERSION);
    const parsed = parseInputReplay(JSON.parse(serializeInputReplay(replay)));
    expect(parsed?.tickCount).toBe(120);
    expect(parsed?.metadata.trackId).toBe("clayridge");
    expect(parsed?.metadata.setup.compound).toBe("slick");
  });

  it("re-simulates the same inputs and setup to the same lap time and pose", () => {
    const { replay } = recordStraightReplay(240);
    const first = simulateInputReplay(replay);
    const second = simulateInputReplay(replay);
    expect(first.lapTimeS).toBeCloseTo(2, 9);
    expect(parityWithinTolerance(first.parity, second.parity)).toBe(true);
    const verified = verifyInputReplay({
      ...replay,
      checksum: first.checksum,
      parity: first.parity,
      lapTimeS: first.lapTimeS,
      distanceM: first.distanceM,
    });
    expect(verified.ok).toBe(true);
    expect(verified.simulated.distanceM).toBeGreaterThan(20);
  });
});
