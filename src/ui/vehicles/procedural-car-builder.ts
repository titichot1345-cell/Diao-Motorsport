/**
 * Three.js Procedural Mesh Generator — Diao-Motorsport Phase 1
 *
 * แกนขวามือ: Y-up, หน้ารถ +X, ขวาของรถ +Z
 * car_root อยู่บนพื้น (y = 0) กลางฐานล้อ กลางความกว้างรถ
 *
 * Draw calls: ชิ้นส่วนตัวถังที่อยู่นิ่งถูกรวม (merge) ตามวัสดุ แล้วแปะไว้ใต้ node ชื่อตามสเปก
 * (chassis, aero_front, ...) ส่วน node อื่นในกลุ่มเดียวกันคงอยู่เป็น anchor ว่าง
 * ล้อ 4 วงใช้ InstancedMesh 2 ตัว (ยาง / กระทะล้อ) ที่ตาม matrix ของ wheel_*_tire / wheel_*_rim
 */
import * as THREE from "three";
import { createVehicleMaterials } from "./materials";
import { dim } from "./roster";
import type {
  CarModelSpec,
  LodLevel,
  ProceduralCarOptions,
  VehiclePoseInput,
  VehicleRigHandles,
  WheelKey,
  WheelUpdateInput,
} from "./types";

export const WHEEL_KEYS: readonly WheelKey[] = ["fl", "fr", "rl", "rr"];

export const REQUIRED_NODE_NAMES: readonly string[] = [
  "car_root",
  "model_orient",
  "body",
  "chassis",
  "aero_front",
  "aero_rear",
  "aero_diffuser",
  "aero_skirt_l",
  "aero_skirt_r",
  "cockpit",
  "light_head_l",
  "light_head_r",
  "light_brake_l",
  "light_brake_r",
  "livery_decal",
  ...WHEEL_KEYS.flatMap((k) => [
    `suspension_${k}`,
    `wheel_${k}_steer`,
    `wheel_${k}_spin`,
    `wheel_${k}_tire`,
    `wheel_${k}_rim`,
  ]),
  "collision_proxy",
];

type Bucket = "paint" | "carbon" | "glass" | "head" | "brake";
const BUCKETS: readonly Bucket[] = ["paint", "carbon", "glass", "head", "brake"];

interface Quality {
  /** จำนวนจุดรอบหน้าตัดลำตัว */
  ring: number;
  /** ตัวคูณจำนวนสถานีตามความยาว */
  stations: number;
  tubeRadial: number;
  tubeTubular: number;
  sphereW: number;
  sphereH: number;
  wheelSeg: number;
  bevel: number;
}

const QUALITY: Record<LodLevel, Quality> = {
  0: { ring: 18, stations: 0.55, tubeRadial: 6, tubeTubular: 14, sphereW: 12, sphereH: 8, wheelSeg: 20, bevel: 1 },
  1: { ring: 12, stations: 0.32, tubeRadial: 4, tubeTubular: 9, sphereW: 8, sphereH: 6, wheelSeg: 12, bevel: 0 },
  2: { ring: 6, stations: 0.12, tubeRadial: 3, tubeTubular: 5, sphereW: 5, sphereH: 3, wheelSeg: 6, bevel: 0 },
};

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

function toNonIndexedClean(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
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
  const clean = list.map(toNonIndexedClean);
  let total = 0;
  for (const g of clean) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  let o = 0;
  for (const g of clean) {
    const p = g.attributes.position;
    pos.set(p.array as Float32Array, o * 3);
    nor.set(g.attributes.normal.array as Float32Array, o * 3);
    uv.set(g.attributes.uv.array as Float32Array, o * 2);
    o += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

interface Place {
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

function place(geo: THREE.BufferGeometry, p: Place = {}): THREE.BufferGeometry {
  const pos = p.pos ?? [0, 0, 0];
  const rot = p.rot ?? [0, 0, 0];
  const sc = p.scale ?? [1, 1, 1];
  _e.set(rot[0], rot[1], rot[2], "XYZ");
  _q.setFromEuler(_e);
  _m.compose(_v.set(pos[0], pos[1], pos[2]), _q, _s.set(sc[0], sc[1], sc[2]));
  geo.applyMatrix4(_m);
  return geo;
}

/** กล่องขอบมน (ดินน้ำมัน) กว้างตาม X, สูงตาม Y, ลึกตาม Z ก่อนหมุน */
function roundedBox(w: number, h: number, d: number, r: number, q: Quality, p?: Place): THREE.BufferGeometry {
  const rad = Math.max(0.002, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
  const bevel = q.bevel;
  const bSize = bevel > 0 ? rad * 0.5 : 0;
  const iw = w - 2 * bSize;
  const ih = h - 2 * bSize;
  const ir = Math.max(0.001, Math.min(rad - bSize, iw / 2 - 1e-4, ih / 2 - 1e-4));
  const x0 = -iw / 2;
  const y0 = -ih / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x0 + ir, y0);
  shape.lineTo(x0 + iw - ir, y0);
  shape.quadraticCurveTo(x0 + iw, y0, x0 + iw, y0 + ir);
  shape.lineTo(x0 + iw, y0 + ih - ir);
  shape.quadraticCurveTo(x0 + iw, y0 + ih, x0 + iw - ir, y0 + ih);
  shape.lineTo(x0 + ir, y0 + ih);
  shape.quadraticCurveTo(x0, y0 + ih, x0, y0 + ih - ir);
  shape.lineTo(x0, y0 + ir);
  shape.quadraticCurveTo(x0, y0, x0 + ir, y0);
  const depth = Math.max(0.001, d - 2 * bSize);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bSize,
    bevelSize: bSize,
    bevelSegments: Math.max(1, bevel),
    curveSegments: q.ring >= 20 ? 4 : q.ring >= 14 ? 3 : q.ring >= 10 ? 2 : 1,
    steps: 1,
  });
  geo.translate(0, 0, -depth / 2);
  return place(geo, p);
}

/** ทรงรี (ellipsoid) */
function ellipsoid(rx: number, ry: number, rz: number, q: Quality, p?: Place): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, q.sphereW, q.sphereH);
  geo.scale(rx, ry, rz);
  return place(geo, p);
}

/** ท่อกลมจาก a ไป b (ใช้ทำปีกนกช่วงล่าง / เสาปีก) */
function rod(a: [number, number, number], b: [number, number, number], radius: number, q: Quality): THREE.BufferGeometry {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = Math.max(1e-4, dir.length());
  const geo = new THREE.CylinderGeometry(radius, radius, len, Math.max(3, Math.round(q.tubeRadial * 0.7)), 1, true);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const mid = va.clone().add(vb).multiplyScalar(0.5);
  geo.applyMatrix4(new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)));
  return geo;
}

/** ท่อตามเส้นโค้ง */
function tube(points: [number, number, number][], radius: number, q: Quality, closed = false): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((pt) => new THREE.Vector3(...pt)), closed);
  return new THREE.TubeGeometry(curve, q.tubeTubular, radius, q.tubeRadial, closed);
}

interface Station {
  x: number;
  hw: number; // ครึ่งความกว้าง
  yb: number; // ท้อง
  yt: number; // หลัง
  n?: number; // เลขชี้กำลัง superellipse (มาก = เหลี่ยมมน)
}

function sampleStations(keys: Station[], mult: number): Station[] {
  const out: Station[] = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    const segLen = Math.abs(b.x - a.x);
    const steps = Math.max(1, Math.round(segLen * 6 * mult));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      // smoothstep เพื่อให้รอยต่อสถานีมน
      const k = t * t * (3 - 2 * t);
      out.push({
        x: a.x + (b.x - a.x) * t,
        hw: a.hw + (b.hw - a.hw) * k,
        yb: a.yb + (b.yb - a.yb) * k,
        yt: a.yt + (b.yt - a.yt) * k,
        n: (a.n ?? 3) + ((b.n ?? 3) - (a.n ?? 3)) * k,
      });
    }
  }
  out.push({ ...keys[keys.length - 1] });
  return out;
}

/** ลำตัว loft ตามแกน X จากหน้าตัด superellipse ปิดหัวท้าย */
function loft(keys: Station[], q: Quality): THREE.BufferGeometry {
  const st = sampleStations(keys, q.stations);
  const R = q.ring;
  const positions: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const xMin = Math.min(...st.map((s) => s.x));
  const xMax = Math.max(...st.map((s) => s.x));

  for (let i = 0; i < st.length; i++) {
    const s = st[i];
    const n = s.n ?? 3;
    const yc = (s.yb + s.yt) / 2;
    const hh = Math.max(1e-3, (s.yt - s.yb) / 2);
    for (let j = 0; j < R; j++) {
      const t = (j / R) * Math.PI * 2;
      const c = Math.cos(t);
      const sn = Math.sin(t);
      const z = s.hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
      const y = yc + hh * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / n);
      positions.push(s.x, y, z);
      uvs.push((s.x - xMin) / Math.max(1e-6, xMax - xMin), j / R);
    }
  }
  for (let i = 0; i < st.length - 1; i++) {
    for (let j = 0; j < R; j++) {
      const j2 = (j + 1) % R;
      const a = i * R + j;
      const b = i * R + j2;
      const c = (i + 1) * R + j;
      const d = (i + 1) * R + j2;
      idx.push(a, b, c, b, d, c);
    }
  }
  // ปิดหัวท้าย
  const capStart = positions.length / 3;
  const first = st[0];
  const last = st[st.length - 1];
  positions.push(first.x, (first.yb + first.yt) / 2, 0);
  uvs.push(0, 0.5);
  positions.push(last.x, (last.yb + last.yt) / 2, 0);
  uvs.push(1, 0.5);
  for (let j = 0; j < R; j++) {
    const j2 = (j + 1) % R;
    idx.push(capStart, j2, j);
    const base = (st.length - 1) * R;
    idx.push(capStart + 1, base + j, base + j2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** ยาง: หน้าตัดขอบมน หมุนรอบแกน Z */
function tireGeometry(radius: number, width: number, q: Quality): THREE.BufferGeometry {
  const hw = width / 2;
  const inner = radius * 0.62;
  const pts: THREE.Vector2[] = [];
  if (q.wheelSeg <= 8) {
    // LOD2: หน้าตัดอย่างง่าย
    pts.push(new THREE.Vector2(inner, -hw));
    pts.push(new THREE.Vector2(radius, -hw * 0.8));
    pts.push(new THREE.Vector2(radius, hw * 0.8));
    pts.push(new THREE.Vector2(inner, hw));
  } else {
    const shoulder = Math.min(hw * 0.35, radius * 0.18);
    const arc = q.wheelSeg >= 24 ? 3 : 2;
    pts.push(new THREE.Vector2(inner, -hw));
    pts.push(new THREE.Vector2(radius - shoulder, -hw));
    for (let i = 1; i <= arc; i++) {
      const a = (i / arc) * (Math.PI / 2);
      pts.push(new THREE.Vector2(radius - shoulder + shoulder * Math.sin(a), -hw + shoulder - shoulder * Math.cos(a)));
    }
    pts.push(new THREE.Vector2(radius, hw - shoulder));
    for (let i = 1; i <= arc; i++) {
      const a = (i / arc) * (Math.PI / 2);
      pts.push(new THREE.Vector2(radius - shoulder + shoulder * Math.cos(a), hw - shoulder + shoulder * Math.sin(a)));
    }
    pts.push(new THREE.Vector2(inner, hw));
  }
  const geo = new THREE.LatheGeometry(pts, q.wheelSeg);
  // lathe หมุนรอบ Y → หมุนให้แกนเป็น Z
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** กระทะล้อ + ดุม อยู่ด้านนอกทั้งสองหน้า */
function rimGeometry(radius: number, width: number, q: Quality): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rimR = radius * 0.64;
  if (q.wheelSeg <= 8) {
    // LOD2: กระทะล้อเป็นทรงกระบอกปิดด้านข้างด้านเดียว
    const drum = new THREE.CylinderGeometry(rimR, rimR, width * 0.9, q.wheelSeg, 1, false);
    drum.rotateX(Math.PI / 2);
    parts.push(drum);
  } else {
    for (const side of [-1, 1]) {
      const disc = new THREE.CylinderGeometry(rimR, rimR * 0.96, width * 0.08, q.wheelSeg, 1);
      disc.rotateX(Math.PI / 2);
      disc.translate(0, 0, side * width * 0.44);
      parts.push(disc);
      const hub = new THREE.CylinderGeometry(rimR * 0.28, rimR * 0.28, width * 0.14, Math.max(6, q.wheelSeg / 2), 1);
      hub.rotateX(Math.PI / 2);
      hub.translate(0, 0, side * width * 0.43);
      parts.push(hub);
    }
    const barrel = new THREE.CylinderGeometry(rimR * 0.96, rimR * 0.96, width * 0.9, q.wheelSeg, 1, true);
    barrel.rotateX(Math.PI / 2);
    parts.push(barrel);
  }
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

// ---------------------------------------------------------------------------
// Livery UV projection (atlas: top half = มุมบน, bottom = แผงข้าง)
// ---------------------------------------------------------------------------

function projectLiveryUV(geo: THREE.BufferGeometry, length: number, width: number, height: number): void {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 3) {
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let k = 0; k < 3; k++) {
      nx += nor.getX(i + k);
      ny += nor.getY(i + k);
      nz += nor.getZ(i + k);
    }
    const top = Math.abs(ny) >= Math.abs(nz) * 1.6 && Math.abs(ny) >= Math.abs(nx) * 0.8;
    for (let k = 0; k < 3; k++) {
      const x = pos.getX(i + k);
      const y = pos.getY(i + k);
      const z = pos.getZ(i + k);
      const uLen = THREE.MathUtils.clamp((x + length / 2) / length, 0, 1);
      if (top) {
        const v = THREE.MathUtils.clamp(0.5 + (z / width) * 0.5, 0.5, 1);
        uv.setXY(i + k, uLen, v);
      } else {
        const right = nz >= 0; // +Z = ขวา = ครึ่งขวาของครึ่งล่าง
        const along = THREE.MathUtils.clamp(uLen, 0, 1);
        // ด้านขวามองจาก +Z แกน +X ชี้ไปทางซ้ายของภาพ จึงกลับทิศ u เพื่อให้หมายเลขไมกลับด้าน
        const u = right ? 0.5 + (1 - along) * 0.5 : along * 0.5;
        const v = THREE.MathUtils.clamp((y / Math.max(0.1, height)) * 0.46 + 0.02, 0, 0.5);
        uv.setXY(i + k, u, v);
      }
    }
  }
  uv.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Part collector
// ---------------------------------------------------------------------------

interface Collector {
  add(node: string, bucket: Bucket, geo: THREE.BufferGeometry): void;
}

// ---------------------------------------------------------------------------
// Car shapes
// ---------------------------------------------------------------------------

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

function readDims(spec: CarModelSpec): Dims {
  const d = spec.dimensions;
  return {
    L: dim(d.length_m, 4.5),
    W: dim(d.width_m, 1.8),
    H: dim(d.height_m, 1.0),
    wb: dim(d.wheelbase_m, 2.7),
    tf: dim(d.front_track_m, 1.6),
    tr: dim(d.rear_track_m, 1.6),
    rf: dim(d.tire_radius_front_m, 0.32),
    rr: dim(d.tire_radius_rear_m, 0.32),
    wf: dim(d.tire_width_front_m, 0.28),
    wr: dim(d.tire_width_rear_m, 0.28),
    gc: dim(d.ground_clearance_m, 0.06),
  };
}

function buildF4(c: Collector, d: Dims, q: Quality): void {
  const xf = d.wb / 2; // +1.40
  const xr = -d.wb / 2; // -1.40
  const nose = d.L / 2; // +2.35
  const tail = -d.L / 2; // -2.35
  const gc = d.gc;

  // พื้นล่าง (floor) — กว้างไม่เกินตัวถัง
  c.add("chassis", "carbon", roundedBox(3.25, 0.03, 1.02, 0.012, q, { pos: [-0.1, gc + 0.015, 0] }));

  // monocoque + จมูกเรียวต่ำ + ฝาครอบเครื่อง
  c.add(
    "chassis",
    "paint",
    loft(
      [
        { x: 2.2, hw: 0.07, yb: 0.1, yt: 0.2, n: 2.6 },
        { x: 1.95, hw: 0.12, yb: 0.07, yt: 0.27, n: 2.8 },
        { x: 1.55, hw: 0.17, yb: 0.05, yt: 0.36, n: 3.0 },
        { x: 1.0, hw: 0.25, yb: gc, yt: 0.5, n: 3.2 },
        { x: 0.55, hw: 0.29, yb: gc, yt: 0.6, n: 3.2 },
        { x: 0.1, hw: 0.28, yb: gc, yt: 0.5, n: 3.0 },
        { x: -0.45, hw: 0.25, yb: gc, yt: 0.5, n: 3.0 },
        { x: -1.1, hw: 0.19, yb: 0.08, yt: 0.44, n: 3.0 },
        { x: xr - 0.45, hw: 0.12, yb: 0.12, yt: 0.36, n: 2.8 },
        { x: -2.12, hw: 0.08, yb: 0.16, yt: 0.3, n: 2.6 },
      ],
      q,
    ),
  );

  // airbox สูงหลังหัวคนขับ
  c.add("chassis", "paint", ellipsoid(0.34, 0.2, 0.15, q, { pos: [-0.32, 0.66, 0] }));
  c.add("chassis", "carbon", roundedBox(0.05, 0.1, 0.14, 0.02, q, { pos: [-0.02, 0.72, 0] }));

  // sidepods
  for (const s of [-1, 1]) {
    c.add(
      "chassis",
      "paint",
      loft(
        [
          { x: 0.62, hw: 0.1, yb: 0.1, yt: 0.3, n: 3 },
          { x: 0.35, hw: 0.2, yb: 0.07, yt: 0.42, n: 3.4 },
          { x: -0.3, hw: 0.21, yb: 0.07, yt: 0.42, n: 3.4 },
          { x: -0.95, hw: 0.12, yb: 0.1, yt: 0.32, n: 3 },
        ],
        q,
      ).translate(0, 0, s * 0.36),
    );
    // ช่องลม sidepod
    c.add("chassis", "carbon", roundedBox(0.04, 0.16, 0.2, 0.015, q, { pos: [0.6, 0.25, s * 0.36] }));
  }

  // ห้องนักบินเปิด
  c.add("cockpit", "carbon", roundedBox(0.78, 0.06, 0.36, 0.025, q, { pos: [0.28, 0.5, 0] }));
  // หมวกกันน็อกคนขับ
  c.add("cockpit", "paint", ellipsoid(0.13, 0.12, 0.115, q, { pos: [0.02, 0.66, 0] }));
  c.add("cockpit", "carbon", roundedBox(0.06, 0.05, 0.17, 0.02, q, { pos: [0.12, 0.66, 0] }));

  // halo arch
  const halo: [number, number, number][] = [
    [-0.18, 0.56, -0.2],
    [0.05, 0.74, -0.24],
    [0.36, 0.8, -0.2],
    [0.58, 0.8, 0],
    [0.36, 0.8, 0.2],
    [0.05, 0.74, 0.24],
    [-0.18, 0.56, 0.2],
  ];
  c.add("cockpit", "carbon", tube(halo, 0.028, q));
  c.add("cockpit", "carbon", rod([0.58, 0.8, 0], [0.66, 0.56, 0], 0.024, q));

  // ปีกหน้า + endplates (ขอบหน้าอยู่ที่ nose = +2.35)
  const fwRear = nose - 0.36;
  c.add("aero_front", "carbon", roundedBox(0.34, 0.035, 1.62, 0.014, q, { pos: [nose - 0.18, 0.1, 0] }));
  c.add("aero_front", "paint", roundedBox(0.16, 0.03, 1.56, 0.012, q, { pos: [fwRear + 0.1, 0.17, 0], rot: [0, 0, -0.18] }));
  for (const s of [-1, 1]) {
    c.add("aero_front", "paint", roundedBox(0.36, 0.24, 0.03, 0.012, q, { pos: [nose - 0.18, 0.16, s * 0.835] }));
  }
  // เสาเชื่อมปีกหน้ากับจมูก
  for (const s of [-1, 1]) {
    c.add("aero_front", "carbon", rod([nose - 0.3, 0.12, s * 0.06], [2.02, 0.16, s * 0.06], 0.018, q));
  }

  // ปีกหลังสองชั้นบนเสา (ขอบท้ายอยู่ที่ tail = -2.35, ยอดสูง 0.95)
  const rwFront = tail + 0.34;
  c.add("aero_rear", "carbon", roundedBox(0.3, 0.035, 1.3, 0.014, q, { pos: [tail + 0.18, 0.74, 0], rot: [0, 0, 0.08] }));
  c.add("aero_rear", "paint", roundedBox(0.2, 0.035, 1.3, 0.014, q, { pos: [tail + 0.13, 0.86, 0], rot: [0, 0, 0.32] }));
  for (const s of [-1, 1]) {
    c.add("aero_rear", "paint", roundedBox(0.36, 0.95 - 0.6, 0.03, 0.012, q, { pos: [tail + 0.18, 0.6 + (0.95 - 0.6) / 2, s * 0.665] }));
    c.add("aero_rear", "carbon", rod([rwFront + 0.1, 0.36, s * 0.08], [tail + 0.2, 0.73, s * 0.08], 0.02, q));
  }

  // diffuser สั้น
  c.add("aero_diffuser", "carbon", roundedBox(0.42, 0.03, 0.8, 0.012, q, { pos: [-2.0, gc + 0.06, 0], rot: [0, 0, -0.22] }));
  for (const s of [-1, 0, 1]) {
    c.add("aero_diffuser", "carbon", roundedBox(0.4, 0.1, 0.02, 0.008, q, { pos: [-2.0, gc + 0.05, s * 0.3] }));
  }

  // ไฟท้าย/ไฟฝนแดงจุดเดียวกลางท้าย — ใส่ทั้งสอง node ไฟเบรกให้ปรับความเข้มพร้อมกัน
  c.add("light_brake_l", "brake", ellipsoid(0.035, 0.05, 0.05, q, { pos: [-2.1, 0.3, 0] }));
  c.add("light_brake_r", "brake", ellipsoid(0.02, 0.025, 0.025, q, { pos: [-2.1, 0.3, 0] }));

  // ปีกนกช่วงล่าง (wishbone) เชื่อมตัวถังกับล้อ
  const arms: { x: number; track: number; r: number; body: number }[] = [
    { x: xf, track: d.tf, r: d.rf, body: 0.2 },
    { x: xr, track: d.tr, r: d.rr, body: 0.16 },
  ];
  for (const a of arms) {
    for (const s of [-1, 1]) {
      const outer = s * (a.track / 2 - (a.x > 0 ? d.wf : d.wr) / 2 - 0.01);
      const inner = s * a.body;
      for (const dx of [-0.2, 0.2]) {
        c.add("chassis", "carbon", rod([a.x + dx, a.r + 0.1, inner], [a.x + dx * 0.15, a.r + 0.12, outer], 0.018, q));
        c.add("chassis", "carbon", rod([a.x + dx, a.r - 0.12, inner], [a.x + dx * 0.15, a.r - 0.13, outer], 0.018, q));
      }
      // pushrod
      c.add("chassis", "carbon", rod([a.x - 0.05, a.r - 0.1, outer], [a.x - 0.1, a.r + 0.22, inner], 0.012, q));
    }
  }
}

interface ClosedStyle {
  roofTop: number;
  belt: number;
  halfW: number;
  noseX: number;
  tailX: number;
  cabinFront: number;
  cabinRear: number;
  roofFront: number;
  roofRear: number;
  noseTop: number;
  tailTop: number;
  arch: number;
}

function closedBody(c: Collector, d: Dims, q: Quality, s: ClosedStyle): void {
  const hw = s.halfW;
  c.add(
    "chassis",
    "paint",
    loft(
      [
        { x: s.noseX, hw: hw * 0.55, yb: d.gc + 0.03, yt: s.noseTop - 0.06, n: 3.2 },
        { x: s.noseX - 0.25, hw: hw * 0.85, yb: d.gc, yt: s.noseTop, n: 3.6 },
        { x: d.wb / 2, hw: hw, yb: d.gc, yt: s.belt, n: 4.0 },
        { x: 0.2, hw: hw * 0.98, yb: d.gc, yt: s.belt + 0.02, n: 4.2 },
        { x: -d.wb / 2, hw: hw, yb: d.gc, yt: s.belt, n: 4.0 },
        { x: s.tailX + 0.25, hw: hw * 0.9, yb: d.gc + 0.01, yt: s.tailTop, n: 3.8 },
        { x: s.tailX, hw: hw * 0.7, yb: d.gc + 0.05, yt: s.tailTop - 0.04, n: 3.4 },
      ],
      q,
    ),
  );
  // ห้องโดยสาร/หลังคา
  c.add(
    "cockpit",
    "paint",
    loft(
      [
        { x: s.cabinFront, hw: hw * 0.55, yb: s.belt - 0.08, yt: s.belt - 0.02, n: 3 },
        { x: s.roofFront, hw: hw * 0.7, yb: s.belt - 0.1, yt: s.roofTop, n: 3.4 },
        { x: (s.roofFront + s.roofRear) / 2, hw: hw * 0.72, yb: s.belt - 0.1, yt: s.roofTop, n: 3.6 },
        { x: s.roofRear, hw: hw * 0.68, yb: s.belt - 0.1, yt: s.roofTop - 0.02, n: 3.4 },
        { x: s.cabinRear, hw: hw * 0.55, yb: s.belt - 0.08, yt: s.belt + 0.02, n: 3 },
      ],
      q,
    ),
  );
  // กระจกบังลมหน้า + หลัง + ข้าง (แผ่นบางแปะบนหลังคา)
  const glassTop = s.roofTop - 0.06;
  c.add("cockpit", "glass", roundedBox(0.05, Math.max(0.1, glassTop - s.belt), hw * 1.0, 0.02, q, {
    pos: [(s.cabinFront + s.roofFront) / 2 + 0.02, (glassTop + s.belt) / 2 - 0.02, 0],
    rot: [0, 0, -0.55],
  }));
  c.add("cockpit", "glass", roundedBox(0.05, Math.max(0.08, glassTop - s.belt), hw * 0.95, 0.02, q, {
    pos: [(s.cabinRear + s.roofRear) / 2 - 0.02, (glassTop + s.belt) / 2 - 0.02, 0],
    rot: [0, 0, 0.6],
  }));
  for (const side of [-1, 1]) {
    c.add("cockpit", "glass", roundedBox(Math.max(0.3, s.roofFront - s.roofRear - 0.1), Math.max(0.08, (glassTop - s.belt) * 0.7), 0.03, 0.012, q, {
      pos: [(s.roofFront + s.roofRear) / 2, (glassTop + s.belt) / 2 + 0.02, side * hw * 0.66],
    }));
  }
  // ซุ้มล้อโป่ง
  const arches: { x: number; track: number; r: number; w: number }[] = [
    { x: d.wb / 2, track: d.tf, r: d.rf, w: d.wf },
    { x: -d.wb / 2, track: d.tr, r: d.rr, w: d.wr },
  ];
  for (const a of arches) {
    for (const side of [-1, 1]) {
      const outer = Math.min(d.W / 2 - 0.005, a.track / 2 + a.w / 2 + 0.03);
      const zc = side * (outer - 0.09);
      c.add("chassis", "paint", ellipsoid(a.r * 1.35, a.r * 1.12, 0.1, q, { pos: [a.x, a.r * 1.12 + 0.01, zc] }));
      // ช่องซุ้มล้อสีเข้ม
      c.add("chassis", "carbon", ellipsoid(a.r * 1.12, a.r * 0.95, 0.06, q, { pos: [a.x, a.r * 0.95 + 0.01, side * (outer - 0.03)] }));
    }
  }
  // พื้น
  c.add("chassis", "carbon", roundedBox(s.noseX - s.tailX - 0.3, 0.025, hw * 1.8, 0.01, q, { pos: [(s.noseX + s.tailX) / 2, d.gc + 0.0125, 0] }));
}

function skirts(c: Collector, q: Quality, x0: number, x1: number, z: number, h: number, y: number): void {
  c.add("aero_skirt_l", "carbon", roundedBox(x1 - x0, h, 0.04, 0.015, q, { pos: [(x0 + x1) / 2, y, -z] }));
  c.add("aero_skirt_r", "carbon", roundedBox(x1 - x0, h, 0.04, 0.015, q, { pos: [(x0 + x1) / 2, y, z] }));
}

function buildGT(c: Collector, d: Dims, q: Quality): void {
  const nose = d.L / 2;
  const tail = -d.L / 2;
  closedBody(c, d, q, {
    roofTop: 1.2,
    belt: 0.74,
    halfW: 0.9,
    noseX: nose - 0.06,
    tailX: tail + 0.05,
    cabinFront: 0.95,
    cabinRear: -1.55,
    roofFront: 0.35,
    roofRear: -0.75,
    noseTop: 0.62,
    tailTop: 0.8,
    arch: 0.1,
  });
  // splitter ยื่นหน้า ถึง nose
  c.add("aero_front", "carbon", roundedBox(0.3, 0.035, 1.9, 0.014, q, { pos: [nose - 0.15, d.gc + 0.02, 0] }));
  // ปีกหลังสูงบนเสา ยอด = H
  c.add("aero_rear", "carbon", roundedBox(0.32, 0.04, 1.84, 0.016, q, { pos: [tail + 0.2, d.H - 0.05, 0], rot: [0, 0, 0.12] }));
  for (const s of [-1, 1]) {
    c.add("aero_rear", "paint", roundedBox(0.34, 0.26, 0.03, 0.012, q, { pos: [tail + 0.2, d.H - 0.13, s * 0.93] }));
    c.add("aero_rear", "carbon", rod([tail + 0.25, 0.78, s * 0.45], [tail + 0.22, d.H - 0.08, s * 0.45], 0.025, q));
  }
  // diffuser กลาง
  c.add("aero_diffuser", "carbon", roundedBox(0.45, 0.03, 1.3, 0.012, q, { pos: [tail + 0.25, d.gc + 0.07, 0], rot: [0, 0, -0.2] }));
  for (const s of [-1, 0, 1]) {
    c.add("aero_diffuser", "carbon", roundedBox(0.42, 0.12, 0.02, 0.008, q, { pos: [tail + 0.25, d.gc + 0.06, s * 0.45] }));
  }
  skirts(c, q, -d.wb / 2 - 0.35, d.wb / 2 + 0.35, 0.95, 0.07, d.gc + 0.03);
  // ไฟหน้าคู่
  c.add("light_head_l", "head", ellipsoid(0.06, 0.05, 0.17, q, { pos: [nose - 0.2, 0.56, -0.6] }));
  c.add("light_head_r", "head", ellipsoid(0.06, 0.05, 0.17, q, { pos: [nose - 0.2, 0.56, 0.6] }));
  // ไฟเบรกแถบ
  c.add("light_brake_l", "brake", roundedBox(0.04, 0.05, 0.6, 0.018, q, { pos: [tail + 0.06, 0.7, -0.42] }));
  c.add("light_brake_r", "brake", roundedBox(0.04, 0.05, 0.6, 0.018, q, { pos: [tail + 0.06, 0.7, 0.42] }));
}

function buildProto(c: Collector, d: Dims, q: Quality): void {
  const nose = d.L / 2;
  const tail = -d.L / 2;
  closedBody(c, d, q, {
    roofTop: 0.98,
    belt: 0.6,
    halfW: 0.9,
    noseX: nose - 0.02,
    tailX: tail + 0.12,
    cabinFront: 0.9,
    cabinRear: -1.2,
    roofFront: 0.25,
    roofRear: -0.55,
    noseTop: 0.42,
    tailTop: 0.66,
    arch: 0.1,
  });
  // canopy ทรงหยดน้ำ
  c.add("cockpit", "glass", ellipsoid(0.62, 0.2, 0.36, q, { pos: [-0.1, 0.86, 0] }));
  // splitter กว้าง จมูกต่ำ
  c.add("aero_front", "carbon", roundedBox(0.36, 0.035, 1.86, 0.014, q, { pos: [nose - 0.18, d.gc + 0.018, 0] }));
  for (const s of [-1, 1]) {
    c.add("aero_front", "carbon", roundedBox(0.3, 0.1, 0.03, 0.012, q, { pos: [nose - 0.17, d.gc + 0.06, s * 0.92] }));
  }
  // shark fin
  c.add("cockpit", "paint", roundedBox(1.1, 0.2, 0.03, 0.012, q, { pos: [-1.15, 0.8, 0], rot: [0, 0, -0.05] }));
  // ปีกหลังกว้าง ยอด = H
  c.add("aero_rear", "carbon", roundedBox(0.34, 0.04, 1.8, 0.016, q, { pos: [tail + 0.2, d.H - 0.06, 0], rot: [0, 0, 0.1] }));
  for (const s of [-1, 1]) {
    c.add("aero_rear", "paint", roundedBox(0.36, 0.3, 0.03, 0.012, q, { pos: [tail + 0.2, d.H - 0.15, s * 0.915] }));
    c.add("aero_rear", "carbon", rod([tail + 0.3, 0.62, s * 0.35], [tail + 0.22, d.H - 0.08, s * 0.35], 0.025, q));
  }
  // diffuser ใหญ่มีครีบ
  c.add("aero_diffuser", "carbon", roundedBox(0.7, 0.035, 1.6, 0.014, q, { pos: [tail + 0.42, d.gc + 0.1, 0], rot: [0, 0, -0.22] }));
  for (const s of [-2, -1, 0, 1, 2]) {
    c.add("aero_diffuser", "carbon", roundedBox(0.66, 0.18, 0.02, 0.008, q, { pos: [tail + 0.42, d.gc + 0.09, s * 0.36] }));
  }
  skirts(c, q, -d.wb / 2 - 0.3, d.wb / 2 + 0.3, 0.93, 0.06, d.gc + 0.03);
  // ช่องลมข้างแบบเรียบ (ตัดออกใน LOD2 เพื่อให้อยู่ในงบสามเหลี่ยม)
  if (q.wheelSeg > 6) {
    for (const s of [-1, 1]) {
      c.add("chassis", "carbon", roundedBox(0.4, 0.08, 0.03, 0.012, q, { pos: [-0.55, 0.42, s * 0.9] }));
    }
  }
  // ไฟหน้าแคบ
  c.add("light_head_l", "head", roundedBox(0.05, 0.035, 0.34, 0.014, q, { pos: [nose - 0.3, 0.4, -0.55], rot: [0, 0.25, 0] }));
  c.add("light_head_r", "head", roundedBox(0.05, 0.035, 0.34, 0.014, q, { pos: [nose - 0.3, 0.4, 0.55], rot: [0, -0.25, 0] }));
  // ไฟเบรกกลาง
  c.add("light_brake_l", "brake", roundedBox(0.035, 0.06, 0.12, 0.015, q, { pos: [tail + 0.13, 0.62, -0.05] }));
  c.add("light_brake_r", "brake", roundedBox(0.035, 0.06, 0.12, 0.015, q, { pos: [tail + 0.13, 0.62, 0.05] }));
}

function buildTouring(c: Collector, d: Dims, q: Quality): void {
  const nose = d.L / 2;
  const tail = -d.L / 2;
  closedBody(c, d, q, {
    roofTop: d.H,
    belt: 0.86,
    halfW: 0.86,
    noseX: nose - 0.02,
    tailX: tail + 0.02,
    cabinFront: 0.85,
    cabinRear: -1.75,
    roofFront: 0.2,
    roofRear: -1.05,
    noseTop: 0.74,
    tailTop: 0.9,
    arch: 0.1,
  });
  // splitter สั้น
  c.add("aero_front", "carbon", roundedBox(0.18, 0.035, 1.7, 0.014, q, { pos: [nose - 0.09, d.gc + 0.02, 0] }));
  // สปอยเลอร์ฝากระโปรงท้าย
  c.add("aero_rear", "paint", roundedBox(0.16, 0.05, 1.4, 0.02, q, { pos: [tail + 0.2, 0.95, 0], rot: [0, 0, 0.2] }));
  // diffuser เล็ก
  c.add("aero_diffuser", "carbon", roundedBox(0.3, 0.03, 1.1, 0.012, q, { pos: [tail + 0.17, d.gc + 0.04, 0], rot: [0, 0, -0.15] }));
  skirts(c, q, -d.wb / 2 - 0.25, d.wb / 2 + 0.25, 0.9, 0.06, d.gc + 0.02);
  // ไฟหน้าใหญ่
  c.add("light_head_l", "head", ellipsoid(0.06, 0.09, 0.2, q, { pos: [nose - 0.1, 0.66, -0.55] }));
  c.add("light_head_r", "head", ellipsoid(0.06, 0.09, 0.2, q, { pos: [nose - 0.1, 0.66, 0.55] }));
  // ไฟเบรกคู่
  c.add("light_brake_l", "brake", roundedBox(0.04, 0.1, 0.34, 0.018, q, { pos: [tail + 0.03, 0.8, -0.55] }));
  c.add("light_brake_r", "brake", roundedBox(0.04, 0.1, 0.34, 0.018, q, { pos: [tail + 0.03, 0.8, 0.55] }));
}

// ---------------------------------------------------------------------------
// Fit bounding box (uniform scale per axis about origin; wheels excluded)
// ---------------------------------------------------------------------------

function fitBodyToSpec(groups: THREE.Object3D[], d: Dims, fitWidth: boolean): void {
  const box = new THREE.Box3();
  for (const g of groups) box.expandByObject(g);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  const sx = size.x > 1e-6 ? d.L / size.x : 1;
  const sy = size.y > 1e-6 ? d.H / box.max.y : 1;
  const sz = fitWidth && size.z > 1e-6 ? d.W / size.z : 1;
  // เลื่อนให้ศูนย์กลางความยาวอยู่ที่กึ่งกลางกล่อง แล้วสเกล
  const cx = (box.max.x + box.min.x) / 2;
  const cz = (box.max.z + box.min.z) / 2;
  const m = new THREE.Matrix4()
    .makeScale(sx, sy, sz)
    .multiply(new THREE.Matrix4().makeTranslation(-cx, 0, -cz));
  for (const g of groups) {
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry.applyMatrix4(m);
    });
  }
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

function isVisibleChain(o: THREE.Object3D, stop: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = o;
  while (cur) {
    if (!cur.visible) return false;
    if (cur === stop) break;
    cur = cur.parent;
  }
  return true;
}

export function countTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !isVisibleChain(o, root)) return;
    const g = mesh.geometry;
    const n = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1;
    tris += n * inst;
  });
  return Math.round(tris);
}

export function countDrawCalls(root: THREE.Object3D): number {
  let calls = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !isVisibleChain(o, root)) return;
    calls += Array.isArray(mesh.material) ? mesh.geometry.groups.length || mesh.material.length : 1;
  });
  return calls;
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

interface WheelBinding {
  key: WheelKey;
  suspension: THREE.Object3D;
  steer: THREE.Object3D;
  spin: THREE.Object3D;
  tire: THREE.Object3D;
  rim: THREE.Object3D;
  radius: number;
  front: boolean;
  baseY: number;
}

export function buildProceduralCar(spec: CarModelSpec, options: ProceduralCarOptions = {}): VehicleRigHandles {
  const lod: LodLevel = options.lod ?? 0;
  const q = QUALITY[lod];
  const d = readDims(spec);
  const mats = createVehicleMaterials(spec, lod);
  const ownedGeometries = new Set<THREE.BufferGeometry>();
  const ownedMaterials = new Set<THREE.Material>();

  const root = new THREE.Group();
  root.name = "car_root";
  const orient = new THREE.Group();
  orient.name = "model_orient";
  root.add(orient);
  const body = new THREE.Group();
  body.name = "body";
  orient.add(body);

  const bodyNodeNames = [
    "chassis",
    "aero_front",
    "aero_rear",
    "aero_diffuser",
    "aero_skirt_l",
    "aero_skirt_r",
    "cockpit",
    "light_head_l",
    "light_head_r",
    "light_brake_l",
    "light_brake_r",
    "livery_decal",
  ];
  const bodyNodes = new Map<string, THREE.Group>();
  for (const n of bodyNodeNames) {
    const g = new THREE.Group();
    g.name = n;
    body.add(g);
    bodyNodes.set(n, g);
  }

  // เก็บชิ้นส่วนแยกตาม node และ bucket
  const parts = new Map<string, Map<Bucket, THREE.BufferGeometry[]>>();
  const collector: Collector = {
    add(node, bucket, geo) {
      let m = parts.get(node);
      if (!m) {
        m = new Map();
        parts.set(node, m);
      }
      let arr = m.get(bucket);
      if (!arr) {
        arr = [];
        m.set(bucket, arr);
      }
      arr.push(geo);
    },
  };

  switch (spec.car_class) {
    case "formula_open":
      buildF4(collector, d, q);
      break;
    case "gt_coupe":
      buildGT(collector, d, q);
      break;
    case "prototype":
      buildProto(collector, d, q);
      break;
    case "touring":
      buildTouring(collector, d, q);
      break;
  }

  const bucketMaterial: Record<Bucket, THREE.Material> = {
    paint: mats.body_paint,
    carbon: mats.carbon,
    glass: mats.glass,
    head: mats.headlight,
    brake: mats.brake_light,
  };

  // รวมชิ้นส่วนของแต่ละ bucket เป็น mesh เดียว เพื่อคุม draw calls
  // แล้ววาง mesh ไว้ใต้ node แรกที่มีชิ้นส่วนของ bucket นั้น
  // mesh ที่รวมแล้ววางใต้ body โดยตรง ส่วน node ชื่อชิ้นส่วน (aero_*, cockpit, light_* ...) คงไว้เป็น anchor
  const proceduralBodyMeshes: THREE.Mesh[] = [];
  for (const bucket of BUCKETS) {
    const geos: THREE.BufferGeometry[] = [];
    let host: string | null = null;
    for (const [node, m] of parts) {
      const arr = m.get(bucket);
      if (!arr || arr.length === 0) continue;
      if (!host) host = node;
      geos.push(...arr);
    }
    if (!host || geos.length === 0) continue;
    const merged = mergeGeometries(geos);
    for (const g of geos) g.dispose();
    if (bucket === "paint") projectLiveryUV(merged, d.L, d.W, d.H);
    const mesh = new THREE.Mesh(merged, bucketMaterial[bucket]);
    mesh.name = `${host}__${bucket}`;
    mesh.castShadow = options.castShadow ?? true;
    mesh.receiveShadow = options.receiveShadow ?? false;
    if (bucket === "glass") mesh.renderOrder = 2;
    void host;
    body.add(mesh);
    proceduralBodyMeshes.push(mesh);
    ownedGeometries.add(merged);
  }

  // ปรับสัดส่วนตัวถังให้ bounding box ตรงสเปก (ความยาว/ความสูงเสมอ, ความกว้างเฉพาะเมื่อปีก/ตัวถังเป็นตัวกำหนด)
  const bodyGroups: THREE.Object3D[] = [body];
  fitBodyToSpec(bodyGroups, d, spec.car_class !== "formula_open");
  if (spec.car_class === "formula_open") {
    // F4: ความกว้างรวมกำหนดโดยล้อ/ปีก — ตรวจว่าไม่เกิน แล้วจัดกึ่งกลางความยาว
    fitLengthOnly(bodyGroups, d);
  }
  // project UV ใหม่หลัง fit เพื่อให้ลายตรงสัดส่วน
  for (const mesh of proceduralBodyMeshes) {
    if (mesh.material === mats.body_paint) projectLiveryUV(mesh.geometry, d.L, d.W, d.H);
  }

  // ----- wheels -----
  const wheels: WheelBinding[] = [];
  // ยาง/กระทะล้อสร้างที่ขนาดหน่วย (รัศมี 1, กว้าง 1) แล้ว scale ต่อ instance
  // ทำให้ล้อทั้ง 4 ใช้ InstancedMesh ร่วมกันแค่ 2 draw calls แม้ขนาดหน้า/หลังต่างกัน
  const unitTire = tireGeometry(1, 1, q);
  const unitRim = rimGeometry(1, 1, q);

  for (const key of WHEEL_KEYS) {
    const front = key[0] === "f";
    const left = key[1] === "l";
    const radius = front ? d.rf : d.rr;
    const x = front ? d.wb / 2 : -d.wb / 2;
    const z = (left ? -1 : 1) * (front ? d.tf : d.tr) / 2;

    const suspension = new THREE.Group();
    suspension.name = `suspension_${key}`;
    suspension.position.set(x, radius, z);
    orient.add(suspension);

    const steer = new THREE.Group();
    steer.name = `wheel_${key}_steer`;
    suspension.add(steer);

    const spin = new THREE.Group();
    spin.name = `wheel_${key}_spin`;
    steer.add(spin);

    const tire = new THREE.Group();
    tire.name = `wheel_${key}_tire`;
    spin.add(tire);

    const rim = new THREE.Group();
    rim.name = `wheel_${key}_rim`;
    spin.add(rim);

    wheels.push({ key, suspension, steer, spin, tire, rim, radius, front, baseY: radius });
  }

  interface WheelBatch {
    inst: THREE.InstancedMesh;
    targets: THREE.Object3D[];
    scales: THREE.Matrix4[];
  }
  const batches: WheelBatch[] = [];
  const makeBatch = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    targets: THREE.Object3D[],
    scales: THREE.Matrix4[],
    name: string,
  ) => {
    const inst = new THREE.InstancedMesh(geo, mat, targets.length);
    inst.name = name;
    inst.castShadow = options.castShadow ?? true;
    inst.frustumCulled = false;
    orient.add(inst);
    ownedGeometries.add(geo);
    batches.push({ inst, targets, scales });
  };
  const wheelScale = wheels.map((w) => {
    const width = w.front ? d.wf : d.wr;
    return new THREE.Matrix4().makeScale(w.radius, w.radius, width);
  });
  makeBatch(unitTire, mats.tire, wheels.map((w) => w.tire), wheelScale, "wheels_tires");
  makeBatch(unitRim, mats.alloy, wheels.map((w) => w.rim), wheelScale, "wheels_rims");

  const _rel = new THREE.Matrix4();
  const _inv = new THREE.Matrix4();
  function syncWheelInstances(): void {
    root.updateMatrixWorld(true);
    for (const b of batches) {
      _inv.copy(b.inst.matrixWorld).invert();
      b.targets.forEach((t, i) => {
        _rel.multiplyMatrices(_inv, t.matrixWorld).multiply(b.scales[i]);
        b.inst.setMatrixAt(i, _rel);
      });
      b.inst.instanceMatrix.needsUpdate = true;
    }
  }

  // ----- collision proxy (ซ่อน, ไม่ใช่แหล่งฟิสิกส์) -----
  const proxy = new THREE.Group();
  proxy.name = "collision_proxy";
  proxy.visible = false;
  proxy.userData.physicsSource = false;
  proxy.userData.size_m = { length: d.L, width: d.W, height: d.H };
  root.add(proxy);

  syncWheelInstances();

  let spinAngle = 0;
  let disposed = false;
  let activeWheels = wheels;

  const handles: VehicleRigHandles = {
    root,
    spec,
    lod,
    triangles: 0,
    drawCalls: 0,
    applyPhysicsPose(pose: VehiclePoseInput) {
      root.position.set(pose.x_m, 0, -pose.y_m);
      root.rotation.set(0, pose.heading_rad, 0);
    },
    updateWheels(input: WheelUpdateInput) {
      const dt = Number.isFinite(input.dt_s) ? input.dt_s : 0;
      const speed = Number.isFinite(input.speed_mps) ? input.speed_mps : 0;
      // กฎมือขวา: กลิ้งไปทาง +X ต้องหมุนรอบ +Z ด้วยมุมลบ
      // สะสมมุมต่อรัศมีของแต่ละล้อ (รัศมีหน้า/หลังอาจต่างกัน)
      spinAngle += speed * dt;
      for (const w of activeWheels) {
        w.spin.rotation.z = -spinAngle / w.radius;
        if (w.front) w.steer.rotation.y = input.steer_rad ?? 0;
      }
      if (input.suspension_offset_m) {
        activeWheels.forEach((w, i) => {
          const off = input.suspension_offset_m?.[i] ?? 0;
          w.suspension.position.y = w.baseY + off;
        });
      }
      syncWheelInstances();
    },
    setBrakeIntensity(intensity: number) {
      const k = THREE.MathUtils.clamp(Number.isFinite(intensity) ? intensity : 0, 0, 1);
      mats.brake_light.emissiveIntensity = mats.brakeBaseIntensity + (mats.brakeMaxIntensity - mats.brakeBaseIntensity) * k;
    },
    setHeadlightIntensity(intensity: number) {
      const k = THREE.MathUtils.clamp(Number.isFinite(intensity) ? intensity : 0, 0, 1);
      mats.headlight.emissiveIntensity = 0.18 + 2.4 * k;
    },
    swapWithGltfModel(gltfScene: THREE.Object3D) {
      orient.add(gltfScene);
      gltfScene.updateMatrixWorld(true);
      const rebound: WheelBinding[] = [];
      let complete = true;
      for (const w of wheels) {
        const susp = gltfScene.getObjectByName(`suspension_${w.key}`);
        const steer = gltfScene.getObjectByName(`wheel_${w.key}_steer`);
        const spin = gltfScene.getObjectByName(`wheel_${w.key}_spin`);
        if (susp && steer && spin) {
          rebound.push({
            ...w,
            suspension: susp,
            steer,
            spin,
            tire: gltfScene.getObjectByName(`wheel_${w.key}_tire`) ?? spin,
            rim: gltfScene.getObjectByName(`wheel_${w.key}_rim`) ?? spin,
            baseY: susp.position.y,
          });
        } else {
          complete = false;
        }
      }
      for (const m of proceduralBodyMeshes) m.visible = false;
      if (complete) {
        // glTF มีล้อของตัวเอง: ซ่อนล้อ procedural และผูก node ใหม่
        for (const b of batches) b.inst.visible = false;
        for (const w of wheels) w.suspension.visible = false;
        activeWheels = rebound;
      }
      // ถ้า glTF ไม่มี node ล้อครบ ให้ใช้โครงล้อ procedural ต่อ (pivot เดิม)
      syncWheelInstances();
      handles.triangles = countTriangles(root);
      handles.drawCalls = countDrawCalls(root);
      return complete;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          const m = mesh.material;
          if (Array.isArray(m)) m.forEach((mm) => disposeMaterial(mm));
          else if (m && !ownedMaterials.has(m)) {
            // material จาก glTF ที่สลับเข้ามา
            disposeMaterial(m);
          }
        }
      });
      for (const g of ownedGeometries) g.dispose();
      mats.dispose();
      root.removeFromParent();
      root.clear();
    },
  };

  handles.triangles = countTriangles(root);
  handles.drawCalls = countDrawCalls(root);
  return handles;
}

function disposeMaterial(m: THREE.Material): void {
  const anyM = m as THREE.Material & Record<string, unknown>;
  for (const key of Object.keys(anyM)) {
    const v = anyM[key];
    if (v && typeof v === "object" && (v as THREE.Texture).isTexture) (v as THREE.Texture).dispose();
  }
  m.dispose();
}

/** F4: คงความกว้างเดิม (กำหนดโดยล้อ) แต่จัดความยาวให้ตรงสเปกและกึ่งกลางที่ฐานล้อ */
function fitLengthOnly(groups: THREE.Object3D[], d: Dims): void {
  const box = new THREE.Box3();
  for (const g of groups) box.expandByObject(g);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  const sx = size.x > 1e-6 ? d.L / size.x : 1;
  const cx = (box.max.x + box.min.x) / 2;
  const m = new THREE.Matrix4().makeScale(sx, 1, 1).multiply(new THREE.Matrix4().makeTranslation(-cx, 0, 0));
  for (const g of groups) {
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry.applyMatrix4(m);
    });
  }
}

export const LOD_DISTANCES: readonly [number, number, number] = [0, 25, 70];

export interface ProceduralCarLodResult {
  lod: THREE.LOD;
  levels: [VehicleRigHandles, VehicleRigHandles, VehicleRigHandles];
  dispose(): void;
}

/** สร้าง THREE.LOD ที่มีรถ LOD0 (0 m) / LOD1 (25 m) / LOD2 (70 m) */
export function buildProceduralCarLOD(
  spec: CarModelSpec,
  options: Omit<ProceduralCarOptions, "lod"> = {},
): ProceduralCarLodResult {
  const levels: [VehicleRigHandles, VehicleRigHandles, VehicleRigHandles] = [
    buildProceduralCar(spec, { ...options, lod: 0 }),
    buildProceduralCar(spec, { ...options, lod: 1 }),
    buildProceduralCar(spec, { ...options, lod: 2 }),
  ];
  const lod = new THREE.LOD();
  lod.name = `car_lod_${spec.id}`;
  levels.forEach((h, i) => lod.addLevel(h.root, LOD_DISTANCES[i]));
  return {
    lod,
    levels,
    dispose() {
      for (const h of levels) h.dispose();
      lod.removeFromParent();
    },
  };
}
