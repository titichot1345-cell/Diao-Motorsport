/**
 * Diao-Motorsport — Phase 1 vehicle model types.
 * อ้างอิง: phase-1-car-roster-spec.md (Car Designer)
 *
 * ระบบแกนขวามือ: Y-up, หน้ารถ +X, ขวาของรถ +Z
 * car_root อยู่บนพื้น (y = 0) กลางฐานล้อ กลางความกว้างรถ
 */
import type * as THREE from "three";

export type ProvenanceKind = "measured" | "estimated" | "unknown" | "design-estimated";

export interface DimValue {
  value_m: number | null;
  kind: ProvenanceKind;
  source: string;
}

/** ค่าสเกลาร์ทั่วไป (มวล kg, Cd) ที่อาจยังไม่ทราบ — unknown ต้องเป็น null */
export interface ScalarValue {
  value: number | null;
  kind: ProvenanceKind;
  source: string;
  unit?: string;
}

export interface CarDimensions {
  length_m: DimValue;
  width_m: DimValue;
  height_m: DimValue;
  wheelbase_m: DimValue;
  front_track_m: DimValue;
  rear_track_m: DimValue;
  tire_radius_front_m: DimValue;
  tire_radius_rear_m: DimValue;
  tire_width_front_m: DimValue;
  tire_width_rear_m: DimValue;
  ground_clearance_m: DimValue;
}

export interface LiveryPalette {
  primary: string;
  secondary: string;
  accent: string;
  /** สีของหมายเลข (ข้อเสนอศิลปะ) */
  number_color: string;
  /** สีขอบหมายเลข ถ้าไม่มีใช้ null */
  number_outline: string | null;
  /** หมายเลขต้นฉบับ เช่น "4" */
  number: string;
  description: string;
}

export type MaterialRole =
  | "body_paint"
  | "carbon"
  | "tire"
  | "alloy"
  | "glass"
  | "headlight"
  | "brake_light";

export interface PbrMaterialSpec {
  role: MaterialRole;
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  opacity?: number;
  transparent?: boolean;
  emissive?: string;
  emissiveIntensity?: number;
  note?: string;
}

export interface LodBudget {
  lod0_tris: number;
  lod1_tris: number;
  lod2_tris: number;
  max_draw_calls_lod0: number;
}

export type CarClass = "formula_open" | "gt_coupe" | "prototype" | "touring";

export type CarId = "dm_f4_open" | "dm_gt_coupe" | "dm_proto" | "dm_touring";

export type LodLevel = 0 | 1 | 2;

export interface AeroSilhouette {
  front: string;
  rear: string;
  diffuser: string;
  side: string;
  cockpit: string;
  lights: string;
}

export interface CarModelSpec {
  id: CarId;
  display_name: string;
  car_class: CarClass;
  role: string;
  dimensions: CarDimensions;
  /** มวลภาพ ไม่ใช่มวลฟิสิกส์ — unknown = null */
  mass_kg: ScalarValue;
  /** Cd — unknown = null */
  cd: ScalarValue;
  livery: LiveryPalette;
  materials: PbrMaterialSpec[];
  aero: AeroSilhouette;
  lod: LodBudget;
  axes: {
    up: "+Y";
    forward: "+X";
    right: "+Z";
    origin: "ground_mid_wheelbase_centerline";
  };
  nodes: {
    root: "car_root";
    orient: "model_orient";
    wheels: ["wheel_fl_spin", "wheel_fr_spin", "wheel_rl_spin", "wheel_rr_spin"];
  };
}

export interface CarRosterFile {
  schema: string;
  version: string;
  note: string;
  cars: CarModelSpec[];
}

/** ท่าทางจากฟิสิกส์ (ระนาบ position_m.{x,y}, heading 0 ตาม +x, บวก = ทวนเข็ม) */
export interface VehiclePoseInput {
  x_m: number;
  y_m: number;
  heading_rad: number;
}

export interface WheelUpdateInput {
  speed_mps: number;
  dt_s: number;
  /** มุมเลี้ยวล้อหน้า รอบแกน Y (บวก = เลี้ยวซ้าย ตามกฎมือขวา) */
  steer_rad?: number;
  /** ระยะยุบ/ยืดช่วงล่างตาม Y ลำดับ [fl, fr, rl, rr] */
  suspension_offset_m?: [number, number, number, number];
}

export interface ProceduralCarOptions {
  lod?: LodLevel;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export type WheelKey = "fl" | "fr" | "rl" | "rr";

export interface WheelRig {
  key: WheelKey;
  suspension: THREE.Object3D;
  steer: THREE.Object3D;
  spin: THREE.Object3D;
  radius_m: number;
  front: boolean;
}

export interface VehicleRigHandles {
  /** THREE.Group ชื่อ car_root */
  root: THREE.Group;
  spec: CarModelSpec;
  lod: LodLevel;
  /** จำนวนสามเหลี่ยมที่เรนเดอร์ (ไม่นับ collision_proxy ที่ซ่อน) */
  triangles: number;
  /** จำนวน mesh ที่มองเห็น = draw calls โดยประมาณ (InstancedMesh นับ 1) */
  drawCalls: number;
  applyPhysicsPose(pose: VehiclePoseInput): void;
  updateWheels(input: WheelUpdateInput): void;
  setBrakeIntensity(intensity: number): void;
  setHeadlightIntensity(intensity: number): void;
  swapWithGltfModel(gltfScene: THREE.Object3D): boolean;
  dispose(): void;
}
