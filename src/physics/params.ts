/**
 * Default prototype car. Every number is estimated for playability.
 * Not correlated to a real chassis, and not a championship minimum mass.
 */
export const VEHICLE_PARAMS = {
  provenance: "estimated" as const,
  massKg: 620,
  yawInertiaKgM2: 780,
  wheelbaseM: 2.62,
  frontAxleM: 1.28,
  rearAxleM: 1.34,
  halfWidthM: 0.92,
  halfLengthM: 2.15,
  wheelRadiusM: 0.33,
  maxSteerRad: 0.42,
  steerRateRadS: 2.8,
  dragCdA: 0.72,
  rollingResistance: 0.014,
  brakeForceN: 9800,
  handbrakeForceN: 6200,
  peakEngineTorqueNm: 230,
  idleRpm: 1800,
  redlineRpm: 7200,
  shiftUpRpm: 6100,
  shiftDownRpm: 3400,
  clutchSpeedMs: 6.5,
  gearRatios: [2.85, 2.05, 1.58, 1.28, 1.08, 0.92],
  finalDrive: 3.55,
  drivetrainEfficiency: 0.9,
  corneringStiffnessFront: 78000,
  corneringStiffnessRear: 86000,
};

export type VehicleParams = typeof VEHICLE_PARAMS;
