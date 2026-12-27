/**
 * Diao-Motorsport — Full-phase vehicle spec types.
 * ต่อยอดจาก ./types.ts โดยไม่แก้ของเดิม
 *
 * แกนเดียวกับ Phase 1: Y-up, หน้ารถ +X, ขวาของรถ +Z
 * จุดกำเนิด car_root บนพื้น กลางฐานล้อ กลางความกว้าง
 *
 * หมายเหตุแกนของรีโป WEC ต่างกัน: x/z แนวราบ, y ขึ้น, heading ตามเข็มจาก +z
 * ตัวเลขกล้องของ WEC จึงถูกแปลงมาเป็นแกน Phase 1 ก่อนบันทึกในไฟล์นี้
 */
import type {
  CarClass,
  CarDimensions,
  CarId,
  LiveryPalette,
  LodBudget,
  PbrMaterialSpec,
  ProvenanceKind,
  ScalarValue,
} from "./types";

export type FullPhaseClass =
  | CarClass
  | "hypercar"
  | "lmp2"
  | "lmgt3";

export type FullPhaseCarId =
  | CarId
  | "dm_hx01"
  | "dm_lmdh_v8"
  | "dm_p204"
  | "dm_lmp2"
  | "dm_gt07"
  | "dm_lmgt3_rear"
  | "dm_lmgt3_mid"
  | "dm_formula_halo";

export type PhaseTag = "phase-1" | "phase-wec" | "phase-lmu-reference";

export interface Vec3M {
  x: number;
  y: number;
  z: number;
}

export interface ProvenancedVec3 {
  position_m: Vec3M;
  kind: ProvenanceKind;
  source: string;
}

export type SteeringWheelStyle =
  | "open_wheel_formula"
  | "prototype_rectangular"
  | "gt_butterfly";

export type MfdField =
  | "rpm"
  | "gear"
  | "speed"
  | "fuel"
  | "ers"
  | "virtual_energy"
  | "tire_temp"
  | "brake_bias"
  | "brake_temp"
  | "lap_delta";

export interface CockpitSpec {
  nodes: {
    cockpit_root: "cockpit_root";
    steering_wheel_pivot: "steering_wheel_pivot";
    dash_display_screen: "dash_display_screen";
    shift_leds: "shift_leds";
    wiper_arm_pivot: "wiper_arm_pivot" | null;
    halo: "halo" | null;
  };
  wheel_style: SteeringWheelStyle;
  /** มุมหมุนพวงมาลัยจากศูนย์ถึงสุดข้างเดียว หน่วยองศา */
  steering_wheel_lock_deg: ScalarValue;
  /** มุมเลี้ยวล้อหน้าที่ใช้ในภาพ หน่วยเรเดียน ถ้ามีที่มาจากโค้ด */
  front_wheel_steer_rad: ScalarValue;
  driver_side: "center" | "left";
  eye_point: ProvenancedVec3;
  mfd_fields: MfdField[];
  has_wiper: boolean;
  notes: string;
}

export type CameraMountId =
  | "cam_cockpit"
  | "cam_hood"
  | "cam_chase"
  | "cam_bumper"
  | "cam_tv";

export interface CameraMountSpec {
  id: CameraMountId;
  node: CameraMountId;
  position_m: Vec3M;
  look_ahead_m: number;
  fov_deg: number;
  kind: ProvenanceKind;
  source: string;
}

export interface LightEmitterSpec {
  node: string;
  color: string;
  emissive_intensity: number;
  /** มุมกรวยของ SpotLight หน่วยองศา ถ้าเป็นแค่ emissive mesh ให้ null */
  spot_angle_deg: number | null;
  spot_intensity: number | null;
  spot_distance_m: number | null;
  flash_hz: number | null;
  duty_cycle: number | null;
  kind: ProvenanceKind;
  source: string;
  behavior: string;
}

export interface VehicleLightingSpec {
  light_head_l: LightEmitterSpec;
  light_head_r: LightEmitterSpec;
  light_brake_l: LightEmitterSpec;
  light_brake_r: LightEmitterSpec;
  light_rain_rear: LightEmitterSpec;
  light_number_panel_l: LightEmitterSpec;
  light_number_panel_r: LightEmitterSpec;
  light_position_strip: LightEmitterSpec;
  brake_disc_glow: {
    node: "brake_disc_glow";
    color_cold: string;
    color_hot: string;
    kind: ProvenanceKind;
    note: string;
  };
}

export type EngineLayout =
  | "inline_4"
  | "v6_hybrid"
  | "v8_na"
  | "v8_twin_turbo"
  | "flat_6"
  | "v8_hybrid";

export interface PitchPoint {
  rpm: number;
  playback_rate: number;
}

export interface VehicleAudioProfile {
  engine_layout: EngineLayout;
  idle_rpm: ScalarValue;
  redline_rpm: ScalarValue;
  pitch_curve: PitchPoint[];
  /** ไฟล์อ้างอิงเท่านั้น ห้ามแพ็กไฟล์บันทึกที่มีลิขสิทธิ์ลงเกม */
  reference_clips: {
    file: string;
    role: "reference_only";
    note: string;
  }[];
  synthesis: {
    source: string;
    oscillator_base: string;
    cockpit_gain_scale: number;
    rain_noise_gain: string;
    gear_shift_hook: string;
  };
  hooks: string[];
}

export interface FullPhaseLodBudget extends LodBudget {
  cockpit_lod_tris: number;
  max_draw_calls_cockpit: number;
}

export interface ReferenceLink {
  label: string;
  kind: ProvenanceKind;
  note: string;
}

export type LiveryStyle = "stripe" | "chevron" | "split" | "endurance";

/** ลายรถแข่งเชิงลึก (Phase 4) — ชื่อทีมและสปอนเซอร์เป็นแบรนด์สมมติต้นฉบับ */
export interface RacingLiveryDetail {
  team_name: string;
  /** สีแถบคลาส: Hypercar #D9232E, LMP2/Prototype #0066CC, LMGT3/GT #FF7A00, Formula #E6B800, Touring #18A957 */
  class_badge_color: string;
  caliper_color: string;
  livery_style: LiveryStyle;
  windscreen_banner_text: string;
  sponsors: string[];
}

export type FullPhaseLivery = LiveryPalette & RacingLiveryDetail;

export interface FullPhaseCarSpec {
  id: FullPhaseCarId;
  display_name: string;
  car_class: FullPhaseClass;
  phase: PhaseTag;
  role: string;
  based_on_phase1_id: CarId | null;
  wec_catalog_id: "hx01" | "p204" | "gt07" | null;
  references: ReferenceLink[];
  dimensions: CarDimensions;
  mass_kg: ScalarValue;
  cd: ScalarValue;
  livery: FullPhaseLivery;
  materials: PbrMaterialSpec[];
  lod: FullPhaseLodBudget;
  cockpit: CockpitSpec;
  cameras: CameraMountSpec[];
  lighting: VehicleLightingSpec;
  audio: VehicleAudioProfile;
  axes: {
    up: "+Y";
    forward: "+X";
    right: "+Z";
    origin: "ground_mid_wheelbase_centerline";
  };
  asset_policy: "original_only";
}

export interface FullPhaseRosterFile {
  schema: "diao-motorsport/full-phase-car-roster";
  version: string;
  note: string;
  cars: FullPhaseCarSpec[];
}
