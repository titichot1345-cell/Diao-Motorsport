import type * as THREE from "three";

export type CameraMountMode = "cockpit" | "hood" | "bumper" | "chase" | "tv";

export interface VehicleRigHandles {
  root: THREE.Object3D;
  applyPhysicsPose: (pose: {
    x_m: number;
    y_m: number;
    heading_rad: number;
    z_m?: number;
    qx?: number;
    qy?: number;
    qz?: number;
    qw?: number;
  }) => void;
  updateWheels: (input: {
    speed_mps: number;
    dt_s: number;
    steer_rad: number;
    wheel_omega_rad_s?: number;
    compression_m?: { fl: number; fr: number; rl: number; rr: number };
  }) => void;
  setBrakeIntensity: (value: number) => void;
  setDrsActive?: (active: boolean) => void;
  setHeadlightsEnabled?: (enabled: boolean) => void;
  updateRainLight?: (timeS: number, wet: boolean) => void;
  getCameraMount: (mode: CameraMountMode | string) => THREE.Object3D;
  dispose: () => void;
}
