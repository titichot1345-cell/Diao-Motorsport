/**
 * Per-car driving-system metadata for the 77 original Diao GLB cars.
 * Layouts follow the attached roster families. Numbers remain estimated.
 */

import { getGlbCar, type GlbCarRecord } from "../data/cars/catalog";
import type { DrivetrainLayout } from "./classProfiles";

export type EngineLayout = "FR" | "MR" | "RR" | "FF";
export type HybridSystem = "none" | "formula-ers" | "lmh-awd" | "lmdh-rwd" | "rally1";

export interface CarDrivingSystem {
  drivetrain: DrivetrainLayout;
  engineLayout: EngineLayout;
  hybrid: HybridSystem;
  drs: boolean;
  hydraulicHandbrake: boolean;
  nativeAbs: boolean;
  nativeTc: boolean;
  gearCount: number;
  frontWeight01: number;
  label: string;
}

const LMH_AWD = new Set(["H01", "H02", "H05", "H06"]);
const GT300_AWD = new Set(["S10", "S11", "S16"]);

function layoutFromFamily(family: string, uiClass: string): EngineLayout {
  if (uiClass === "rally4" || uiClass === "rally5") return "FF";
  if (family === "gtrear") return "RR";
  if (family === "gtfront" || family.startsWith("stock") || family === "truck" || family.startsWith("rally")) return "FR";
  if (family === "gt300") return "MR";
  return "MR";
}

function frontWeight(layout: EngineLayout): number {
  if (layout === "FF") return 0.62;
  if (layout === "FR") return 0.54;
  if (layout === "RR") return 0.4;
  return 0.45;
}

export function drivingSystemFor(car: GlbCarRecord | string): CarDrivingSystem {
  const record = typeof car === "string" ? getGlbCar(car) : car;
  const engineLayout = layoutFromFamily(record.family, record.uiClass);
  let drivetrain: DrivetrainLayout = "rwd";
  let hybrid: HybridSystem = "none";
  let drs = false;
  let hydraulicHandbrake = false;
  let nativeAbs = false;
  let nativeTc = false;
  let gearCount = 6;

  switch (record.uiClass) {
    case "formula":
      drivetrain = "rwd";
      hybrid = "formula-ers";
      drs = true;
      gearCount = 8;
      break;
    case "hypercar":
      if (LMH_AWD.has(record.id)) {
        drivetrain = "awd";
        hybrid = "lmh-awd";
      } else {
        drivetrain = "rwd";
        hybrid = "lmdh-rwd";
      }
      nativeTc = true;
      gearCount = 7;
      break;
    case "lmp2":
      drivetrain = "rwd";
      nativeTc = true;
      gearCount = 6;
      break;
    case "lmgt3":
      drivetrain = "rwd";
      nativeAbs = true;
      nativeTc = true;
      gearCount = 6;
      break;
    case "gt500":
      drivetrain = "rwd";
      gearCount = 6;
      break;
    case "gt300":
      drivetrain = GT300_AWD.has(record.id) ? "awd" : "rwd";
      nativeAbs = true;
      nativeTc = true;
      gearCount = 6;
      break;
    case "rally1":
      drivetrain = "awd";
      hybrid = "rally1";
      hydraulicHandbrake = true;
      gearCount = 5;
      break;
    case "rally2":
    case "rally3":
      drivetrain = "awd";
      hydraulicHandbrake = true;
      gearCount = 5;
      break;
    case "rally4":
    case "rally5":
      drivetrain = "fwd";
      hydraulicHandbrake = true;
      gearCount = 5;
      break;
    case "stockcup":
      drivetrain = "rwd";
      gearCount = 5;
      break;
    case "stock2":
    case "truck":
      drivetrain = "rwd";
      gearCount = 4;
      break;
  }

  const bits = [
    drivetrain.toUpperCase(),
    engineLayout,
    `${gearCount}-speed`,
    hybrid === "none" ? null : hybrid,
    drs ? "DRS" : null,
    hydraulicHandbrake ? "handbrake" : null,
    nativeAbs ? "ABS" : null,
    nativeTc ? "TC" : null,
  ].filter(Boolean);

  return {
    drivetrain,
    engineLayout,
    hybrid,
    drs,
    hydraulicHandbrake,
    nativeAbs,
    nativeTc,
    gearCount,
    frontWeight01: frontWeight(engineLayout),
    label: bits.join(" · "),
  };
}

export function gearRatiosForCount(count: number): number[] {
  if (count >= 8) return [3.15, 2.37, 1.86, 1.52, 1.28, 1.1, 0.96, 0.84];
  if (count === 7) return [3.05, 2.32, 1.84, 1.5, 1.26, 1.08, 0.92];
  if (count === 5) return [2.97, 2.07, 1.43, 1.0, 0.84];
  if (count === 4) return [2.95, 1.94, 1.34, 1.0];
  return [2.85, 2.1, 1.62, 1.3, 1.08, 0.9];
}
