import { GLB_CAR_ROSTER, getGlbCar, type GlbCarRecord, type GlbUiClass } from "../data/cars/catalog";
import type { EnergySpec } from "./energy";
import { CLASS_PHYSICS_PROFILES, hash01, type DrivetrainLayout } from "./classProfiles";
import { drivingSystemFor, gearRatiosForCount, type CarDrivingSystem, type EngineLayout, type HybridSystem } from "./carSystems";

export type SelectableCarId = string;

export type LegacyCarAlias = "hx01" | "p204" | "gt07";

export type UiClassGroup = GlbUiClass;

export interface VehicleParams {
  id: SelectableCarId;
  displayName: string;
  carClass: string;
  uiClass: UiClassGroup;
  visualId: string;
  glbUrl: string;
  provenance: "estimated" | "design-estimated" | "estimated fictional";
  parameterStatus: string;
  notes: string;
  massKg: number;
  powerKw: number;
  yawInertiaKgM2: number;
  inertiaRollKgM2: number;
  inertiaPitchKgM2: number;
  wheelbaseM: number;
  frontAxleM: number;
  rearAxleM: number;
  halfWidthM: number;
  halfLengthM: number;
  wheelRadiusM: number;
  maxSteerRad: number;
  steerRateRadS: number;
  dragCdA: number;
  downforceClA: number;
  rollingResistance: number;
  brakeForceN: number;
  handbrakeForceN: number;
  peakEngineTorqueNm: number;
  idleRpm: number;
  redlineRpm: number;
  shiftUpRpm: number;
  shiftDownRpm: number;
  clutchSpeedMs: number;
  gearRatios: number[];
  reverseRatio: number;
  finalDrive: number;
  drivetrainEfficiency: number;
  corneringStiffnessFront: number;
  corneringStiffnessRear: number;
  tireGrip: number;
  fuelCapacityL: number;
  aeroBalanceFront01: number;
  fuelBurnKgPerJ: number;
  hybridEnabled: boolean;
  ersCapacityJ: number;
  ersMaxDeployW: number;
  ersMaxRegenW: number;
  ersMinDeploySpeedMs: number;
  virtualEnergyEnabled: boolean;
  virtualEnergyStintJ: number;
  drivetrain: DrivetrainLayout;
  brakeBiasFront01: number;
  cgHeightM: number;
  rideHeightM: number;
  springRateNpm: number;
  damperBumpNsM: number;
  damperReboundNsM: number;
  arbFrontNpm: number;
  arbRearNpm: number;
  /** Cold tire pressure, kPa. Estimated default; garage setup may override. */
  tirePressureKpa: number;
  suspensionTravelM: number;
  unsprungMassKg: number;
  shiftDelayS: number;
  engineLayout: EngineLayout;
  hybridSystem: HybridSystem;
  drsEnabled: boolean;
  hydraulicHandbrake: boolean;
  nativeAbs: boolean;
  nativeTc: boolean;
  drivingSystemLabel: string;
  drivingSystem: CarDrivingSystem;
}

export function energySpecFromParams(params: VehicleParams): EnergySpec {
  return {
    fuelCapacityL: params.fuelCapacityL,
    fuelBurnKgPerJ: params.fuelBurnKgPerJ,
    hybridEnabled: params.hybridEnabled,
    ersCapacityJ: params.ersCapacityJ,
    ersMaxDeployW: params.ersMaxDeployW,
    ersMaxRegenW: params.ersMaxRegenW,
    ersMinDeploySpeedMs: params.ersMinDeploySpeedMs,
    virtualEnergyEnabled: params.virtualEnergyEnabled,
    virtualEnergyStintJ: params.virtualEnergyStintJ,
  };
}

function axleFromWeight(wheelbaseM: number, frontWeight: number): { frontAxleM: number; rearAxleM: number } {
  const rearAxleM = wheelbaseM * frontWeight;
  return { frontAxleM: wheelbaseM - rearAxleM, rearAxleM };
}

function buildPreset(car: GlbCarRecord): VehicleParams {
  const profile = CLASS_PHYSICS_PROFILES[car.uiClass];
  const system = drivingSystemFor(car);
  const massJitter = 0.97 + hash01(car.id, 11) * 0.06;
  const powerJitter = 0.96 + hash01(car.id, 23) * 0.08;
  const aeroJitter = 0.95 + hash01(car.id, 37) * 0.1;
  const gripJitter = 0.98 + hash01(car.id, 41) * 0.04;
  const massKg = profile.massKg * massJitter;
  const wheelbaseM = car.wheelbaseM;
  const frontWeight = system.frontWeight01;
  const axles = axleFromWeight(wheelbaseM, frontWeight);
  const hybrid = system.hybrid !== "none";
  return {
    id: car.id,
    displayName: car.name,
    carClass: car.subclass,
    uiClass: car.uiClass,
    visualId: car.id,
    glbUrl: car.url,
    provenance: "estimated fictional",
    parameterStatus: "estimated 6DOF playable; original Diao GLB prototype",
    notes: `${car.subclass} GLB ${car.file}. Dimensions from the attached catalog are estimated. Physics numbers are original class presets, not homologation values.`,
    massKg,
    powerKw: profile.powerKw * powerJitter,
    yawInertiaKgM2: massKg * ((system.engineLayout === "MR" ? 0.2 : 0.24) * car.lengthM * car.lengthM + 0.18 * car.widthM * car.widthM),
    inertiaRollKgM2: massKg * (0.18 * car.widthM * car.widthM + 0.12 * car.heightM * car.heightM),
    inertiaPitchKgM2: massKg * (0.22 * car.lengthM * car.lengthM + 0.12 * car.heightM * car.heightM),
    wheelbaseM,
    ...axles,
    halfWidthM: car.widthM * 0.5,
    halfLengthM: car.lengthM * 0.5,
    wheelRadiusM: Math.abs(car.wheelCentersM.FL[1]) || profile.wheelRadiusM,
    maxSteerRad: profile.maxSteerRad,
    steerRateRadS: 3.2,
    dragCdA: profile.dragCdA * aeroJitter,
    downforceClA: profile.downforceClA * aeroJitter,
    rollingResistance: profile.rollingResistance,
    brakeForceN: profile.brakeForceN,
    handbrakeForceN: system.hydraulicHandbrake ? profile.brakeForceN * 0.72 : profile.brakeForceN * 0.45,
    peakEngineTorqueNm: profile.peakEngineTorqueNm * powerJitter,
    idleRpm: profile.idleRpm,
    redlineRpm: profile.redlineRpm,
    shiftUpRpm: profile.shiftUpRpm,
    shiftDownRpm: profile.shiftDownRpm,
    clutchSpeedMs: 6.2,
    gearRatios: gearRatiosForCount(system.gearCount),
    reverseRatio: profile.reverseRatio,
    finalDrive: profile.finalDrive,
    drivetrainEfficiency: 0.9,
    corneringStiffnessFront: 70000 + profile.tireGrip * 18000,
    corneringStiffnessRear: 74000 + profile.tireGrip * 19000,
    tireGrip: profile.tireGrip * gripJitter,
    fuelCapacityL: profile.fuelCapacityL,
    aeroBalanceFront01: profile.aeroBalanceFront01,
    fuelBurnKgPerJ: 7.1e-8,
    hybridEnabled: hybrid,
    ersCapacityJ: hybrid ? 4_000_000 : 0,
    ersMaxDeployW: hybrid ? 120_000 : 0,
    ersMaxRegenW: hybrid ? 120_000 : 0,
    ersMinDeploySpeedMs: system.hybrid === "lmh-awd" ? 190 / 3.6 : hybrid ? 12 : 0,
    virtualEnergyEnabled: system.hybrid === "lmh-awd" || system.hybrid === "lmdh-rwd" || car.uiClass === "lmgt3" || car.uiClass === "lmp2",
    virtualEnergyStintJ: car.uiClass === "hypercar" ? 480_000_000 : 360_000_000,
    drivetrain: system.drivetrain,
    brakeBiasFront01: profile.brakeBiasFront01,
    cgHeightM: profile.cgHeightM,
    rideHeightM: profile.rideHeightM,
    springRateNpm: profile.springRateNpm,
    damperBumpNsM: profile.damperBumpNsM,
    damperReboundNsM: profile.damperReboundNsM,
    arbFrontNpm: profile.arbFrontNpm,
    arbRearNpm: profile.arbRearNpm,
    tirePressureKpa: 180,
    suspensionTravelM: profile.suspensionTravelM,
    unsprungMassKg: car.uiClass === "formula" ? 12 : 18,
    shiftDelayS: car.uiClass === "formula" ? 0.03 : 0.08,
    engineLayout: system.engineLayout,
    hybridSystem: system.hybrid,
    drsEnabled: system.drs,
    hydraulicHandbrake: system.hydraulicHandbrake,
    nativeAbs: system.nativeAbs,
    nativeTc: system.nativeTc,
    drivingSystemLabel: system.label,
    drivingSystem: system,
  };
}

export const VEHICLE_PRESETS: Record<string, VehicleParams> = Object.fromEntries(
  GLB_CAR_ROSTER.map((car) => [car.id, buildPreset(car)]),
);

for (const [alias, id] of Object.entries({
  hx01: "H01",
  p204: "E10",
  gt07: "E03",
  dm_f4_open: "F01",
  dm_formula_halo: "F02",
  dm_hx01: "H01",
  dm_lmdh_v8: "H02",
  dm_p204: "E10",
  dm_lmp2: "E10",
  dm_gt07: "E03",
  dm_lmgt3_rear: "E09",
  dm_lmgt3_mid: "E03",
  dm_gt_coupe: "S04",
  dm_proto: "E10",
  dm_touring: "N01",
})) {
  VEHICLE_PRESETS[alias] = VEHICLE_PRESETS[id];
}

const LEGACY_ALIASES: Record<string, SelectableCarId> = {
  hx01: "H01",
  p204: "E10",
  gt07: "E03",
  dm_f4_open: "F01",
  dm_formula_halo: "F02",
  dm_hx01: "H01",
  dm_lmdh_v8: "H02",
  dm_p204: "E10",
  dm_lmp2: "E10",
  dm_gt07: "E03",
  dm_lmgt3_rear: "E09",
  dm_lmgt3_mid: "E03",
  dm_gt_coupe: "S04",
  dm_proto: "E10",
  dm_touring: "N01",
};

export const SELECTABLE_CAR_IDS = GLB_CAR_ROSTER.map((car) => car.id);
export const DEFAULT_CAR_ID: SelectableCarId = "F01";

export const VEHICLE_PARAMS: VehicleParams = VEHICLE_PRESETS[DEFAULT_CAR_ID];

export function isSelectableCarId(id: string): id is SelectableCarId {
  return Object.prototype.hasOwnProperty.call(VEHICLE_PRESETS, id);
}

export function resolveCarId(id: string): SelectableCarId {
  if (isSelectableCarId(id)) return id;
  if (LEGACY_ALIASES[id]) return LEGACY_ALIASES[id];
  return DEFAULT_CAR_ID;
}

export function getVehiclePreset(id: string = DEFAULT_CAR_ID): VehicleParams {
  return VEHICLE_PRESETS[resolveCarId(id)];
}

export function listVehiclePresets(): VehicleParams[] {
  return SELECTABLE_CAR_IDS.map((id) => VEHICLE_PRESETS[id]);
}

export function getGlbCarRecord(id: string): GlbCarRecord {
  return getGlbCar(resolveCarId(id));
}

/** Compatibility alias used by older tests. */
export const LEGACY_PRESET_ALIASES = {
  hx01: VEHICLE_PRESETS.H01,
  p204: VEHICLE_PRESETS.E10,
  gt07: VEHICLE_PRESETS.E03,
};
