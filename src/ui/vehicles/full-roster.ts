/**
 * Diao-Motorsport — Full-phase roster (12 คัน) + Phase 4 realistic builder exports
 */
import rosterFull from "./car-roster-full.json";
import type { FullPhaseCarId, FullPhaseCarSpec, FullPhaseRosterFile } from "./full-phase-types";

const fullFile = rosterFull as unknown as FullPhaseRosterFile;

export const FULL_CAR_ROSTER: readonly FullPhaseCarSpec[] = fullFile.cars;

export const FULL_CAR_ROSTER_MAP: ReadonlyMap<string, FullPhaseCarSpec> = new Map(
  FULL_CAR_ROSTER.map((c) => [c.id as string, c]),
);

export function isFullPhaseCarId(id: string): id is FullPhaseCarId {
  return FULL_CAR_ROSTER_MAP.has(id);
}

export function getFullPhaseCarSpec(id: FullPhaseCarId | string): FullPhaseCarSpec {
  const spec = FULL_CAR_ROSTER_MAP.get(id);
  if (!spec) throw new Error("Unknown full-phase car id: " + id);
  return spec;
}

export * from "./full-phase-types";
export * from "./materials-realistic";
export * from "./full-phase-car-builder";
