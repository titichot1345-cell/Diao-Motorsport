/**
 * Compact 120 Hz input encoding for deterministic replay.
 *
 * Analog channels are quantized; identical consecutive ticks collapse with RLE.
 * Encoding is original and JSON-serializable.
 */

import type { ErsMode } from "../physics/energy";
import { ERS_MODES } from "../physics/energy";
import type { DriveInput } from "../input/types";

export const INPUT_REPLAY_HZ = 120;
export const INPUT_REPLAY_DT_S = 1 / INPUT_REPLAY_HZ;

export interface ReplayTickInput {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
  shiftUp: boolean;
  shiftDown: boolean;
  drs: boolean;
  ersMode: ErsMode;
  pitLimiter: boolean;
}

export type PackedTick = [number, number, number, number, number, number];

const FLAG_HANDBRAKE = 1;
const FLAG_SHIFT_UP = 2;
const FLAG_SHIFT_DOWN = 4;
const FLAG_DRS = 8;
const FLAG_PIT = 16;

export function emptyReplayTick(ersMode: ErsMode = "balanced"): ReplayTickInput {
  return {
    throttle: 0,
    brake: 0,
    steer: 0,
    handbrake: false,
    shiftUp: false,
    shiftDown: false,
    drs: false,
    ersMode,
    pitLimiter: false,
  };
}

export function replayTickFromDrive(
  drive: DriveInput,
  extras: { ersMode?: ErsMode; pitLimiter?: boolean } = {},
): ReplayTickInput {
  return {
    throttle: drive.throttle,
    brake: drive.brake,
    steer: drive.steer,
    handbrake: drive.handbrake,
    shiftUp: drive.shiftUp,
    shiftDown: drive.shiftDown,
    drs: drive.drs,
    ersMode: extras.ersMode ?? "balanced",
    pitLimiter: Boolean(extras.pitLimiter),
  };
}

export function driveFromReplayTick(tick: ReplayTickInput): DriveInput {
  return {
    throttle: tick.throttle,
    brake: tick.brake,
    steer: tick.steer,
    handbrake: tick.handbrake,
    shiftUp: tick.shiftUp,
    shiftDown: tick.shiftDown,
    drs: tick.drs,
  };
}

function quantizeUnit(value: number): number {
  const x = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  return Math.round(x * 255);
}

function dequantUnit(value: number): number {
  return Math.max(0, Math.min(255, value | 0)) / 255;
}

function quantizeSteer(value: number): number {
  const x = Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
  return Math.round(x * 127);
}

function dequantSteer(value: number): number {
  return Math.max(-127, Math.min(127, value | 0)) / 127;
}

function packFlags(tick: ReplayTickInput): number {
  return (
    (tick.handbrake ? FLAG_HANDBRAKE : 0) |
    (tick.shiftUp ? FLAG_SHIFT_UP : 0) |
    (tick.shiftDown ? FLAG_SHIFT_DOWN : 0) |
    (tick.drs ? FLAG_DRS : 0) |
    (tick.pitLimiter ? FLAG_PIT : 0)
  );
}

function ersIndex(mode: ErsMode): number {
  const index = ERS_MODES.indexOf(mode);
  return index < 0 ? 2 : index;
}

export function packTick(tick: ReplayTickInput): [number, number, number, number, number] {
  return [quantizeUnit(tick.throttle), quantizeUnit(tick.brake), quantizeSteer(tick.steer), packFlags(tick), ersIndex(tick.ersMode)];
}

/** Round-trip through the compact codec so live physics and replay see the same inputs. */
export function quantizeReplayTick(tick: ReplayTickInput): ReplayTickInput {
  return unpackTick([1, ...packTick(tick)]);
}

export function unpackTick(packed: PackedTick): ReplayTickInput {
  const flags = packed[4] | 0;
  const ers = ERS_MODES[Math.max(0, Math.min(ERS_MODES.length - 1, packed[5] | 0))] ?? "balanced";
  return {
    throttle: dequantUnit(packed[1]),
    brake: dequantUnit(packed[2]),
    steer: dequantSteer(packed[3]),
    handbrake: Boolean(flags & FLAG_HANDBRAKE),
    shiftUp: Boolean(flags & FLAG_SHIFT_UP),
    shiftDown: Boolean(flags & FLAG_SHIFT_DOWN),
    drs: Boolean(flags & FLAG_DRS),
    pitLimiter: Boolean(flags & FLAG_PIT),
    ersMode: ers,
  };
}

function samePacked(a: PackedTick, b: PackedTick): boolean {
  return a[1] === b[1] && a[2] === b[2] && a[3] === b[3] && a[4] === b[4] && a[5] === b[5];
}

export function encodeTicksRle(ticks: ReplayTickInput[]): PackedTick[] {
  const out: PackedTick[] = [];
  for (const tick of ticks) {
    const packed: PackedTick = [1, ...packTick(tick)];
    const last = out[out.length - 1];
    if (last && samePacked(last, packed) && last[0] < 65535) {
      last[0] += 1;
    } else {
      out.push(packed);
    }
  }
  return out;
}

export function decodeTicksRle(frames: PackedTick[]): ReplayTickInput[] {
  const ticks: ReplayTickInput[] = [];
  for (const frame of frames) {
    const count = Math.max(0, frame[0] | 0);
    const tick = unpackTick(frame);
    for (let i = 0; i < count; i += 1) ticks.push({ ...tick });
  }
  return ticks;
}

export function rleTickCount(frames: PackedTick[]): number {
  return frames.reduce((sum, frame) => sum + Math.max(0, frame[0] | 0), 0);
}
