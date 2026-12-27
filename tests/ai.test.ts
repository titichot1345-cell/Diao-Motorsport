import { describe, expect, it } from "vitest";
import { FIXED_DT_S } from "../src/core/timestep";
import { CLASS_RANK } from "../src/ai/difficulty";
import { carsOverlap, separateCars } from "../src/ai/collision";
import { gridPose } from "../src/ai/grid";
import { stepAiDriver, type AiDriverState } from "../src/ai/driver";
import { computeStandings } from "../src/race/standings";
import { getVehiclePreset } from "../src/physics/params";
import { createVehicleState } from "../src/physics/vehicle";
import { loadTrack } from "../src/track/catalog";
import { queryTrack } from "../src/track/query";
import { synthesizePitLane } from "../src/track/pitLane";

function makeDriver(track = loadTrack("clayridge"), slot = 1): AiDriverState {
  const params = getVehiclePreset("dm_hx01");
  const pose = gridPose(track, slot);
  return {
    id: "ai-1",
    name: "Nira Voss",
    carId: params.id,
    classId: params.uiClass,
    difficulty: "hard",
    vehicle: createVehicleState(track, params, { pose }),
    targetLateralM: 0,
    pitRequested: false,
    inPit: false,
    finished: false,
  };
}

describe("multi-class AI", () => {
  it("holds on the grid during a standing start", () => {
    const track = loadTrack("clayridge");
    const pit = synthesizePitLane(track);
    const params = getVehiclePreset("dm_hx01");
    let driver = makeDriver(track);
    const start = { x: driver.vehicle.xM, y: driver.vehicle.yM };
    for (let i = 0; i < 120; i += 1) {
      driver = stepAiDriver(driver, params, {
        track,
        pit,
        neighbors: [],
        hold: true,
        rollingSpeedMS: 0,
        dtS: FIXED_DT_S,
        raceLaps: 3,
        finishedLaps: 0,
      });
    }
    expect(driver.vehicle.xM).toBeCloseTo(start.x, 5);
    expect(driver.vehicle.yM).toBeCloseTo(start.y, 5);
    expect(driver.vehicle.uMs).toBe(0);
  });

  it("advances along the circuit on the 120 Hz tick", () => {
    const track = loadTrack("clayridge");
    const pit = synthesizePitLane(track);
    const params = getVehiclePreset("dm_hx01");
    let driver = makeDriver(track);
    const start = queryTrack(track, { x: driver.vehicle.xM, y: driver.vehicle.yM }).s;
    for (let i = 0; i < 720; i += 1) {
      driver = stepAiDriver(driver, params, {
        track,
        pit,
        neighbors: [],
        hold: false,
        rollingSpeedMS: 0,
        dtS: FIXED_DT_S,
        raceLaps: 3,
        finishedLaps: 0,
      });
    }
    const end = queryTrack(track, { x: driver.vehicle.xM, y: driver.vehicle.yM }).s;
    const progressed = ((end - start) % track.lengthM + track.lengthM) % track.lengthM;
    expect(progressed).toBeGreaterThan(20);
    expect(driver.vehicle.uMs).toBeGreaterThan(8);
  });

  it("yields laterally when a faster class approaches from behind", () => {
    const track = loadTrack("clayridge");
    const pit = synthesizePitLane(track);
    const params = getVehiclePreset("dm_gt07");
    let driver = makeDriver(track);
    driver = { ...driver, classId: "lmgt3", carId: "dm_gt07" };
    const query = queryTrack(track, { x: driver.vehicle.xM, y: driver.vehicle.yM });
    for (let i = 0; i < 90; i += 1) {
      driver = stepAiDriver(driver, params, {
        track,
        pit,
        neighbors: [
          {
            id: "player",
            xM: driver.vehicle.xM,
            yM: driver.vehicle.yM,
            sM: (query.s - 18 + track.lengthM) % track.lengthM,
            lateralM: 0,
            speedMS: 40,
            classId: "hypercar",
          },
        ],
        hold: false,
        rollingSpeedMS: 0,
        dtS: FIXED_DT_S,
        raceLaps: 3,
        finishedLaps: 0,
      });
    }
    expect(Math.abs(driver.targetLateralM)).toBeGreaterThan(1.5);
    expect(CLASS_RANK.hypercar).toBeGreaterThan(CLASS_RANK.lmgt3);
  });

  it("separates overlapping cars so they do not occupy the same point", () => {
    const stacked = [
      { id: "a", xM: 0, yM: 0, halfLengthM: 2.2, halfWidthM: 0.9 },
      { id: "b", xM: 0.2, yM: 0.1, halfLengthM: 2.2, halfWidthM: 0.9 },
    ];
    expect(carsOverlap(stacked[0], stacked[1])).toBe(true);
    const separated = separateCars(stacked);
    expect(carsOverlap(separated[0], separated[1])).toBe(false);
  });

  it("ranks a car with more progress ahead of a slower classmate", () => {
    const rows = computeStandings(
      [
        {
          id: "player",
          name: "Player",
          classId: "hypercar",
          isPlayer: true,
          finishedLaps: 1,
          sM: 40,
          totalTimeS: 80,
          bestLapTimeS: 70,
          lastLapTimeS: 70,
          finished: false,
          penaltyTimeS: 0,
        },
        {
          id: "ai-1",
          name: "Nira Voss",
          classId: "lmgt3",
          isPlayer: false,
          finishedLaps: 0,
          sM: 400,
          totalTimeS: 80,
          bestLapTimeS: null,
          lastLapTimeS: null,
          finished: false,
          penaltyTimeS: 0,
        },
      ],
      1200,
    );
    expect(rows[0].id).toBe("player");
    expect(rows[0].classPosition).toBe(1);
    expect(rows[1].classPosition).toBe(1);
  });
});
