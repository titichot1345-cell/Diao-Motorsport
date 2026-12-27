import type { CarId } from "../ui/vehicles/types";
import type { EnergySpec } from "./energy";

export type SelectableCarId =
  | "dm_f4_open"
  | "dm_gt_coupe"
  | "dm_proto"
  | "dm_touring"
  | "hx01"
  | "p204"
  | "gt07";

export interface VehicleParams {
  id: SelectableCarId;
  displayName: string;
  carClass: string;
  visualId: CarId;
  provenance: "estimated" | "design-estimated" | "estimated fictional";
  parameterStatus: string;
  notes: string;
  massKg: number;
  powerKw: number;
  yawInertiaKgM2: number;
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
  finalDrive: number;
  drivetrainEfficiency: number;
  corneringStiffnessFront: number;
  corneringStiffnessRear: number;
  tireGrip: number;
  fuelCapacityL: number;
  /** Estimated front aero share in (0, 1). */
  aeroBalanceFront01: number;
  fuelBurnKgPerJ: number;
  hybridEnabled: boolean;
  ersCapacityJ: number;
  ersMaxDeployW: number;
  ersMaxRegenW: number;
  ersMinDeploySpeedMs: number;
  virtualEnergyEnabled: boolean;
  virtualEnergyStintJ: number;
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

const f4Axle = axleFromWeight(2.8, 0.46);
const gtCoupeAxle = axleFromWeight(2.7, 0.5);
const protoAxle = axleFromWeight(2.75, 0.45);
const touringAxle = axleFromWeight(2.65, 0.54);
const hxAxle = axleFromWeight(3.0, 0.46);
const p2Axle = axleFromWeight(2.95, 0.44);
const gt3Axle = axleFromWeight(2.65, 0.49);

/**
 * Playable SI presets. Visual roster mass/Cd stay unknown where the Car Designer
 * marked them unknown; these physics numbers are estimated for driving and are
 * not correlated homologation values.
 */
export const VEHICLE_PRESETS: Record<SelectableCarId, VehicleParams> = {
  dm_f4_open: {
    id: "dm_f4_open",
    displayName: "Diao F4 Open",
    carClass: "Formula 4",
    visualId: "dm_f4_open",
    provenance: "estimated",
    parameterStatus: "estimated playable",
    notes:
      "Mass uses British F4 2026 minimum with driver 605 kg. Homologation 500–575 kg without driver and Spanish F4 2025 603 kg with driver are stored separately and not averaged. Gear ratios from Tatuus T-421 / SADEV SLR75-14. Final drive, Cd, and as-delivered mass remain unknown in the source slice; playable values below are estimated.",
    massKg: 605,
    powerKw: 132,
    yawInertiaKgM2: 720,
    wheelbaseM: 2.8,
    ...f4Axle,
    halfWidthM: 0.875,
    halfLengthM: 2.35,
    wheelRadiusM: 0.285,
    maxSteerRad: 0.4,
    steerRateRadS: 3.0,
    dragCdA: 0.62,
    downforceClA: 0.95,
    rollingResistance: 0.013,
    brakeForceN: 11200,
    handbrakeForceN: 6400,
    peakEngineTorqueNm: 178,
    idleRpm: 1800,
    redlineRpm: 7200,
    shiftUpRpm: 6400,
    shiftDownRpm: 3600,
    clutchSpeedMs: 6.2,
    gearRatios: [2.5, 1.875, 1.5, 1.25, 1.04, 20 / 23],
    finalDrive: 3.42,
    drivetrainEfficiency: 0.91,
    corneringStiffnessFront: 82000,
    corneringStiffnessRear: 90000,
    tireGrip: 1.48,
    fuelCapacityL: 45,
    aeroBalanceFront01: 0.44,
    fuelBurnKgPerJ: 7.4e-8,
    hybridEnabled: false,
    ersCapacityJ: 0,
    ersMaxDeployW: 0,
    ersMaxRegenW: 0,
    ersMinDeploySpeedMs: 0,
    virtualEnergyEnabled: false,
    virtualEnergyStintJ: 0,
  },
  dm_gt_coupe: {
    id: "dm_gt_coupe",
    displayName: "Diao GT Coupe",
    carClass: "GT Coupe",
    visualId: "dm_gt_coupe",
    provenance: "design-estimated",
    parameterStatus: "design-estimated playable",
    notes: "Original claymation GT coupe. Physics numbers are design-estimated and distinct from the GT-07 LMGT3 preset.",
    massKg: 1280,
    powerKw: 287,
    yawInertiaKgM2: 1980,
    wheelbaseM: 2.7,
    ...gtCoupeAxle,
    halfWidthM: 1.0,
    halfLengthM: 2.3,
    wheelRadiusM: 0.33,
    maxSteerRad: 0.38,
    steerRateRadS: 2.6,
    dragCdA: 0.88,
    downforceClA: 1.15,
    rollingResistance: 0.014,
    brakeForceN: 16800,
    handbrakeForceN: 7200,
    peakEngineTorqueNm: 470,
    idleRpm: 1200,
    redlineRpm: 7600,
    shiftUpRpm: 7000,
    shiftDownRpm: 3400,
    clutchSpeedMs: 5.8,
    gearRatios: [3.08, 2.12, 1.58, 1.24, 1.02, 0.86],
    finalDrive: 3.7,
    drivetrainEfficiency: 0.88,
    corneringStiffnessFront: 76000,
    corneringStiffnessRear: 82000,
    tireGrip: 1.28,
    fuelCapacityL: 92,
    aeroBalanceFront01: 0.46,
    fuelBurnKgPerJ: 7.1e-8,
    hybridEnabled: false,
    ersCapacityJ: 0,
    ersMaxDeployW: 0,
    ersMaxRegenW: 0,
    ersMinDeploySpeedMs: 0,
    virtualEnergyEnabled: true,
    virtualEnergyStintJ: 380_000_000,
  },
  dm_proto: {
    id: "dm_proto",
    displayName: "Diao Prototype",
    carClass: "Prototype",
    visualId: "dm_proto",
    provenance: "design-estimated",
    parameterStatus: "design-estimated playable",
    notes: "Original claymation prototype. Distinct from the P2-04 LMP2 endurance preset.",
    massKg: 910,
    powerKw: 360,
    yawInertiaKgM2: 1380,
    wheelbaseM: 2.75,
    ...protoAxle,
    halfWidthM: 0.95,
    halfLengthM: 2.325,
    wheelRadiusM: 0.33,
    maxSteerRad: 0.4,
    steerRateRadS: 2.9,
    dragCdA: 0.8,
    downforceClA: 2.35,
    rollingResistance: 0.013,
    brakeForceN: 17600,
    handbrakeForceN: 7000,
    peakEngineTorqueNm: 445,
    idleRpm: 1700,
    redlineRpm: 8200,
    shiftUpRpm: 7600,
    shiftDownRpm: 3800,
    clutchSpeedMs: 6.4,
    gearRatios: [2.95, 2.04, 1.52, 1.21, 1.0, 0.83],
    finalDrive: 3.58,
    drivetrainEfficiency: 0.9,
    corneringStiffnessFront: 78000,
    corneringStiffnessRear: 86000,
    tireGrip: 1.44,
    fuelCapacityL: 68,
    aeroBalanceFront01: 0.43,
    fuelBurnKgPerJ: 6.8e-8,
    hybridEnabled: true,
    ersCapacityJ: 3_200_000,
    ersMaxDeployW: 90_000,
    ersMaxRegenW: 110_000,
    ersMinDeploySpeedMs: 18,
    virtualEnergyEnabled: true,
    virtualEnergyStintJ: 620_000_000,
  },
  dm_touring: {
    id: "dm_touring",
    displayName: "Diao Touring",
    carClass: "Touring",
    visualId: "dm_touring",
    provenance: "design-estimated",
    parameterStatus: "design-estimated playable",
    notes: "Original claymation touring car. Heavier, less aero, lower grip than the GT and prototype presets.",
    massKg: 1365,
    powerKw: 224,
    yawInertiaKgM2: 2240,
    wheelbaseM: 2.65,
    ...touringAxle,
    halfWidthM: 0.975,
    halfLengthM: 2.275,
    wheelRadiusM: 0.32,
    maxSteerRad: 0.44,
    steerRateRadS: 2.4,
    dragCdA: 0.96,
    downforceClA: 0.42,
    rollingResistance: 0.016,
    brakeForceN: 13200,
    handbrakeForceN: 6800,
    peakEngineTorqueNm: 390,
    idleRpm: 950,
    redlineRpm: 6800,
    shiftUpRpm: 6200,
    shiftDownRpm: 2800,
    clutchSpeedMs: 5.2,
    gearRatios: [3.35, 2.18, 1.52, 1.16, 0.94, 0.78],
    finalDrive: 3.9,
    drivetrainEfficiency: 0.86,
    corneringStiffnessFront: 64000,
    corneringStiffnessRear: 70000,
    tireGrip: 1.14,
    fuelCapacityL: 80,
    aeroBalanceFront01: 0.5,
    fuelBurnKgPerJ: 7.6e-8,
    hybridEnabled: false,
    ersCapacityJ: 0,
    ersMaxDeployW: 0,
    ersMaxRegenW: 0,
    ersMinDeploySpeedMs: 0,
    virtualEnergyEnabled: false,
    virtualEnergyStintJ: 0,
  },
  hx01: {
    id: "hx01",
    displayName: "DIAO HX-01",
    carClass: "Hypercar",
    visualId: "dm_proto",
    provenance: "estimated fictional",
    parameterStatus: "estimated fictional",
    notes: "WEC endurance catalog Hypercar. Original hybrid-prototype inspired concept; estimated engineering parameters, not a real manufacturer model.",
    massKg: 1080,
    powerKw: 500,
    yawInertiaKgM2: 1680,
    wheelbaseM: 3.0,
    ...hxAxle,
    halfWidthM: 1.0,
    halfLengthM: 2.475,
    wheelRadiusM: 0.34,
    maxSteerRad: 0.36,
    steerRateRadS: 2.8,
    dragCdA: 0.91,
    downforceClA: 3.15,
    rollingResistance: 0.012,
    brakeForceN: 22000,
    handbrakeForceN: 7600,
    peakEngineTorqueNm: 560,
    idleRpm: 1800,
    redlineRpm: 8500,
    shiftUpRpm: 7900,
    shiftDownRpm: 4200,
    clutchSpeedMs: 6.8,
    gearRatios: [3.12, 2.12, 1.6, 1.28, 1.04, 0.88, 0.76],
    finalDrive: 3.8,
    drivetrainEfficiency: 0.9,
    corneringStiffnessFront: 82000,
    corneringStiffnessRear: 88000,
    tireGrip: 1.52,
    fuelCapacityL: 72,
    aeroBalanceFront01: 0.42,
    fuelBurnKgPerJ: 6.4e-8,
    hybridEnabled: true,
    ersCapacityJ: 4_000_000,
    ersMaxDeployW: 200_000,
    ersMaxRegenW: 220_000,
    ersMinDeploySpeedMs: 52.778,
    virtualEnergyEnabled: true,
    virtualEnergyStintJ: 900_000_000,
  },
  p204: {
    id: "p204",
    displayName: "DIAO P2-04",
    carClass: "LMP2 / Prototype",
    visualId: "dm_proto",
    provenance: "estimated fictional",
    parameterStatus: "estimated fictional",
    notes: "WEC endurance catalog Prototype / LMP2. Original lightweight endurance prototype; estimated engineering parameters.",
    massKg: 950,
    powerKw: 340,
    yawInertiaKgM2: 1450,
    wheelbaseM: 2.95,
    ...p2Axle,
    halfWidthM: 0.95,
    halfLengthM: 2.35,
    wheelRadiusM: 0.33,
    maxSteerRad: 0.38,
    steerRateRadS: 2.85,
    dragCdA: 0.84,
    downforceClA: 2.6,
    rollingResistance: 0.0125,
    brakeForceN: 18200,
    handbrakeForceN: 7200,
    peakEngineTorqueNm: 430,
    idleRpm: 1650,
    redlineRpm: 8100,
    shiftUpRpm: 7500,
    shiftDownRpm: 3900,
    clutchSpeedMs: 6.5,
    gearRatios: [3.02, 2.1, 1.55, 1.23, 1.02, 0.84],
    finalDrive: 3.65,
    drivetrainEfficiency: 0.88,
    corneringStiffnessFront: 74000,
    corneringStiffnessRear: 80000,
    tireGrip: 1.43,
    fuelCapacityL: 65,
    aeroBalanceFront01: 0.43,
    fuelBurnKgPerJ: 6.7e-8,
    hybridEnabled: false,
    ersCapacityJ: 0,
    ersMaxDeployW: 0,
    ersMaxRegenW: 0,
    ersMinDeploySpeedMs: 0,
    virtualEnergyEnabled: false,
    virtualEnergyStintJ: 0,
  },
  gt07: {
    id: "gt07",
    displayName: "DIAO GT-07",
    carClass: "GT3 / LMGT3",
    visualId: "dm_gt_coupe",
    provenance: "estimated fictional",
    parameterStatus: "estimated fictional",
    notes: "WEC endurance catalog GT3 / LMGT3. Original front-engine GT endurance concept; estimated engineering parameters.",
    massKg: 1325,
    powerKw: 360,
    yawInertiaKgM2: 2120,
    wheelbaseM: 2.65,
    ...gt3Axle,
    halfWidthM: 0.985,
    halfLengthM: 2.31,
    wheelRadiusM: 0.34,
    maxSteerRad: 0.37,
    steerRateRadS: 2.55,
    dragCdA: 0.99,
    downforceClA: 1.62,
    rollingResistance: 0.014,
    brakeForceN: 18600,
    handbrakeForceN: 7400,
    peakEngineTorqueNm: 610,
    idleRpm: 1050,
    redlineRpm: 7400,
    shiftUpRpm: 6950,
    shiftDownRpm: 3200,
    clutchSpeedMs: 5.6,
    gearRatios: [3.22, 2.19, 1.62, 1.26, 1.04, 0.87],
    finalDrive: 3.8,
    drivetrainEfficiency: 0.86,
    corneringStiffnessFront: 80000,
    corneringStiffnessRear: 84000,
    tireGrip: 1.25,
    fuelCapacityL: 100,
    aeroBalanceFront01: 0.47,
    fuelBurnKgPerJ: 7.0e-8,
    hybridEnabled: false,
    ersCapacityJ: 0,
    ersMaxDeployW: 0,
    ersMaxRegenW: 0,
    ersMinDeploySpeedMs: 0,
    virtualEnergyEnabled: true,
    virtualEnergyStintJ: 420_000_000,
  },
};

export const SELECTABLE_CAR_IDS = Object.keys(VEHICLE_PRESETS) as SelectableCarId[];
export const DEFAULT_CAR_ID: SelectableCarId = "dm_f4_open";

/** Phase 1 default alias: F4 open-wheel preset. */
export const VEHICLE_PARAMS: VehicleParams = VEHICLE_PRESETS.dm_f4_open;

export function isSelectableCarId(id: string): id is SelectableCarId {
  return Object.prototype.hasOwnProperty.call(VEHICLE_PRESETS, id);
}

export function getVehiclePreset(id: string = DEFAULT_CAR_ID): VehicleParams {
  return isSelectableCarId(id) ? VEHICLE_PRESETS[id] : VEHICLE_PRESETS[DEFAULT_CAR_ID];
}

export function listVehiclePresets(): VehicleParams[] {
  return SELECTABLE_CAR_IDS.map((id) => VEHICLE_PRESETS[id]);
}
