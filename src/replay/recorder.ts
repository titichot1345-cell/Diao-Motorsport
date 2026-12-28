/**
 * Lightweight ring-buffer replay recorder at an estimated 24 Hz.
 */

import type { TelemetrySample } from "./csv";

export const REPLAY_HZ = 24;
export const REPLAY_DT_S = 1 / REPLAY_HZ;
export const REPLAY_CAPACITY = REPLAY_HZ * 60 * 12;

export interface ReplayCarPose {
  id: string;
  xM: number;
  yM: number;
  headingRad: number;
  speedMS: number;
  steerRad: number;
  wheelOmegaRadS: number;
  brake: boolean;
  headlightsOn: boolean;
  rainLightOn: boolean;
}

export interface ReplayFrame {
  timeS: number;
  lap: number;
  cars: ReplayCarPose[];
  telemetry: TelemetrySample;
}

export class ReplayRecorder {
  readonly frames: ReplayFrame[] = [];
  readonly capacity: number;
  private accumS = 0;

  constructor(capacity = REPLAY_CAPACITY) {
    this.capacity = Math.max(8, capacity);
  }

  reset(): void {
    this.frames.length = 0;
    this.accumS = 0;
  }

  maybeRecord(dtS: number, frame: ReplayFrame): boolean {
    this.accumS += dtS;
    if (this.accumS + 1e-9 < REPLAY_DT_S) return false;
    this.accumS = 0;
    this.frames.push({
      ...frame,
      cars: frame.cars.map((car) => ({ ...car })),
      telemetry: { ...frame.telemetry },
    });
    if (this.frames.length > this.capacity) this.frames.shift();
    return true;
  }

  telemetrySamples(): TelemetrySample[] {
    return this.frames.map((frame) => frame.telemetry);
  }
}

export interface ReplayPlaybackState {
  playing: boolean;
  timeS: number;
  speed: 0.25 | 0.5 | 1 | 2 | 4;
  focusCarId: string;
}

export function createPlaybackState(focusCarId: string): ReplayPlaybackState {
  return { playing: true, timeS: 0, speed: 1, focusCarId };
}

export function stepPlayback(state: ReplayPlaybackState, dtS: number, durationS: number): ReplayPlaybackState {
  if (!state.playing) return state;
  const timeS = Math.min(durationS, state.timeS + dtS * state.speed);
  return { ...state, timeS, playing: timeS < durationS };
}

export function frameAtTime(frames: ReplayFrame[], timeS: number): ReplayFrame | null {
  if (frames.length === 0) return null;
  if (timeS <= frames[0].timeS) return frames[0];
  for (let i = 1; i < frames.length; i += 1) {
    if (frames[i].timeS >= timeS) return frames[i];
  }
  return frames[frames.length - 1];
}

export function replayDurationS(frames: ReplayFrame[]): number {
  if (frames.length === 0) return 0;
  return Math.max(0, frames[frames.length - 1].timeS - frames[0].timeS);
}
