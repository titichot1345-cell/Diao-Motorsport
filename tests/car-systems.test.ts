import { describe, expect, it } from "vitest";
import { GLB_CAR_ROSTER } from "../src/data/cars/catalog";
import { drivingSystemFor } from "../src/physics/carSystems";
import { getVehiclePreset, listVehiclePresets } from "../src/physics/params";
import { EXPANSION_PACK_TRACK_IDS, loadTrack, preloadAllPackTracks } from "../src/track/catalog";
import { RALLY_STAGE_CATALOG } from "../src/track/expansion02";
import { generateRacingLine } from "../src/track/racingLine";
import { queryTrack, surfaceGrip } from "../src/track/query";
import { beforeAll } from "vitest";

beforeAll(async () => {
  await preloadAllPackTracks();
}, 30_000);

describe("per-car driving systems and expansion batch 1", () => {
  it("assigns authentic class and per-car drivetrain metadata to all 77 cars", () => {
    expect(listVehiclePresets()).toHaveLength(77);
    for (const car of GLB_CAR_ROSTER) {
      const system = drivingSystemFor(car);
      const preset = getVehiclePreset(car.id);
      expect(preset.drivetrain).toBe(system.drivetrain);
      expect(preset.gearRatios).toHaveLength(system.gearCount);
      expect(preset.drivingSystemLabel.length).toBeGreaterThan(4);
    }
    expect(getVehiclePreset("F01").drsEnabled).toBe(true);
    expect(getVehiclePreset("F01").hybridSystem).toBe("formula-ers");
    expect(getVehiclePreset("H01").hybridSystem).toBe("lmh-awd");
    expect(getVehiclePreset("H01").drivetrain).toBe("awd");
    expect(getVehiclePreset("H03").hybridSystem).toBe("lmdh-rwd");
    expect(getVehiclePreset("H03").drivetrain).toBe("rwd");
    expect(getVehiclePreset("E10").hybridEnabled).toBe(false);
    expect(getVehiclePreset("E01").engineLayout).toBe("FR");
    expect(getVehiclePreset("E03").engineLayout).toBe("MR");
    expect(getVehiclePreset("E09").engineLayout).toBe("RR");
    expect(getVehiclePreset("E01").nativeAbs).toBe(true);
    expect(getVehiclePreset("S01").nativeAbs).toBe(false);
    expect(getVehiclePreset("S04").nativeAbs).toBe(true);
    expect(getVehiclePreset("S10").drivetrain).toBe("awd");
    expect(getVehiclePreset("R01").hydraulicHandbrake).toBe(true);
    expect(getVehiclePreset("R01").drivetrain).toBe("awd");
    expect(getVehiclePreset("R13").drivetrain).toBe("fwd");
    expect(getVehiclePreset("R13").engineLayout).toBe("FF");
    expect(getVehiclePreset("N01").gearRatios).toHaveLength(5);
    expect(getVehiclePreset("N07").gearRatios).toHaveLength(4);
  });

  it("loads expansion circuits and the available rally stages", () => {
    expect(EXPANSION_PACK_TRACK_IDS).toHaveLength(144);
    expect(RALLY_STAGE_CATALOG.length).toBe(133);
    expect(RALLY_STAGE_CATALOG.filter((stage) => stage.available)).toHaveLength(85);
    for (const id of ["x001-imola", "x002-le-mans", "x033-bowman-gray", "x059-nurburgring-24h", "x007-motegi", "x024-buriram", "x051-indianapolis-oval"] as const) {
      const track = loadTrack(id);
      expect(track.visualGlbUrl).toMatch(/tracks-expansion-02/);
      expect(track.closed).toBe(true);
      const line = generateRacingLine(track);
      expect(line.points.length).toBe(track.samples.length);
      expect(queryTrack(track, track.samples[8].position).surface).toBe("asphalt");
    }
    expect(surfaceGrip("snow")).toBeLessThan(surfaceGrip("gravel"));
    expect(surfaceGrip("ice")).toBeLessThan(surfaceGrip("snow"));
    expect(surfaceGrip("dirt")).toBeGreaterThan(0.4);
  });
});
