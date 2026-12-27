import { describe, expect, it } from "vitest";
import { getVehiclePreset } from "../src/physics/params";
import { createVehicleState, integrateVehicle } from "../src/physics/vehicle";
import { emptyDriveInput } from "../src/input/types";
import { FIXED_DT_S } from "../src/core/timestep";
import { loadTrack } from "../src/track/catalog";
import { PIT_SPEED_LIMIT_M_S, queryPitLane, synthesizePitLane } from "../src/track/pitLane";
import {
  applyPitService,
  createPitStopState,
  detectPitSpeeding,
  estimateServiceTimeS,
  pitProgress01,
} from "../src/race/pit";

describe("pit stop and limiter", () => {
  it("synthesizes an estimated pit lane on every catalog track", () => {
    for (const id of ["clayridge", "spa", "le-mans", "buriram"] as const) {
      const track = loadTrack(id);
      const pit = synthesizePitLane(track);
      expect(pit.speedLimitMS).toBe(PIT_SPEED_LIMIT_M_S);
      expect(pit.boxes.length).toBeGreaterThan(3);
      expect(pit.provenance.kind).toBe("estimated");
    }
  });

  it("caps player speed while the pit limiter is active", () => {
    const track = loadTrack("clayridge");
    const params = getVehiclePreset("dm_f4_open");
    let state = createVehicleState(track, params);
    for (let i = 0; i < 240; i += 1) {
      state = integrateVehicle(state, { ...emptyDriveInput(), throttle: 1 }, FIXED_DT_S, track, params, {
        pitLimiterActive: true,
        pitSpeedLimitMs: PIT_SPEED_LIMIT_M_S,
      });
    }
    expect(Math.hypot(state.uMs, state.vMs)).toBeLessThan(PIT_SPEED_LIMIT_M_S + 1.2);
  });

  it("detects pit speeding and applies estimated service", () => {
    expect(detectPitSpeeding(20, true, false)).toBe(true);
    expect(detectPitSpeeding(16.2, true, true)).toBe(false);
    const track = loadTrack("spa");
    const params = getVehiclePreset("dm_hx01");
    const state = createVehicleState(track, params);
    const worn = {
      ...state,
      fuelL: 8,
      fuelKg: 8 * 0.745,
      compound: "soft" as const,
    };
    const request = {
      targetFuelL: 40,
      targetVePct: 100,
      compound: "medium" as const,
      resetWear: true,
      resetDamage: true,
    };
    expect(estimateServiceTimeS(worn, params, request)).toBeGreaterThan(2);
    const served = applyPitService(worn, params, request);
    expect(served.fuelL).toBeGreaterThan(30);
    expect(served.compound).toBe("medium");
    expect(served.tires.fl.wearPct).toBe(0);
    const pit = createPitStopState(params, "medium", true);
    pit.phase = "servicing";
    pit.serviceTotalS = 10;
    pit.serviceRemainingS = 4;
    expect(pitProgress01(pit)).toBeCloseTo(0.6, 5);
  });

  it("queries a point on the synthetic pit lane", () => {
    const track = loadTrack("clayridge");
    const pit = synthesizePitLane(track);
    const box = pit.boxes[0];
    const sample = track.samples.find((entry) => Math.abs(entry.s - box.sM) < 8) ?? track.samples[2];
    const sign = pit.side === "left" ? 1 : -1;
    const point = {
      x: sample.position.x + sample.normal.x * sign * pit.laneOffsetM,
      y: sample.position.y + sample.normal.y * sign * pit.laneOffsetM,
    };
    const query = queryPitLane(track, pit, point);
    expect(query.inLane).toBe(true);
  });
});
