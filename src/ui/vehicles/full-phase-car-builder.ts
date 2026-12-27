/**
 * Diao-Motorsport — Phase 4 Full-Phase 1:1 Realistic Procedural Car Builder
 *
 * แกนขวามือแบบ Phase 1: Y-up, หน้ารถ +X, ขวาของรถ +Z
 * car_root อยู่บนพื้น (y = 0) กลางฐานล้อ กลางความกว้างรถ
 *
 * สไตล์ภาพตาม North Star (Project Countersteer): สี satin/matte, ไฟ DRL/LED emissive คม,
 * กระจกเข้มทึบ, ล้อแม็กสีเข้ม, เงาใต้ท้องรถ contact_shadow
 *
 * ชิ้นส่วนที่อยู่นิ่งถูกรวมตามวัสดุเป็น mesh ใต้ body เพื่อลด draw calls
 * ส่วน node ตามสเปก (light_*, cockpit_root, cam_* ...) คงอยู่เป็น anchor/กลุ่มจริง
 */
import * as THREE from "three";
import {
  bodyFamilyOf,
  createRealisticVehicleMaterials,
  type BodyFamily,
} from "./materials-realistic";
import type { FullPhaseCarSpec, CameraMountId } from "./full-phase-types";
import type { LodLevel, VehiclePoseInput, WheelKey, WheelUpdateInput } from "./types";

export const FULL_PHASE_WHEEL_KEYS: readonly WheelKey[] = ["fl", "fr", "rl", "rr"];

export const FULL_PHASE_REQUIRED_NODES: readonly string[] = [
  "car_root",
  "model_orient",
  "body",
  "contact_shadow",
  "cockpit_root",
  "steering_wheel_pivot",
  "dash_display_screen",
  "shift_leds",
  "wiper_arm_pivot",
  "light_head_l",
  "light_head_r",
  "light_brake_l",
  "light_brake_r",
  "light_rain_rear",
  "light_number_panel_l",
  "light_number_panel_r",
  "light_position_strip",
  "cam_cockpit",
  "cam_hood",
  "cam_chase",
  "cam_bumper",
  ...FULL_PHASE_WHEEL_KEYS.flatMap((k) => [
    "suspension_" + k,
    "wheel_" + k + "_steer",
    "wheel_" + k + "_spin",
    "wheel_" + k + "_tire",
    "wheel_" + k + "_rim",
    "wheel_" + k + "_brake_disc",
    "wheel_" + k + "_caliper",
  ]),
];

export interface FullPhaseCarOptions {
  lod?: LodLevel;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** สร้าง procedural textures (ค่าเริ่มต้น true; ไม่มี document จะ fallback เป็นสีล้วน) */
  textures?: boolean;
  /** แสดงเงาใต้ท้องรถ (ค่าเริ่มต้น true) */
  contactShadow?: boolean;
}

export type FullPhaseCameraMode = "cockpit" | "hood" | "chase" | "bumper";

export interface FullPhaseVehicleRigHandles {
  /** THREE.Group ชื่อ car_root */
  root: THREE.Group;
  spec: FullPhaseCarSpec;
  lod: LodLevel;
  triangles: number;
  drawCalls: number;
  applyPhysicsPose(pose: VehiclePoseInput): void;
  updateWheels(input: WheelUpdateInput): void;
  setBrakeIntensity(intensity: number): void;
  setBrakeDiscHeat(heat: number): void;
  setHeadlightsEnabled(enabled: boolean, highBeam?: boolean): void;
  updateRainLight(elapsed_s: number, enabled: boolean): void;
  updateWiper(elapsed_s: number, enabled: boolean): void;
  /** เปิด/ปิดแผงเลขเรืองแสงและแถบไฟบอกอันดับ (กลางคืน) */
  setNightLightsEnabled(enabled: boolean): void;
  getCameraMount(mode: FullPhaseCameraMode): THREE.Object3D;
  swapWithGltfModel(gltfScene: THREE.Object3D): boolean;
  dispose(): void;
}

interface Dims {
  L: number;
  W: number;
  H: number;
  wb: number;
  tf: number;
  tr: number;
  rf: number;
  rr: number;
  wf: number;
  wr: number;
  gc: number;
}

interface Quality {
  ring: number;
  wheelSeg: number;
  spokeCount: number;
  detail: number; // 0 low, 1 mid, 2 high
}

const QUALITY: Record<LodLevel, Quality> = {
  0: { ring: 28, wheelSeg: 28, spokeCount: 10, detail: 2 },
  1: { ring: 16, wheelSeg: 16, spokeCount: 6, detail: 1 },
  2: { ring: 8, wheelSeg: 8, spokeCount: 5, detail: 0 },
};

function num(v: number | null, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function readDims(spec: FullPhaseCarSpec): Dims {
  const d = spec.dimensions;
  const W = num(d.width_m.value_m, 1.9);
  const wf = num(d.tire_width_front_m.value_m, 0.3);
  const wr = num(d.tire_width_rear_m.value_m, 0.31);
  return {
    L: num(d.length_m.value_m, 4.6),
    W,
    H: num(d.height_m.value_m, 1.1),
    wb: num(d.wheelbase_m.value_m, 2.7),
    tf: num(d.front_track_m.value_m, W - wf - 0.04),
    tr: num(d.rear_track_m.value_m, W - wr - 0.04),
    rf: num(d.tire_radius_front_m.value_m, 0.33),
    rr: num(d.tire_radius_rear_m.value_m, 0.33),
    wf,
    wr,
    gc: num(d.ground_clearance_m.value_m, 0.05),
  };
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

type Bucket =
  | "paint"
  | "carbon"
  | "glass"
  | "interior"
  | "head"
  | "drl"
  | "housing"
  | "brake"
  | "rain"
  | "panel"
  | "strip"
  | "alloy";

const BUCKETS: readonly Bucket[] = [
  "paint", "carbon", "glass", "interior", "head", "drl", "housing", "brake", "rain", "panel", "strip", "alloy",
];

function clean(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const name of Object.keys(g.attributes)) {
    if (name !== "position" && name !== "normal" && name !== "uv") g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const n = g.attributes.position.count;
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  g.clearGroups();
  return g;
}

function mergeGeometries(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const cleanList = list.map(clean);
  let total = 0;
  for (const g of cleanList) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  let o = 0;
  for (const g of cleanList) {
    pos.set(g.attributes.position.array as Float32Array, o * 3);
    nor.set(g.attributes.normal.array as Float32Array, o * 3);
    uv.set(g.attributes.uv.array as Float32Array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return out;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

function place(
  geo: THREE.BufferGeometry,
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): THREE.BufferGeometry {
  _e.set(rot[0], rot[1], rot[2]);
  _q.setFromEuler(_e);
  _p.set(pos[0], pos[1], pos[2]);
  _s.set(scale[0], scale[1], scale[2]);
  _m.compose(_p, _q, _s);
  geo.applyMatrix4(_m);
  return geo;
}

function box(sx: number, sy: number, sz: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(Math.max(sx, 1e-4), Math.max(sy, 1e-4), Math.max(sz, 1e-4));
}

/** กล่องเอียง: หมุนรอบแกน Z (pitch ในระนาบข้าง) */
function tiltedBox(
  sx: number, sy: number, sz: number,
  pos: [number, number, number],
  rotZ = 0, rotY = 0, rotX = 0,
): THREE.BufferGeometry {
  return place(box(sx, sy, sz), pos, [rotX, rotY, rotZ]);
}

interface Station {
  x: number;
  hw: number;
  yb: number;
  yt: number;
  /** 0 = กล่องมน, 1 = วงรี */
  round?: number;
}

/**
 * Loft ลำตัวตามแกน X จากหน้าตัด superellipse
 * คืน geometry ปิดหัวท้าย
 */
function loft(stations: Station[], ring: number): THREE.BufferGeometry {
  const n = Math.max(6, ring);
  const positions: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const rings: number[][] = [];
  stations.forEach((st, si) => {
    const ids: number[] = [];
    const cy = (st.yb + st.yt) / 2;
    const hh = Math.max((st.yt - st.yb) / 2, 1e-4);
    const round = st.round ?? 0.55;
    const expo = 2 + (1 - round) * 4; // 2 ellipse .. 6 squarish
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const z = st.hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / expo);
      const y = cy + hh * Math.sign(s) * Math.pow(Math.abs(s), 2 / expo);
      ids.push(positions.length / 3);
      positions.push(st.x, y, z);
      uvs.push(si / Math.max(1, stations.length - 1), i / n);
    }
    rings.push(ids);
  });
  for (let si = 0; si < rings.length - 1; si++) {
    const a = rings[si];
    const b = rings[si + 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      idx.push(a[i], b[i], b[j]);
      idx.push(a[i], b[j], a[j]);
    }
  }
  // caps
  const cap = (st: Station, ids: number[], flip: boolean) => {
    const c = positions.length / 3;
    positions.push(st.x, (st.yb + st.yt) / 2, 0);
    uvs.push(0.5, 0.5);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (flip) idx.push(c, ids[j], ids[i]);
      else idx.push(c, ids[i], ids[j]);
    }
  };
  cap(stations[0], rings[0], true);
  // ปลาย +X (หน้ารถ): ต้องกลับลำดับจุดเพื่อให้ front face หันออกด้านหน้า (เดิมกลับด้านจึงถูก cull จนเห็นโพรง)
  cap(stations[stations.length - 1], rings[rings.length - 1], true);

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // ensure outward winding roughly: recompute is fine for lighting with flat-ish normals
  return g;
}

/** ท่อ/คาน ระหว่างจุดสองจุด */
function strut(a: THREE.Vector3, b: THREE.Vector3, radius: number, seg: number): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(radius, radius, Math.max(len, 1e-4), Math.max(4, seg));
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  g.applyQuaternion(q);
  g.translate(mid.x, mid.y, mid.z);
  return g;
}

/** ส่วนโค้ง halo (ครึ่งวงรีในระนาบเอียง) */
function haloArch(cx: number, baseY: number, topY: number, halfW: number, frontX: number, tube: number, seg: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = Math.max(8, seg);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0..1 left to right
    const a = Math.PI * t;
    const z = -Math.cos(a) * halfW;
    const y = baseY + Math.sin(a) * (topY - baseY);
    const x = cx + Math.sin(a) * (frontX - cx);
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, steps, tube, Math.max(4, Math.round(seg / 3)), false);
}

// ---------------------------------------------------------------------------
// Livery UV projection (atlas layout ดู materials-realistic.ts)
// ---------------------------------------------------------------------------

function projectBodyLiveryUV(geo: THREE.BufferGeometry, d: Dims): void {
  // ตัดสินการฉาย "ต่อสามเหลี่ยม" (geometry เป็น non-indexed) เพื่อไม่ให้สามเหลี่ยมคร่อมโซน atlas แล้วลายยืด/บิด
  const src = geo.index ? geo.toNonIndexed() : geo;
  if (src !== geo) {
    geo.copy(src);
  }
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const pa = new THREE.Vector3();
  const pb = new THREE.Vector3();
  const pc = new THREE.Vector3();
  const fn = new THREE.Vector3();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    pa.fromBufferAttribute(pos, i);
    pb.fromBufferAttribute(pos, i + 1);
    pc.fromBufferAttribute(pos, i + 2);
    fn.subVectors(pb, pa).cross(new THREE.Vector3().subVectors(pc, pa));
    const ny = fn.y;
    const nz = fn.z;
    const nx = fn.x;
    // หน้าที่หันไปหน้า/หลังรถ (normal แกน X) ให้ใช้ลายด้านข้าง ไม่ใช่มุมมองบน ซึ่งมีแถบสีคลาสที่ปลายจมูก
    const endFacing = Math.abs(nx) > Math.abs(ny) && Math.abs(nx) > Math.abs(nz);
    const top = !endFacing && Math.abs(ny) >= Math.abs(nz);
    for (let k = 0; k < 3; k++) {
      const x = pos.getX(i + k);
      const y = pos.getY(i + k);
      const z = pos.getZ(i + k);
      const u = THREE.MathUtils.clamp((x + d.L / 2) / d.L, 0, 1);
      if (top) {
        const t = THREE.MathUtils.clamp(z / d.W + 0.5, 0, 1);
        uv[(i + k) * 2] = u;
        uv[(i + k) * 2 + 1] = 0.5 + 0.5 * t;
      } else {
        const t = THREE.MathUtils.clamp(y / d.H, 0, 1);
        // ข้างขวา (+Z): ผู้มองมองไปทาง -X? ให้ตัวหนังสืออ่านจากซ้ายไปขวาเมื่อมองจากด้านนอก
        // ข้างขวา (+Z): มองจาก +Z ไป -Z ด้านขวาของจอคือ +X จึงใช้ u ตาม x
        // ข้างซ้าย (-Z): มองจาก -Z ไป +Z ด้านขวาของจอคือ -X จึงกลับ u
        uv[(i + k) * 2] = nz > 0 || (endFacing && z >= 0) ? 0.5 + 0.5 * u : 0.5 * (1 - u);
        uv[(i + k) * 2 + 1] = 0.5 * t;
      }
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/** UV แบบกล่องสำหรับคาร์บอน (ให้ลายทอเห็นขนาดสม่ำเสมอ) */
function projectCarbonUV(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  const scale = 1.0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    if (ay >= ax && ay >= az) {
      uv[i * 2] = x * scale;
      uv[i * 2 + 1] = z * scale;
    } else if (az >= ax) {
      uv[i * 2] = x * scale;
      uv[i * 2 + 1] = y * scale;
    } else {
      uv[i * 2] = z * scale;
      uv[i * 2 + 1] = y * scale;
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

// ---------------------------------------------------------------------------
// Collector
// ---------------------------------------------------------------------------

class Collector {
  parts = new Map<Bucket, THREE.BufferGeometry[]>();
  add(bucket: Bucket, geo: THREE.BufferGeometry): void {
    let arr = this.parts.get(bucket);
    if (!arr) {
      arr = [];
      this.parts.set(bucket, arr);
    }
    arr.push(geo);
  }
}

// ---------------------------------------------------------------------------
// Body profiles per family
// ---------------------------------------------------------------------------

interface Profile {
  family: BodyFamily;
  /** ความสูงหลังคา/จุดสูงสุดของตัวถัง (ไม่รวมปีก) */
  roofY: number;
  /** ครึ่งความกว้างตัวถังสูงสุด */
  bodyHW: number;
  closed: boolean;
}

function profileFor(spec: FullPhaseCarSpec, d: Dims): Profile {
  const family = bodyFamilyOf(spec.car_class);
  switch (family) {
    case "formula":
      return { family, roofY: d.H * 0.62, bodyHW: Math.min(d.W * 0.2, 0.36), closed: false };
    case "hypercar":
      return { family, roofY: d.H * 0.9, bodyHW: d.W * 0.5, closed: true };
    case "lmp2":
      return { family, roofY: d.H * 0.9, bodyHW: d.W * 0.5, closed: true };
    case "gt":
      return { family, roofY: d.H * 0.9, bodyHW: d.W * 0.5, closed: true };
    case "touring":
      return { family, roofY: d.H * 0.985, bodyHW: d.W * 0.5, closed: true };
  }
}

interface Anchors {
  noseX: number;
  tailX: number;
  roofTopY: number;
  roofCenterX: number;
  roofHalfLen: number;
  sideZ: number;
  sidePlateX: number;
  sidePlateY: number;
  windshieldBaseX: number;
  windshieldTopX: number;
  windshieldBaseY: number;
  windshieldTopY: number;
  hoodY: number;
  hoodX: number;
  rearDeckY: number;
  cockpitFloorY: number;
  driverZ: number;
}

function buildClosedBody(
  c: Collector,
  spec: FullPhaseCarSpec,
  d: Dims,
  q: Quality,
  prof: Profile,
): Anchors {
  const fam = prof.family;
  const L = d.L;
  const hw = prof.bodyHW;
  const gc = Math.max(d.gc, 0.03);
  const nose = L / 2;
  const tail = -L / 2;
  const id = spec.id;

  // ความสูงลักษณะเฉพาะ
  const belt = fam === "touring" ? d.H * 0.56 : fam === "gt" ? d.H * 0.6 : d.H * 0.62; // แนวขอบกระจก
  const roof = prof.roofY;
  const noseTop = fam === "touring" ? d.H * 0.5 : fam === "gt" ? d.H * 0.46 : d.H * 0.34;
  const tailTop = fam === "touring" ? d.H * 0.62 : fam === "gt" ? d.H * 0.62 : d.H * 0.5;

  // ตำแหน่งห้องโดยสารตามยาว (สัดส่วนของความยาวจากท้าย)
  let cabinFront: number; // x ฐานกระจกหน้า
  let cabinRear: number; // x ฐานกระจกหลัง
  let roofFront: number;
  let roofRear: number;
  if (fam === "touring") {
    cabinFront = L * 0.12; roofFront = L * 0.02; roofRear = -L * 0.2; cabinRear = -L * 0.33;
  } else if (fam === "gt") {
    if (id === "dm_lmgt3_rear") { cabinFront = L * 0.1; roofFront = -L * 0.02; roofRear = -L * 0.16; cabinRear = -L * 0.36; }
    else if (id === "dm_lmgt3_mid") { cabinFront = L * 0.14; roofFront = L * 0.02; roofRear = -L * 0.12; cabinRear = -L * 0.26; }
    else { cabinFront = L * 0.12; roofFront = L * 0.0; roofRear = -L * 0.14; cabinRear = -L * 0.32; }
  } else if (fam === "hypercar") {
    cabinFront = L * 0.1; roofFront = -L * 0.02; roofRear = -L * 0.12; cabinRear = -L * 0.24;
  } else {
    cabinFront = L * 0.1; roofFront = -L * 0.01; roofRear = -L * 0.12; cabinRear = -L * 0.25;
  }

  const inset = fam === "lmp2" || fam === "hypercar" ? 0.86 : 0.94; // จมูกแคบกว่าซุ้มล้อใน prototype
  const noseHW = hw * (fam === "touring" ? 0.9 : fam === "gt" ? 0.9 : 0.62 * inset + 0.2);
  const tailHW = hw * (fam === "lmp2" || fam === "hypercar" ? 0.8 : 0.93);

  // ซุ้มล้อ: ใต้ท้องช่วงล้อถูกยกขึ้นเหนือยาง และตัวถังช่วงล้อแคบลงให้แคบกว่าขอบในของยาง
  // เพื่อให้เห็นล้อครบทั้งวงจากด้านข้าง (flush stance: ขอบนอกยางอยู่ชิดขอบโป่งซุ้มล้อ)
  const innerF = d.tf / 2 - d.wf / 2;
  const innerR = d.tr / 2 - d.wr / 2;
  const wellHWF = Math.min(hw * 0.97, innerF - 0.012);
  const wellHWR = Math.min(hw * 0.97, innerR - 0.012);
  const archF = d.rf * 2 + 0.035;
  const archR = d.rr * 2 + 0.035;
  const fwF = d.wb / 2;
  const fwR = -d.wb / 2;
  const stations: Station[] = [
    { x: tail + L * 0.012, hw: tailHW * 0.92, yb: gc + 0.06, yt: tailTop * 0.92, round: 0.35 },
    { x: tail + L * 0.06, hw: tailHW, yb: gc, yt: tailTop, round: 0.35 },
    { x: fwR - d.rr - 0.16, hw: tailHW * 0.98, yb: gc, yt: belt * 0.98, round: 0.4 },
    { x: fwR - d.rr - 0.06, hw: wellHWR, yb: archR, yt: belt * 0.98, round: 0.4 },
    { x: fwR, hw: wellHWR, yb: archR, yt: belt, round: 0.42 },
    { x: fwR + d.rr + 0.06, hw: wellHWR, yb: archR, yt: belt, round: 0.42 },
    { x: fwR + d.rr + 0.16, hw: hw * 0.985, yb: gc, yt: belt, round: 0.42 },
    { x: cabinRear, hw: hw * 0.97, yb: gc, yt: belt * 1.02, round: 0.45 },
    { x: 0, hw: hw * 0.97, yb: gc, yt: belt * 1.02, round: 0.45 },
    { x: cabinFront, hw: hw * 0.96, yb: gc, yt: belt, round: 0.45 },
    { x: fwF - d.rf - 0.16, hw: hw * 0.985, yb: gc, yt: belt * 0.95, round: 0.42 },
    { x: fwF - d.rf - 0.06, hw: wellHWF, yb: archF, yt: belt * 0.95, round: 0.42 },
    { x: fwF, hw: wellHWF, yb: archF, yt: belt * 0.9, round: 0.42 },
    { x: fwF + d.rf + 0.06, hw: wellHWF, yb: archF, yt: noseTop * 1.3, round: 0.4 },
    { x: fwF + d.rf + 0.16, hw: hw * 0.95, yb: gc, yt: noseTop * 1.22, round: 0.4 },
    { x: nose - L * 0.07, hw: noseHW * 1.04, yb: gc, yt: noseTop * 1.08, round: 0.4 },
    { x: nose - L * 0.012, hw: noseHW * 0.9, yb: gc + 0.01, yt: noseTop, round: 0.45 },
  ];
  stations.sort((a, b) => a.x - b.x);
  // สถานีอื่น (เช่น cabinRear) ที่ตกอยู่ในช่วงซุ้มล้อ ต้องยกใต้ท้องขึ้นเหนือยางและแคบกว่าขอบในยางด้วย
  for (const st of stations) {
    for (const [ax, rad, wellHW, arch] of [[fwF, d.rf, wellHWF, archF], [fwR, d.rr, wellHWR, archR]] as const) {
      if (Math.abs(st.x - ax) <= rad + 0.06) {
        st.yb = Math.max(st.yb, arch);
        st.hw = Math.min(st.hw, wellHW);
      }
    }
  }
  c.add("paint", loft(stations, q.ring));

  // พื้นล่าง / floor สีคาร์บอน
  {
    const innerMin = Math.min(d.tf / 2 - d.wf / 2, d.tr / 2 - d.wr / 2);
    c.add("carbon", place(box(L * 0.9, 0.02, Math.max(0.6, (innerMin - 0.02) * 2)), [0, gc + 0.005, 0]));
  }

  // หลังคา + กระจก (greenhouse)
  const cabinHW = hw * (fam === "hypercar" ? 0.56 : fam === "lmp2" ? 0.58 : fam === "touring" ? 0.86 : 0.8);
  const roofHW = cabinHW * (fam === "hypercar" || fam === "lmp2" ? 0.72 : 0.9);
  const gh: Station[] = [
    { x: cabinRear, hw: cabinHW * 0.9, yb: belt * 0.96, yt: belt * 1.04, round: 0.5 },
    { x: roofRear, hw: roofHW, yb: belt * 0.96, yt: roof, round: fam === "hypercar" ? 0.9 : 0.6 },
    { x: roofFront, hw: roofHW, yb: belt * 0.96, yt: roof, round: fam === "hypercar" ? 0.9 : 0.6 },
    { x: cabinFront, hw: cabinHW * 0.92, yb: belt * 0.94, yt: belt * 1.03, round: 0.5 },
  ];
  // greenhouse เป็นกระจกเข้ม แล้วมีแผ่นหลังคาสีตัวถังทับด้านบน
  c.add("glass", loft(gh, q.ring));
  const roofPlateY = roof - 0.012;
  c.add("paint", place(box(Math.max(roofFront - roofRear, 0.2) + L * 0.02, 0.025, roofHW * 1.7), [(roofFront + roofRear) / 2, roofPlateY, 0]));
  // เสาหลังคาด้านข้างสีตัวถัง (A/C pillars) แบบบาง
  for (const s of [-1, 1]) {
    c.add("paint", tiltedBox(Math.hypot(roofFront - cabinFront, roof - belt) , 0.03, 0.035,
      [(roofFront + cabinFront) / 2, (roof + belt) / 2, s * cabinHW * 0.9],
      Math.atan2(roof - belt, roofFront - cabinFront)));
  }

  // shark fin สำหรับ prototype/hypercar
  if (fam === "hypercar" || fam === "lmp2") {
    const finLen = fam === "hypercar" ? L * 0.34 : L * 0.28;
    const finTop = Math.min(d.H * 0.985, roof + 0.08);
    const finStart = roofRear + 0.05;
    const shape = new THREE.Shape();
    shape.moveTo(finStart, roof - 0.02);
    shape.lineTo(finStart - finLen, roof - 0.02);
    shape.lineTo(finStart - finLen, tailTop * 0.95);
    shape.lineTo(finStart - finLen * 0.35, finTop);
    shape.lineTo(finStart, finTop - 0.01);
    shape.closePath();
    const fin = new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: false });
    fin.translate(0, 0, -0.009);
    // shape x -> car x, shape y -> car y, depth -> z : already aligned
    c.add("paint", fin);
    // roof air intake scoop
    c.add("paint", place(box(0.32, 0.07, 0.16), [roofFront - 0.05, roof + 0.02, 0]));
    c.add("interior", place(box(0.02, 0.05, 0.12), [roofFront + 0.11, roof + 0.02, 0]));
  }

  // โป่งซุ้มล้อ (fender flares) ทุกคันปิด: โค้งเหนือยาง ขอบนอกเสมอข้างตัวถัง
  {
    for (const sgn of [-1, 1]) {
      for (const ax of [d.wb / 2, -d.wb / 2]) {
        const r = (ax > 0 ? d.rf : d.rr) * 1.1;
        const flare = new THREE.CylinderGeometry(r, r, 0.07, Math.max(10, q.ring), 1, false, -Math.PI / 2, Math.PI);
        flare.rotateX(-Math.PI / 2);
        flare.translate(ax, (ax > 0 ? d.rf : d.rr), sgn * (hw - 0.036));
        c.add("paint", flare);
        // ขอบซุ้มสีเข้มด้านในซุ้ม (wheel arch liner)
        const liner = new THREE.CylinderGeometry(r * 0.97, r * 0.97, 0.012, Math.max(10, q.ring), 1, false, -Math.PI / 2, Math.PI);
        liner.rotateX(-Math.PI / 2);
        liner.translate(ax, (ax > 0 ? d.rf : d.rr), sgn * (hw - 0.075));
        c.add("interior", liner);
      }
    }
    // hood vents
    if (q.detail > 0 && (fam === "gt" || fam === "touring")) {
      for (const sgn of [-1, 1]) {
        c.add("interior", place(box(0.26, 0.012, 0.07), [d.wb / 2 + 0.25, noseTop * 1.2 + 0.012, sgn * hw * 0.35]));
      }
    }
  }

  // side skirts
  for (const s of [-1, 1]) {
    // สเกิร์ตข้างอยู่ระหว่างล้อหน้า-หลังเท่านั้น ไม่ยื่นเข้าไปทับล้อ
    const skirtLen = Math.max(0.4, d.wb - d.rf - d.rr - 0.16);
    c.add("carbon", place(box(skirtLen, 0.035, 0.05), [0, gc + 0.012, s * (hw - 0.02)]));
  }

  // mirrors
  const mirrorX = cabinFront - 0.05;
  for (const s of [-1, 1]) {
    const mz = s * (hw - 0.0);
    c.add("paint", place(box(0.12, 0.06, 0.07), [mirrorX, belt + 0.06, s * (hw - 0.045)]));
    c.add("carbon", place(box(0.05, 0.025, 0.06), [mirrorX, belt + 0.035, s * (hw - 0.08)]));
    void mz;
  }

  const driverZ = spec.cockpit.driver_side === "center" ? 0 : -0.34;
  return {
    noseX: nose,
    tailX: tail,
    roofTopY: roof,
    roofCenterX: (roofFront + roofRear) / 2,
    roofHalfLen: Math.max((roofFront - roofRear) / 2, 0.15),
    sideZ: hw,
    sidePlateX: fam === "touring" ? -L * 0.02 : fam === "gt" ? -L * 0.02 : -d.wb * 0.05,
    sidePlateY: belt * 0.55,
    windshieldBaseX: cabinFront,
    windshieldTopX: roofFront,
    windshieldBaseY: belt,
    windshieldTopY: roof,
    hoodY: noseTop * 1.2,
    hoodX: d.wb / 2 + 0.3,
    rearDeckY: tailTop,
    cockpitFloorY: gc + 0.08,
    driverZ: spec.cockpit.driver_side === "center" ? 0 : Math.max(driverZ, -cabinHW * 0.45),
  };
}

function buildFormulaBody(c: Collector, spec: FullPhaseCarSpec, d: Dims, q: Quality): Anchors {
  const L = d.L;
  const nose = L / 2;
  const tail = -L / 2;
  const gc = Math.max(d.gc, 0.025);
  const halo = spec.id === "dm_formula_halo";
  const tubHW = halo ? 0.34 : 0.31;

  const stations: Station[] = [
    { x: tail + L * 0.1, hw: 0.16, yb: gc + 0.08, yt: d.H * 0.42, round: 0.5 },
    { x: -d.wb / 2 + 0.1, hw: 0.2, yb: gc + 0.04, yt: d.H * 0.46, round: 0.5 },
    { x: -d.wb * 0.2, hw: tubHW, yb: gc, yt: d.H * 0.5, round: 0.55 },
    { x: d.wb * 0.05, hw: tubHW * 0.95, yb: gc, yt: d.H * 0.46, round: 0.55 },
    { x: d.wb * 0.25, hw: tubHW * 0.7, yb: gc, yt: d.H * 0.36, round: 0.6 },
    { x: d.wb / 2 - 0.1, hw: 0.15, yb: gc + 0.02, yt: d.H * 0.28, round: 0.65 },
    { x: nose - L * 0.1, hw: 0.09, yb: gc + 0.05, yt: d.H * 0.22, round: 0.7 },
  ];
  c.add("paint", loft(stations, q.ring));

  // floor / plank
  c.add("carbon", place(box(L * 0.62, 0.018, tubHW * 2.2), [-L * 0.05, gc + 0.004, 0]));

  // sidepods
  for (const s of [-1, 1]) {
    const pod: Station[] = [
      { x: -d.wb / 2 + 0.25, hw: 0.1, yb: gc + 0.02, yt: d.H * 0.3, round: 0.5 },
      { x: -d.wb * 0.15, hw: 0.2, yb: gc + 0.01, yt: d.H * 0.4, round: 0.5 },
      { x: d.wb * 0.12, hw: 0.19, yb: gc + 0.01, yt: d.H * 0.38, round: 0.5 },
    ];
    const g = loft(pod, Math.max(8, q.ring / 2));
    g.translate(0, 0, s * (tubHW + 0.17));
    c.add("paint", g);
    // intake mouth
    c.add("interior", place(box(0.015, 0.12, 0.2), [d.wb * 0.12 + 0.005, d.H * 0.22, s * (tubHW + 0.17)]));
  }

  // engine cover + airbox behind driver
  const cover: Station[] = [
    { x: tail + L * 0.12, hw: 0.08, yb: d.H * 0.3, yt: d.H * 0.5, round: 0.6 },
    { x: -d.wb * 0.25, hw: 0.17, yb: d.H * 0.32, yt: d.H * 0.66, round: 0.6 },
    { x: -0.35, hw: 0.16, yb: d.H * 0.36, yt: d.H * 0.62, round: 0.6 },
  ];
  c.add("paint", loft(cover, Math.max(8, q.ring / 2)));
  // airbox intake (top reaches near H, halo reaches H)
  const airTop = halo ? d.H * 0.9 : d.H * 0.97;
  c.add("paint", place(box(0.26, airTop - d.H * 0.55, 0.2), [-0.62, (airTop + d.H * 0.55) / 2, 0]));
  c.add("interior", place(box(0.015, 0.1, 0.13), [-0.485, airTop - 0.08, 0]));

  // cockpit opening surround
  c.add("interior", place(box(0.7, 0.02, tubHW * 1.3), [-0.05, d.H * 0.47, 0]));

  // halo
  if (halo) {
    const baseY = d.H * 0.5;
    c.add("carbon", haloArch(-0.05, baseY, d.H - 0.025, tubHW * 0.95, 0.42, 0.024, q.ring));
    c.add("carbon", strut(new THREE.Vector3(0.42, d.H - 0.03, 0), new THREE.Vector3(0.5, d.H * 0.46, 0), 0.02, 6));
  } else {
    // F4 roll hoop behind driver
    c.add("carbon", haloArch(-0.62, d.H * 0.55, d.H - 0.02, 0.12, -0.62, 0.02, q.ring));
  }

  // wishbone suspension (static, attached to chassis)
  const seg = q.detail === 2 ? 6 : 4;
  for (const s of [-1, 1]) {
    const fx = d.wb / 2;
    const rx = -d.wb / 2;
    const fz = s * (d.tf / 2 - d.wf / 2 - 0.01);
    const rz = s * (d.tr / 2 - d.wr / 2 - 0.01);
    const bodyFz = s * tubHW * 0.8;
    const bodyRz = s * 0.2;
    for (const yy of [d.rf * 0.45, d.rf * 1.35]) {
      c.add("carbon", strut(new THREE.Vector3(fx + 0.18, yy, bodyFz), new THREE.Vector3(fx, yy, fz), 0.014, seg));
      c.add("carbon", strut(new THREE.Vector3(fx - 0.22, yy, bodyFz), new THREE.Vector3(fx, yy, fz), 0.014, seg));
    }
    for (const yy of [d.rr * 0.45, d.rr * 1.35]) {
      c.add("carbon", strut(new THREE.Vector3(rx + 0.25, yy, bodyRz), new THREE.Vector3(rx, yy, rz), 0.014, seg));
      c.add("carbon", strut(new THREE.Vector3(rx - 0.15, yy, bodyRz), new THREE.Vector3(rx, yy, rz), 0.014, seg));
    }
  }

  return {
    noseX: nose,
    tailX: tail,
    roofTopY: d.H * 0.5,
    roofCenterX: -0.1,
    roofHalfLen: 0.2,
    sideZ: tubHW + 0.36,
    sidePlateX: -d.wb * 0.12,
    sidePlateY: d.H * 0.24,
    windshieldBaseX: 0.3,
    windshieldTopX: 0.2,
    windshieldBaseY: d.H * 0.45,
    windshieldTopY: d.H * 0.5,
    hoodY: d.H * 0.3,
    hoodX: d.wb * 0.3,
    rearDeckY: d.H * 0.5,
    cockpitFloorY: gc + 0.05,
    driverZ: 0,
  };
}

// ---------------------------------------------------------------------------
// Aero
// ---------------------------------------------------------------------------

function buildAero(c: Collector, d: Dims, q: Quality, a: Anchors, fam: BodyFamily): void {
  const nose = a.noseX;
  const tail = a.tailX;
  const gc = Math.max(d.gc * 0.6, 0.018);

  if (fam === "formula") {
    // front wing multi-element + endplates, leading edge at nose
    const fwW = d.W * 0.98;
    const fwX = nose - 0.2;
    c.add("carbon", place(box(0.36, 0.018, fwW), [fwX, gc + 0.03, 0]));
    c.add("paint", place(box(0.16, 0.016, fwW * 0.96), [fwX - 0.12, gc + 0.075, 0], [0, 0, -0.18]));
    if (q.detail > 0) c.add("paint", place(box(0.1, 0.014, fwW * 0.9), [fwX - 0.2, gc + 0.11, 0], [0, 0, -0.28]));
    for (const s of [-1, 1]) {
      c.add("paint", place(box(0.42, 0.16, 0.014), [fwX - 0.02, gc + 0.09, s * (fwW / 2 - 0.007)]));
    }
    // nose tip to reach length: nose cone end
    c.add("paint", place(box(0.08, 0.06, 0.12), [nose - 0.04, Math.max(d.gc, 0.03) + 0.1, 0]));
    // rear wing two elements + endplates at tail
    const rwY = d.H * 0.86;
    const rwW = Math.min(d.W * 0.55, 1.05);
    c.add("paint", place(box(0.26, 0.02, rwW), [tail + 0.15, rwY, 0], [0, 0, 0.15]));
    c.add("carbon", place(box(0.14, 0.018, rwW), [tail + 0.1, rwY + 0.09, 0], [0, 0, 0.3]));
    for (const s of [-1, 1]) {
      c.add("paint", place(box(0.36, 0.3, 0.014), [tail + 0.18, rwY + 0.02, s * (rwW / 2)]));
    }
    for (const s of [-1, 1]) {
      c.add("carbon", place(box(0.03, rwY - d.H * 0.4, 0.025), [tail + 0.2, (rwY + d.H * 0.4) / 2, s * 0.08]));
    }
    // rear crash structure end
    c.add("carbon", place(box(0.1, 0.1, 0.14), [tail + 0.05, d.H * 0.36, 0]));
    // diffuser
    c.add("carbon", place(box(0.4, 0.02, 0.7), [tail + 0.32, Math.max(d.gc, 0.025) + 0.01, 0]));
    return;
  }

  // ---- closed-wheel cars ----
  const splitW = d.W * 0.97;
  {
    // กันชนหน้า / lower fascia: ปิดช่วงใต้จมูกให้ทึบต่อเนื่องจากฝากระโปรงลงมาถึงสปลิตเตอร์
    const bumperRear = d.wb / 2 + d.rf + 0.06;
    const bumperFront = nose - 0.03;
    const bumperLen = bumperFront - bumperRear;
    const fasciaTop = fam === "touring" ? d.H * 0.4 : fam === "gt" ? d.H * 0.36 : d.H * 0.27;
    const fasciaBot = gc + 0.012;
    const fasciaHW = d.W * (fam === "hypercar" || fam === "lmp2" ? 0.36 : 0.43);
    const fascia: Station[] = [
      { x: bumperRear, hw: fasciaHW * 1.02, yb: fasciaBot, yt: fasciaTop, round: 0.3 },
      { x: bumperFront - bumperLen * 0.35, hw: fasciaHW, yb: fasciaBot, yt: fasciaTop * 0.96, round: 0.3 },
      { x: bumperFront, hw: fasciaHW * 0.9, yb: fasciaBot + 0.005, yt: fasciaTop * 0.86, round: 0.35 },
    ];
    c.add("paint", loft(fascia, Math.max(10, q.ring)));
    // กระจังหน้า / ช่องรับลมกลาง สีเข้ม ฝังเข้าไปในกันชน
    const grilleW = fasciaHW * (fam === "touring" ? 1.1 : 0.95);
    const grilleH = (fasciaTop - fasciaBot) * 0.5;
    const grilleY = fasciaBot + (fasciaTop - fasciaBot) * 0.42;
    c.add("interior", place(box(0.03, grilleH, grilleW), [bumperFront - 0.004, grilleY, 0]));
    if (q.detail > 0) {
      // ซี่กระจังแนวนอน
      for (let i = 0; i < 3; i++) {
        c.add("carbon", place(box(0.012, 0.008, grilleW * 0.94), [bumperFront + 0.012, grilleY - grilleH * 0.3 + i * grilleH * 0.3, 0]));
      }
    }
    // ช่องรับลมข้างสีเข้ม
    for (const sgn of [-1, 1]) {
      c.add("interior", place(box(0.025, grilleH * 0.8, fasciaHW * 0.32), [bumperFront - 0.03, grilleY, sgn * fasciaHW * 0.78], [0, sgn * 0.35, 0]));
    }
    // สปลิตเตอร์เชื่อมกับฐานกันชน
    c.add("carbon", place(box(0.12, 0.03, splitW * 0.9), [bumperFront - 0.04, gc + 0.012, 0]));
  }
  // front splitter reaches nose
  c.add("carbon", place(box(0.34, 0.022, splitW), [nose - 0.17, gc + 0.011, 0]));
  if (fam === "touring") {
    // front lip
    c.add("carbon", place(box(0.12, 0.05, splitW * 0.92), [nose - 0.06, gc + 0.035, 0]));
  } else {
    // diveplanes / canards
    const n = fam === "gt" ? 2 : 1;
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        c.add("carbon", place(box(0.16, 0.012, 0.1), [nose - 0.2 - i * 0.0, gc + 0.12 + i * 0.07, s * (splitW / 2 - 0.06)], [s * 0.25, 0, 0]));
      }
    }
  }

  // rear wing
  if (fam === "touring") {
    // trunk lip spoiler
    c.add("paint", place(box(0.16, 0.025, d.W * 0.7), [tail + 0.2, a.rearDeckY + 0.03, 0], [0, 0, -0.12]));
  } else {
    const wingY = d.H - 0.035;
    const wingW = d.W * (fam === "gt" ? 0.9 : 0.92);
    const wingX = tail + 0.2;
    c.add("carbon", place(box(0.32, 0.022, wingW), [wingX, wingY, 0], [0, 0, 0.12]));
    if (q.detail > 0) c.add("carbon", place(box(0.1, 0.016, wingW * 0.98), [wingX - 0.14, wingY + 0.045, 0], [0, 0, 0.35]));
    // endplates
    for (const s of [-1, 1]) {
      c.add("paint", place(box(0.42, 0.2, 0.014), [wingX - 0.02, wingY - 0.02, s * (wingW / 2 + 0.0)]));
    }
    if (fam === "gt") {
      // swan-neck: pylons from above the wing down to wing top, mounted on rear deck
      for (const s of [-1, 1]) {
        const z = s * wingW * 0.22;
        c.add("carbon", strut(new THREE.Vector3(wingX + 0.2, a.rearDeckY - 0.02, z), new THREE.Vector3(wingX + 0.12, wingY + 0.1, z), 0.018, 6));
        c.add("carbon", strut(new THREE.Vector3(wingX + 0.12, wingY + 0.1, z), new THREE.Vector3(wingX - 0.02, wingY + 0.012, z), 0.016, 6));
      }
    } else {
      // twin pylon
      for (const s of [-1, 1]) {
        const z = s * wingW * 0.16;
        c.add("carbon", place(box(0.05, wingY - a.rearDeckY + 0.05, 0.025), [wingX + 0.02, (wingY + a.rearDeckY) / 2, z]));
      }
    }
  }

  // diffuser with strakes
  const diffLen = 0.42;
  c.add("carbon", place(box(diffLen, 0.02, d.W * 0.72), [tail + diffLen / 2 + 0.01, gc + 0.03, 0], [0, 0, -0.12]));
  const strakes = fam === "hypercar" ? 6 : fam === "lmp2" ? 5 : 4;
  if (q.detail > 0) {
    for (let i = 0; i < strakes; i++) {
      const z = -d.W * 0.32 + (i / (strakes - 1)) * d.W * 0.64;
      c.add("carbon", place(box(diffLen * 0.9, 0.08, 0.012), [tail + diffLen / 2 + 0.01, gc + 0.06, z]));
    }
  }
  // rear bumper face to reach tail length
  c.add("carbon", place(box(0.03, 0.12, d.W * 0.7), [tail + 0.015, gc + 0.1, 0]));

  // side vents for prototypes
  if ((fam === "lmp2" || fam === "hypercar") && q.detail > 0) {
    for (const s of [-1, 1]) {
      c.add("interior", place(box(0.3, 0.08, 0.012), [-d.wb * 0.2, d.H * 0.32, s * (a.sideZ - 0.004)]));
    }
  }
}

// ---------------------------------------------------------------------------
// Lights
// ---------------------------------------------------------------------------

type DrlStyle = "slant" | "cu" | "bar" | "round";

function drlStyleFor(spec: FullPhaseCarSpec, fam: BodyFamily): DrlStyle {
  switch (spec.id) {
    case "dm_hx01":
    case "dm_lmgt3_mid":
      return "slant";
    case "dm_lmdh_v8":
    case "dm_gt07":
      return "cu";
    case "dm_lmp2":
    case "dm_p204":
    case "dm_lmgt3_rear":
      return "bar";
    case "dm_proto":
      return "slant";
    case "dm_gt_coupe":
      return "cu";
    case "dm_touring":
      return "round";
    default:
      return fam === "formula" ? "bar" : "slant";
  }
}

function buildLights(c: Collector, spec: FullPhaseCarSpec, d: Dims, a: Anchors, fam: BodyFamily, q: Quality): void {
  const style = drlStyleFor(spec, fam);
  const nose = a.noseX;
  if (fam === "formula") {
    // formula: small LED markers on nose sides + rear rain light
    for (const s of [-1, 1]) {
      c.add("housing", place(box(0.12, 0.03, 0.012), [nose - L_(d) * 0.16, d.H * 0.2, s * 0.075]));
      c.add("head", place(box(0.03, 0.016, 0.013), [nose - L_(d) * 0.16 + 0.035, d.H * 0.2, s * 0.077]));
      c.add("drl", place(box(0.09, 0.012, 0.014), [nose - L_(d) * 0.16, d.H * 0.2, s * 0.078]));
    }
  } else {
    const lampY = fam === "touring" ? d.H * 0.42 : fam === "gt" ? d.H * 0.38 : d.H * 0.3;
    const lampX = nose - d.L * 0.02;
    const lampZ = d.W * (fam === "hypercar" || fam === "lmp2" ? 0.3 : 0.34);
    for (const s of [-1, 1]) {
      const z = s * lampZ;
      // black housing
      c.add("housing", place(box(0.05, 0.09, 0.34), [lampX, lampY, z], [0, s * 0.25, 0]));
      // main LED projector
      c.add("head", place(box(0.02, 0.035, 0.08), [lampX + 0.028, lampY - 0.012, z]));
      const fx = lampX + 0.03;
      if (style === "slant") {
        c.add("drl", place(box(0.014, 0.014, 0.26), [fx, lampY + 0.02, z], [s * 0.45, 0, 0]));
      } else if (style === "cu") {
        // C/U shape: two horizontal bars + vertical connector
        c.add("drl", place(box(0.014, 0.012, 0.24), [fx, lampY + 0.032, z]));
        c.add("drl", place(box(0.014, 0.012, 0.24), [fx, lampY - 0.032, z]));
        c.add("drl", place(box(0.014, 0.076, 0.012), [fx, lampY, z + s * 0.115]));
      } else if (style === "bar") {
        c.add("drl", place(box(0.014, 0.014, 0.3), [fx, lampY + 0.03, z], [0, s * 0.2, 0]));
      } else {
        // touring: round LED rings (torus)
        const ring = new THREE.TorusGeometry(0.04, 0.008, 6, q.detail === 2 ? 18 : 10);
        ring.rotateY(Math.PI / 2);
        ring.translate(fx, lampY, z - s * 0.06);
        c.add("drl", ring);
        const ring2 = new THREE.TorusGeometry(0.04, 0.008, 6, q.detail === 2 ? 18 : 10);
        ring2.rotateY(Math.PI / 2);
        ring2.translate(fx, lampY, z + s * 0.06);
        c.add("drl", ring2);
      }
    }
  }

  // tail lights
  const tail = a.tailX;
  const tailY = fam === "formula" ? d.H * 0.42 : fam === "touring" ? d.H * 0.5 : d.H * 0.46;
  if (fam === "formula") {
    // rain light is the rear light; small brake LEDs beside it
    for (const s of [-1, 1]) {
      c.add("brake", place(box(0.014, 0.05, 0.03), [tail + 0.1, d.H * 0.36, s * 0.09]));
    }
  } else if (fam === "hypercar" || fam === "lmp2") {
    // full-width LED strip
    c.add("housing", place(box(0.02, 0.05, d.W * 0.7), [tail + 0.03, tailY, 0]));
    c.add("brake", place(box(0.022, 0.018, d.W * 0.66), [tail + 0.036, tailY, 0]));
  } else {
    for (const s of [-1, 1]) {
      c.add("housing", place(box(0.02, 0.07, 0.3), [tail + 0.035, tailY, s * d.W * 0.3]));
      c.add("brake", place(box(0.022, 0.016, 0.24), [tail + 0.042, tailY + 0.015, s * d.W * 0.3]));
      c.add("brake", place(box(0.022, 0.012, 0.2), [tail + 0.042, tailY - 0.015, s * d.W * 0.3]));
    }
  }

  // rain light centre rear
  const rainY = fam === "formula" ? d.H * 0.3 : Math.max(d.gc + 0.16, d.H * 0.2);
  const rainX = fam === "formula" ? tail + 0.1 : tail + 0.035;
  c.add("housing", place(box(0.02, 0.09, 0.07), [rainX - 0.004, rainY, 0]));
  c.add("rain", place(box(0.024, 0.07, 0.05), [rainX, rainY, 0]));

  // number panels on sides (illuminated at night) — sit just behind side number plate area, lower sill
  // position strip on roof rear / engine cover
  void q;
}

function L_(d: Dims): number {
  return d.L;
}

// ---------------------------------------------------------------------------
// Wheels
// ---------------------------------------------------------------------------

function tireGeometry(radius: number, width: number, seg: number, outSign: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(radius, radius, width, seg, 1, true);
  g.rotateX(Math.PI / 2); // axis along Z
  const parts: THREE.BufferGeometry[] = [g];
  // แก้มยางทั้งสองด้าน (วงแหวน) ปิดปลายกระบอกที่เปิดอยู่ ให้เห็นเนื้อยางเต็มวงจากทุกมุม
  for (const sgn of [-1, 1]) {
    const wall = new THREE.RingGeometry(radius * 0.6, radius * 0.995, seg, 1);
    wall.translate(0, 0, sgn * (width / 2 - 0.001));
    parts.push(wall);
  }
  // ปิดแก้มยางด้านใน (ฝั่งตัวรถ) เป็นแผ่นยางทึบ ไม่ให้จานเบรกเรืองแสงทะลุช่องกลางเมื่อมองจากด้านใน
  const inner = new THREE.CircleGeometry(radius * 0.995, seg);
  inner.translate(0, 0, -outSign * (width / 2 - 0.003));
  parts.push(inner);
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function rimGeometries(radius: number, width: number, q: Quality, outSign: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const rimR = radius * 0.66;
  // barrel
  const barrel = new THREE.CylinderGeometry(rimR, rimR, width * 0.82, q.wheelSeg, 1, true);
  barrel.rotateX(Math.PI / 2);
  out.push(barrel);
  const faceZ = outSign * (width * 0.5 - 0.012);
  // outer lip
  const lip = new THREE.TorusGeometry(rimR * 0.97, radius * 0.035, 6, q.wheelSeg);
  lip.translate(0, 0, faceZ);
  out.push(lip);
  // spokes
  const spokes = q.spokeCount;
  for (let i = 0; i < spokes; i++) {
    const ang = (i / spokes) * Math.PI * 2;
    const spoke = box(rimR * 0.9, radius * 0.07, width * 0.08);
    spoke.translate(rimR * 0.5, 0, 0);
    spoke.rotateZ(ang);
    spoke.translate(0, 0, faceZ - outSign * width * 0.02);
    out.push(spoke);
  }
  // hub
  const hub = new THREE.CylinderGeometry(radius * 0.12, radius * 0.12, width * 0.2, 10);
  hub.rotateX(Math.PI / 2);
  hub.translate(0, 0, faceZ);
  out.push(hub);
  return out;
}

function discGeometry(radius: number, seg: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, 0.028, seg, 1, false);
  g.rotateX(Math.PI / 2);
  // planar UV for disc texture on faces
  return g;
}

// ---------------------------------------------------------------------------
// Decal plane with flat UV
// ---------------------------------------------------------------------------

function decalPlane(w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  return g;
}

// ---------------------------------------------------------------------------
// Counts
// ---------------------------------------------------------------------------

export function countFullPhaseTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !isVisibleChain(mesh)) return;
    const g = mesh.geometry;
    const n = g.index ? g.index.count : g.attributes.position.count;
    const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1;
    tris += (n / 3) * inst;
  });
  return Math.round(tris);
}

export function countFullPhaseDrawCalls(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && isVisibleChain(mesh)) n += 1;
  });
  return n;
}

function isVisibleChain(o: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = o;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

interface WheelBinding {
  key: WheelKey;
  suspension: THREE.Object3D;
  steer: THREE.Object3D;
  spin: THREE.Object3D;
  radius: number;
  front: boolean;
  baseY: number;
}

function anchor(parent: THREE.Object3D, name: string, pos?: [number, number, number]): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  if (pos) g.position.set(pos[0], pos[1], pos[2]);
  parent.add(g);
  return g;
}

export function buildFullPhaseCar(spec: FullPhaseCarSpec, options: FullPhaseCarOptions = {}): FullPhaseVehicleRigHandles {
  const lod: LodLevel = options.lod ?? 0;
  const q = QUALITY[lod];
  const d = readDims(spec);
  const fam = bodyFamilyOf(spec.car_class);
  const prof = profileFor(spec, d);
  const mats = createRealisticVehicleMaterials(spec, lod, { textures: options.textures });
  const cast = options.castShadow ?? true;

  const root = new THREE.Group();
  root.name = "car_root";
  root.userData.carId = spec.id;
  const orient = anchor(root, "model_orient");
  const body = anchor(orient, "body");

  const c = new Collector();
  const a = fam === "formula" ? buildFormulaBody(c, spec, d, q) : buildClosedBody(c, spec, d, q, prof);
  buildAero(c, d, q, a, fam);
  buildLights(c, spec, d, a, fam, q);

  const bucketMat: Record<Bucket, THREE.Material> = {
    paint: mats.body_paint,
    carbon: mats.carbon,
    glass: mats.glass,
    interior: mats.interior,
    head: mats.headlight,
    drl: mats.drl,
    housing: mats.lamp_housing,
    brake: mats.brake_light,
    rain: mats.rain_light,
    panel: mats.number_panel,
    strip: mats.position_strip,
    alloy: mats.alloy,
  };

  const proceduralMeshes: THREE.Mesh[] = [];
  const mergedByBucket = new Map<Bucket, THREE.Mesh>();
  for (const b of BUCKETS) {
    const list = c.parts.get(b);
    if (!list || list.length === 0) continue;
    const merged = mergeGeometries(list);
    for (const g of list) g.dispose();
    if (b === "paint") projectBodyLiveryUV(merged, d);
    if (b === "carbon") projectCarbonUV(merged);
    const mesh = new THREE.Mesh(merged, bucketMat[b]);
    mesh.name = "body__" + b;
    mesh.castShadow = cast && b !== "glass";
    mesh.receiveShadow = options.receiveShadow ?? false;
    if (b === "glass") mesh.renderOrder = 2;
    body.add(mesh);
    proceduralMeshes.push(mesh);
    mergedByBucket.set(b, mesh);
  }

  // light anchor nodes (meshes are merged; anchors keep spec names and hold nothing visible)
  const lightAnchors: Record<string, THREE.Group> = {};
  for (const n of ["light_head_l", "light_head_r", "light_brake_l", "light_brake_r", "light_rain_rear"]) {
    lightAnchors[n] = anchor(body, n);
  }

  // ----- number plates: flat decals with own UV (side L/R double as illuminated number panels) -----
  const plateH = fam === "formula" ? 0.2 : 0.34;
  const plateW = plateH;
  const panelL = anchor(body, "light_number_panel_l");
  const panelR = anchor(body, "light_number_panel_r");
  const sideOffset = 0.006;
  {
    const gl = decalPlane(plateW, plateH);
    // หมุนรอบแกนตั้งของแผ่น (Y ของแผ่น = แกนตั้งรถ) 180° ให้หันออกด้านซ้าย โดยไม่กลับด้านบน-ล่าง
    gl.rotateY(Math.PI);
    gl.translate(a.sidePlateX, a.sidePlateY, -(a.sideZ + sideOffset));
    const ml = new THREE.Mesh(gl, mats.number_panel);
    ml.name = "number_plate_side_l";
    panelL.add(ml);
    proceduralMeshes.push(ml);

    const gr = decalPlane(plateW, plateH);
    gr.translate(a.sidePlateX, a.sidePlateY, a.sideZ + sideOffset);
    const mr = new THREE.Mesh(gr, mats.number_panel);
    mr.name = "number_plate_side_r";
    panelR.add(mr);
    proceduralMeshes.push(mr);
  }
  const decalAnchor = anchor(body, "livery_decal");
  if (fam !== "formula") {
    // nose plate, lying flat on the nose top, facing up
    const nosePlateSize = 0.26;
    const gn = decalPlane(nosePlateSize, nosePlateSize);
    gn.rotateX(-Math.PI / 2);
    gn.rotateY(Math.PI / 2);
    const nosePlateX = Math.min(a.hoodX, a.noseX - 0.45);
    gn.translate(nosePlateX, a.hoodY + 0.012, 0);
    const mn = new THREE.Mesh(gn, mats.number_plate);
    mn.name = "number_plate_nose";
    decalAnchor.add(mn);
    proceduralMeshes.push(mn);

    // roof plate
    const roofSize = Math.min(0.3, a.roofHalfLen * 1.4);
    const grf = decalPlane(roofSize, roofSize);
    grf.rotateX(-Math.PI / 2);
    grf.rotateY(Math.PI / 2);
    grf.translate(a.roofCenterX, a.roofTopY + 0.015, 0);
    const mrf = new THREE.Mesh(grf, mats.number_plate);
    mrf.name = "number_plate_roof";
    decalAnchor.add(mrf);
    proceduralMeshes.push(mrf);

    // sunstrip on windscreen
    const wsLen = Math.hypot(a.windshieldBaseX - a.windshieldTopX, a.windshieldTopY - a.windshieldBaseY);
    const ang = Math.atan2(a.windshieldTopY - a.windshieldBaseY, a.windshieldBaseX - a.windshieldTopX);
    const stripW = d.W * (fam === "touring" ? 0.6 : fam === "gt" ? 0.56 : 0.36);
    const stripH = Math.max(wsLen * 0.22, 0.07);
    const strip = new THREE.PlaneGeometry(stripW, stripH);
    // width across Z, height along the windshield slope, normal facing forward and up
    strip.rotateY(Math.PI / 2);
    strip.rotateZ(Math.PI / 2 - ang);
    const sx = a.windshieldTopX + (a.windshieldBaseX - a.windshieldTopX) * 0.16;
    const sy = a.windshieldTopY - (a.windshieldTopY - a.windshieldBaseY) * 0.16;
    strip.translate(sx + 0.015, sy + 0.01, 0);
    const ms = new THREE.Mesh(strip, mats.sunstrip);
    ms.name = "windscreen_sunstrip";
    decalAnchor.add(ms);
    proceduralMeshes.push(ms);
  } else {
    // formula: nose number on top of nose cone
    const gn = decalPlane(0.18, 0.18);
    gn.rotateX(-Math.PI / 2);
    gn.translate(a.noseX - d.L * 0.2, d.H * 0.27, 0);
    const mn = new THREE.Mesh(gn, mats.number_plate);
    mn.name = "number_plate_nose";
    decalAnchor.add(mn);
    proceduralMeshes.push(mn);
  }

  // position strip (LED) — on the roof rear edge or airbox
  const stripNode = anchor(body, "light_position_strip");
  {
    const gs = box(0.03, 0.015, fam === "formula" ? 0.14 : d.W * 0.22);
    const px = fam === "formula" ? -0.62 : a.roofCenterX - a.roofHalfLen + 0.02;
    const py = fam === "formula" ? d.H * 0.9 + 0.008 : a.roofTopY + 0.006;
    gs.translate(px, Math.min(py, d.H - 0.008), 0);
    const ms = new THREE.Mesh(gs, mats.position_strip);
    ms.name = "light_position_strip__led";
    stripNode.add(ms);
    proceduralMeshes.push(ms);
  }

  // ----- cockpit -----
  const cockpit = anchor(body, "cockpit_root");
  const eye = spec.cockpit.eye_point.position_m;
  const driverZ = spec.cockpit.driver_side === "center" ? 0 : eye.z;
  {
    const seat = box(0.42, 0.08, 0.4);
    seat.translate(eye.x - 0.05, a.cockpitFloorY + 0.04, driverZ);
    const seatBack = box(0.08, 0.42, 0.4);
    seatBack.translate(eye.x - 0.28, a.cockpitFloorY + 0.24, driverZ);
    const interiorMerged = mergeGeometries([seat, seatBack]);
    seat.dispose();
    seatBack.dispose();
    const mi = new THREE.Mesh(interiorMerged, mats.interior);
    mi.name = "cockpit_seat";
    cockpit.add(mi);
    proceduralMeshes.push(mi);
  }
  // steering wheel pivot: in front of driver eye, column along X
  const wheelPivot = anchor(cockpit, "steering_wheel_pivot", [eye.x + 0.42, eye.y - 0.2, driverZ]);
  {
    const style = spec.cockpit.wheel_style;
    const ww = style === "gt_butterfly" ? 0.3 : 0.27;
    const wh = style === "open_wheel_formula" ? 0.15 : 0.17;
    const parts: THREE.BufferGeometry[] = [];
    // rim: rounded rectangle frame in YZ plane (facing driver behind, -X)
    const t = 0.022;
    parts.push(place(box(t, t, ww), [0, wh / 2, 0]));
    parts.push(place(box(t, t, ww), [0, -wh / 2, 0]));
    parts.push(place(box(t, wh, t), [0, 0, ww / 2]));
    parts.push(place(box(t, wh, t), [0, 0, -ww / 2]));
    parts.push(place(box(0.03, 0.07, 0.1), [0.005, 0, 0]));
    const rim = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    const mw = new THREE.Mesh(rim, mats.interior);
    mw.name = "steering_wheel";
    wheelPivot.add(mw);
    proceduralMeshes.push(mw);
    // wheel-mounted display
    const disp = new THREE.Mesh(place(box(0.006, 0.045, 0.08), [-0.012, 0.005, 0]), mats.position_strip);
    disp.name = "steering_wheel_display";
    wheelPivot.add(disp);
  }
  // dash display
  const dash = anchor(cockpit, "dash_display_screen", [eye.x + 0.62, eye.y - 0.24, driverZ]);
  {
    const g = new THREE.PlaneGeometry(0.2, 0.09);
    g.rotateY(-Math.PI / 2); // face driver (-X)
    const m = new THREE.Mesh(g, mats.dash);
    m.name = "dash_display_screen__mfd";
    dash.add(m);
    proceduralMeshes.push(m);
  }
  // shift LEDs
  const shift = anchor(cockpit, "shift_leds", [eye.x + 0.6, eye.y - 0.15, driverZ]);
  {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      parts.push(place(box(0.008, 0.012, 0.012), [0, 0, -0.06 + i * 0.017]));
    }
    const g = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    const m = new THREE.Mesh(g, mats.drl);
    m.name = "shift_leds__leds";
    shift.add(m);
    proceduralMeshes.push(m);
  }
  // wiper
  const wiper = anchor(cockpit, "wiper_arm_pivot", [a.windshieldBaseX + 0.02, a.windshieldBaseY + 0.01, 0]);
  const hasWiper = spec.cockpit.has_wiper && fam !== "formula";
  if (hasWiper) {
    const arm = box(0.012, 0.012, 0.42);
    arm.translate(0.0, 0.006, 0.12);
    const m = new THREE.Mesh(arm, mats.interior);
    m.name = "wiper_arm";
    wiper.add(m);
    proceduralMeshes.push(m);
  } else {
    wiper.visible = false;
  }
  if (fam === "formula") anchor(cockpit, "halo");

  // cameras
  const camNodes = new Map<string, THREE.Object3D>();
  for (const cam of spec.cameras) {
    const g = anchor(orient, cam.node, [cam.position_m.x, cam.position_m.y, cam.position_m.z]);
    g.userData.fov_deg = cam.fov_deg;
    g.userData.look_ahead_m = cam.look_ahead_m;
    camNodes.set(cam.id, g);
  }
  for (const id of ["cam_cockpit", "cam_hood", "cam_chase", "cam_bumper"] as CameraMountId[]) {
    if (!camNodes.has(id)) camNodes.set(id, anchor(orient, id));
  }

  // ----- wheels -----
  const wheels: WheelBinding[] = [];
  const wheelMeshes: THREE.Mesh[] = [];
  for (const key of FULL_PHASE_WHEEL_KEYS) {
    const front = key[0] === "f";
    const left = key[1] === "l";
    const radius = front ? d.rf : d.rr;
    const width = front ? d.wf : d.wr;
    const x = front ? d.wb / 2 : -d.wb / 2;
    const z = (left ? -1 : 1) * (front ? d.tf : d.tr) / 2;
    const outSign = left ? -1 : 1;

    const suspension = anchor(orient, "suspension_" + key, [x, radius, z]);
    const steer = anchor(suspension, "wheel_" + key + "_steer");
    const caliper = anchor(steer, "wheel_" + key + "_caliper");
    const spin = anchor(steer, "wheel_" + key + "_spin");
    const tireN = anchor(spin, "wheel_" + key + "_tire");
    const rimN = anchor(spin, "wheel_" + key + "_rim");
    const discN = anchor(spin, "wheel_" + key + "_brake_disc");

    const tire = new THREE.Mesh(tireGeometry(radius, width, q.wheelSeg, outSign), mats.tire);
    tire.name = "wheel_" + key + "_tire__mesh";
    tire.castShadow = cast;
    tireN.add(tire);
    wheelMeshes.push(tire);

    const rimGeo = mergeGeometries(rimGeometries(radius, width, q, outSign));
    // คุมให้ขอบกระทะล้อ/ก้านไม่ยื่นพ้นแก้มยางด้านนอก (ความกว้างรวมไม่เกินตัวถัง)
    rimGeo.computeBoundingBox();
    const rb = rimGeo.boundingBox;
    if (rb) {
      const limit = width * 0.5 - 0.004;
      const outer = outSign > 0 ? rb.max.z : -rb.min.z;
      if (outer > limit && outer > 1e-6) rimGeo.scale(1, 1, limit / outer);
    }
    const rim = new THREE.Mesh(rimGeo, mats.alloy);
    rim.name = "wheel_" + key + "_rim__mesh";
    rimN.add(rim);
    wheelMeshes.push(rim);

    const disc = new THREE.Mesh(discGeometry(radius, q.wheelSeg), mats.brake_disc);
    disc.name = "wheel_" + key + "_brake_disc__mesh";
    disc.position.z = -outSign * width * 0.12;
    discN.add(disc);
    wheelMeshes.push(disc);

    // caliper on steer: sits at leading side of disc, inboard, does not spin
    const cal = new THREE.Mesh(box(radius * 0.22, radius * 0.62, 0.06), mats.caliper);
    cal.name = "wheel_" + key + "_caliper__mesh";
    cal.position.set(radius * 0.36, radius * 0.14, outSign * width * 0.22);
    caliper.add(cal);
    wheelMeshes.push(cal);

    wheels.push({ key, suspension, steer, spin, radius, front, baseY: radius });
  }

  // collision proxy (hidden)
  const proxy = anchor(orient, "collision_proxy");
  proxy.visible = false;
  proxy.userData.physicsSource = false;

  // ----- contact shadow -----
  const shadow = anchor(root, "contact_shadow");
  {
    const g = new THREE.PlaneGeometry(d.L * 1.04, d.W * 1.08);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mats.contact_shadow);
    m.name = "contact_shadow__plane";
    m.position.y = 0.008;
    m.renderOrder = -1;
    m.userData.excludeFromBounds = true;
    shadow.add(m);
    shadow.visible = options.contactShadow ?? true;
  }

  // ----- fit body to spec envelope (wheels are already exact 1:1) -----
  fitEnvelope(body, d);

  // re-project paint UV after fit
  const paintMesh = mergedByBucket.get("paint");
  if (paintMesh) projectBodyLiveryUV(paintMesh.geometry, d);

  let spinAngle = 0;
  let disposed = false;
  const lockDeg = spec.cockpit.steering_wheel_lock_deg.value ?? 150;
  const frontLock = spec.cockpit.front_wheel_steer_rad.value ?? 0.32;
  const steerRatio = frontLock > 1e-3 ? THREE.MathUtils.degToRad(lockDeg) / frontLock : 1;

  const handles: FullPhaseVehicleRigHandles = {
    root,
    spec,
    lod,
    triangles: 0,
    drawCalls: 0,
    applyPhysicsPose(pose) {
      root.position.set(pose.x_m, 0, -pose.y_m);
      root.rotation.set(0, pose.heading_rad, 0);
    },
    updateWheels(input) {
      const dt = Number.isFinite(input.dt_s) ? input.dt_s : 0;
      const speed = Number.isFinite(input.speed_mps) ? input.speed_mps : 0;
      spinAngle += speed * dt;
      const steerRad = input.steer_rad ?? 0;
      for (const w of wheels) {
        w.spin.rotation.z = -spinAngle / w.radius;
        if (w.front) w.steer.rotation.y = steerRad;
      }
      // พวงมาลัยหมุนรอบแกนคอพวงมาลัย (X) ตาม steer_rad
      wheelPivot.rotation.x = -steerRad * steerRatio;
      if (input.suspension_offset_m) {
        wheels.forEach((w, i) => {
          const off = input.suspension_offset_m?.[i] ?? 0;
          w.suspension.position.y = w.baseY + off;
        });
      }
    },
    setBrakeIntensity(intensity) {
      const k = THREE.MathUtils.clamp(Number.isFinite(intensity) ? intensity : 0, 0, 1);
      mats.brake_light.emissiveIntensity = mats.brakeBaseIntensity + (3.2 - mats.brakeBaseIntensity) * k;
    },
    setBrakeDiscHeat(heat) {
      const k = THREE.MathUtils.clamp(Number.isFinite(heat) ? heat : 0, 0, 1);
      mats.brake_disc.emissive.copy(mats.brakeDiscCold).lerp(mats.brakeDiscHot, k);
      mats.brake_disc.emissiveIntensity = 2.4 * k * k;
    },
    setHeadlightsEnabled(enabled, highBeam = false) {
      mats.headlight.emissiveIntensity = enabled ? (highBeam ? 3.2 : 2.2) : mats.headBaseIntensity;
      mats.drl.emissiveIntensity = enabled ? (highBeam ? 3.0 : 2.4) : 1.4;
    },
    updateRainLight(elapsed_s, enabled) {
      const on = enabled && Math.floor(elapsed_s * 8) % 2 === 0;
      mats.rain_light.emissiveIntensity = on ? 4.0 : 0.05;
    },
    updateWiper(elapsed_s, enabled) {
      if (!hasWiper) {
        wiper.rotation.x = 0;
        return;
      }
      if (!enabled) {
        wiper.rotation.x = 0;
        return;
      }
      // ปัดไปกลับ ~1.2 Hz
      const phase = (elapsed_s * 1.2) % 1;
      const tri = phase < 0.5 ? phase * 2 : 2 - phase * 2;
      wiper.rotation.x = tri * 1.25;
    },
    setNightLightsEnabled(enabled) {
      mats.number_panel.emissiveIntensity = enabled ? spec.lighting.light_number_panel_l.emissive_intensity : 0;
      mats.position_strip.emissiveIntensity = enabled ? spec.lighting.light_position_strip.emissive_intensity : 0;
    },
    getCameraMount(mode) {
      const node = camNodes.get("cam_" + mode);
      return node ?? orient;
    },
    swapWithGltfModel(gltfScene) {
      orient.add(gltfScene);
      gltfScene.updateMatrixWorld(true);
      let complete = true;
      for (const w of wheels) {
        const steer = gltfScene.getObjectByName("wheel_" + w.key + "_steer");
        const spin = gltfScene.getObjectByName("wheel_" + w.key + "_spin");
        if (!(steer && spin)) complete = false;
      }
      for (const m of proceduralMeshes) m.visible = false;
      if (complete) {
        for (const m of wheelMeshes) m.visible = false;
      }
      handles.triangles = countFullPhaseTriangles(root);
      handles.drawCalls = countFullPhaseDrawCalls(root);
      return complete;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      const seen = new Set<THREE.Material>();
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        const m = mesh.material;
        const list = Array.isArray(m) ? m : [m];
        for (const mm of list) {
          if (mm && !seen.has(mm)) {
            seen.add(mm);
          }
        }
      });
      mats.dispose();
      root.removeFromParent();
      root.clear();
    },
  };

  handles.triangles = countFullPhaseTriangles(root);
  handles.drawCalls = countFullPhaseDrawCalls(root);
  return handles;
}

/**
 * ปรับให้โมเดลอยู่ในกรอบสเปก: ถ้าแกนใดเกิน ให้ย่อเฉพาะแกนนั้นรอบจุดกำเนิด
 * และเลื่อนให้กึ่งกลางความยาวอยู่ที่ฐานล้อถ้าจำเป็น จากนั้นดันขึ้นถ้า min.y ติดลบ
 */
function fitEnvelope(body: THREE.Object3D, d: Dims): void {
  body.updateMatrixWorld(true);
  const box3 = new THREE.Box3().setFromObject(body);
  if (box3.isEmpty()) return;
  const size = box3.getSize(new THREE.Vector3());
  const sx = size.x > d.L ? d.L / size.x : 1;
  const sy = box3.max.y > d.H ? d.H / box3.max.y : 1;
  const sz = size.z > d.W ? d.W / size.z : 1;
  const cx = (box3.max.x + box3.min.x) / 2;
  const m = new THREE.Matrix4()
    .makeScale(sx, sy, sz)
    .multiply(new THREE.Matrix4().makeTranslation(-cx, 0, 0));
  const lift = box3.min.y * sy < 0 ? -box3.min.y * sy : 0;
  if (sx !== 1 || sy !== 1 || sz !== 1 || Math.abs(cx) > 1e-4 || lift > 0) {
    body.traverse((o) => {
      if (o === body) return;
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && o.parent === body) {
        mesh.geometry.applyMatrix4(m);
        if (lift > 0) mesh.geometry.translate(0, lift, 0);
      } else if (!mesh.isMesh) {
        o.position.set(o.position.x * sx - cx * sx, o.position.y * sy + lift, o.position.z * sz);
      } else {
        mesh.geometry.applyMatrix4(new THREE.Matrix4().makeScale(sx, sy, sz));
      }
    });
  }
}

export const FULL_PHASE_LOD_DISTANCES: readonly [number, number, number] = [0, 25, 70];

export interface FullPhaseCarLodResult {
  lod: THREE.LOD;
  levels: [FullPhaseVehicleRigHandles, FullPhaseVehicleRigHandles, FullPhaseVehicleRigHandles];
  dispose(): void;
}

export function buildFullPhaseCarLOD(
  spec: FullPhaseCarSpec,
  options: Omit<FullPhaseCarOptions, "lod"> = {},
): FullPhaseCarLodResult {
  const levels: [FullPhaseVehicleRigHandles, FullPhaseVehicleRigHandles, FullPhaseVehicleRigHandles] = [
    buildFullPhaseCar(spec, { ...options, lod: 0 }),
    buildFullPhaseCar(spec, { ...options, lod: 1 }),
    buildFullPhaseCar(spec, { ...options, lod: 2 }),
  ];
  const lod = new THREE.LOD();
  lod.name = "car_lod_" + spec.id;
  levels.forEach((h, i) => lod.addLevel(h.root, FULL_PHASE_LOD_DISTANCES[i]));
  return {
    lod,
    levels,
    dispose() {
      for (const h of levels) h.dispose();
      lod.removeFromParent();
    },
  };
}

/** bounding box ของตัวรถ ไม่รวม contact_shadow */
export function computeFullPhaseBounds(root: THREE.Object3D): THREE.Box3 {
  const out = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !isVisibleChain(mesh)) return;
    if (mesh.userData.excludeFromBounds) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const b = mesh.geometry.boundingBox;
    if (!b) return;
    const wb = b.clone().applyMatrix4(mesh.matrixWorld);
    out.union(wb);
  });
  return out;
}
