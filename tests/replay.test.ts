import { describe, expect, it } from "vitest";
import { formatTelemetryCsv, TELEMETRY_CSV_HEADER, type TelemetrySample } from "../src/replay/csv";
import {
  ReplayRecorder,
  createPlaybackState,
  frameAtTime,
  replayDurationS,
  stepPlayback,
} from "../src/replay/recorder";

function sample(partial: Partial<TelemetrySample> = {}): TelemetrySample {
  return {
    timestampS: 1.25,
    lap: 2,
    trackProgressM: 340.5,
    speedKmh: 188.2,
    throttle: 0.8,
    brake: 0,
    steer: -0.1,
    gear: 4,
    rpm: 7100,
    tireTempFlC: 88,
    tireTempFrC: 89,
    tireTempRlC: 86,
    tireTempRrC: 87,
    tireWearFlPct: 4.2,
    tireWearFrPct: 4.1,
    tireWearRlPct: 3.8,
    tireWearRrPct: 3.9,
    fuelL: 41.5,
    virtualEnergyPct: 72,
    ersMode: "balanced",
    wetness01: 0.05,
    lapValid: true,
    ...partial,
  };
}

describe("replay recorder and CSV telemetry", () => {
  it("records at about 24 Hz into a ring buffer", () => {
    const recorder = new ReplayRecorder(4);
    let recorded = 0;
    for (let i = 0; i < 20; i += 1) {
      const wrote = recorder.maybeRecord(1 / 120, {
        timeS: i / 120,
        lap: 1,
        telemetry: sample({ timestampS: i / 120 }),
        cars: [
          {
            id: "player",
            xM: i,
            yM: 0,
            headingRad: 0,
            speedMS: 20,
            steerRad: 0,
            wheelOmegaRadS: 40,
            brake: false,
            headlightsOn: false,
            rainLightOn: false,
          },
        ],
      });
      if (wrote) recorded += 1;
    }
    expect(recorded).toBeGreaterThan(2);
    expect(recorder.frames.length).toBeLessThanOrEqual(4);
  });

  it("plays, pauses, and scrubs a recorded timeline", () => {
    const recorder = new ReplayRecorder();
    recorder.maybeRecord(1, {
      timeS: 0,
      lap: 1,
      telemetry: sample({ timestampS: 0 }),
      cars: [],
    });
    recorder.maybeRecord(1, {
      timeS: 2,
      lap: 1,
      telemetry: sample({ timestampS: 2 }),
      cars: [],
    });
    expect(replayDurationS(recorder.frames)).toBeCloseTo(2, 5);
    let playback = createPlaybackState("player");
    playback = stepPlayback(playback, 0.5, 2);
    expect(playback.timeS).toBeCloseTo(0.5, 5);
    playback = { ...playback, playing: false };
    playback = stepPlayback(playback, 1, 2);
    expect(playback.timeS).toBeCloseTo(0.5, 5);
    expect(frameAtTime(recorder.frames, 1.5)?.timeS).toBe(2);
  });

  it("formats structured CSV with the required telemetry columns", () => {
    const csv = formatTelemetryCsv([sample(), sample({ lapValid: false, virtualEnergyPct: null })]);
    const lines = csv.split("\n");
    expect(lines[0]).toBe(TELEMETRY_CSV_HEADER);
    expect(lines[0]).toContain("timestamp_s");
    expect(lines[0]).toContain("speed_kmh");
    expect(lines[0]).toContain("lap_valid");
    expect(lines[1]).toContain("188.20");
    expect(lines[2].endsWith(",0")).toBe(true);
  });
});
