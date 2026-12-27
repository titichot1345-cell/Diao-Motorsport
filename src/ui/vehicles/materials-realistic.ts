/**
 * Diao-Motorsport — Phase 4 realistic PBR materials + procedural racing livery.
 *
 * - สีตัวถัง: MeshPhysicalMaterial แบบสีรถแข่ง satin/matte ตามภาพอ้างอิง North Star (Project Countersteer)
 *   (metalness 0.15–0.30, roughness 0.35–0.52, clearcoat 0.25–0.45, clearcoatRoughness 0.28–0.38)
 *   + CanvasTexture ลายแข่ง 1024/512/256 (LOD0/1/2)
 * - ลายคาร์บอนทอ 2×2 twill แบบ procedural
 * - แผ่นป้ายเบอร์รถ (decal UV 0..1 เรียบตรง), แถบบังแดดกระจกหน้า, จานเบรก, ลายดอกยาง
 * - ทุก texture มี fallback ปลอดภัยเมื่อไม่มี document (Node headless)
 */
import * as THREE from "three";
import type { LodLevel } from "./types";
import type { FullPhaseCarSpec, FullPhaseClass, LiveryStyle } from "./full-phase-types";

export type BodyFamily = "hypercar" | "lmp2" | "gt" | "formula" | "touring";

export function bodyFamilyOf(cls: FullPhaseClass): BodyFamily {
  switch (cls) {
    case "hypercar":
      return "hypercar";
    case "lmp2":
    case "prototype":
      return "lmp2";
    case "lmgt3":
    case "gt_coupe":
      return "gt";
    case "formula_open":
      return "formula";
    case "touring":
      return "touring";
  }
}

export function realisticTextureSize(lod: LodLevel): number {
  return lod === 0 ? 1024 : lod === 1 ? 512 : 256;
}

export function hasDomCanvas(): boolean {
  return typeof document !== "undefined" && typeof document.createElement === "function";
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (!hasDomCanvas()) return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function finishTexture(canvas: HTMLCanvasElement, name: string, lod: LodLevel, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = lod === 0 ? 8 : lod === 1 ? 4 : 1;
  tex.name = name;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Colour helpers
// ---------------------------------------------------------------------------

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [200, 200, 200];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** สีตัวอักษรที่อ่านออกบนพื้นสีที่ให้มา */
export function readableInk(bg: string): string {
  return relativeLuminance(bg) > 0.45 ? "#111418" : "#F7F7F2";
}

function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount))));
  return "rgb(" + f(r) + "," + f(g) + "," + f(b) + ")";
}

// ---------------------------------------------------------------------------
// Text drawing (crisp, never skewed: drawn in canvas space on flat decals)
// ---------------------------------------------------------------------------

function fitFont(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, startPx: number, weight = "900"): number {
  let px = startPx;
  for (let i = 0; i < 24; i++) {
    ctx.font = weight + " " + Math.round(px) + "px 'Arial Black', Arial, sans-serif";
    if (ctx.measureText(text).width <= maxWidth || px < 6) break;
    px *= 0.92;
  }
  return px;
}

export function drawCrispText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  px: number,
  fill: string,
  outline: string | null = null,
  italic = false,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (italic) ctx.transform(1, 0, -0.12, 1, 0, 0);
  fitFont(ctx, text, maxWidth, px);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (outline) {
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(1.5, px * 0.12);
    ctx.strokeStyle = outline;
    ctx.strokeText(text, 0, 0);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Livery atlas
//  UV convention (ต้องตรงกับ projectBodyLiveryUV ใน full-phase-car-builder.ts)
//  - ครึ่งบนของภาพ (canvas y 0..S/2)  = มุมมองบน: u = (x + L/2)/L (ท้ายซ้าย หน้าขวา), v ครึ่งบน = 0.5 + 0.5*(z/W + 0.5)
//  - ครึ่งล่างซ้าย  = ข้างซ้ายของรถ (-Z), ครึ่งล่างขวา = ข้างขวา (+Z)
//    ข้าง: u = (x + L/2)/L, v = 0.5 * y / H
// ---------------------------------------------------------------------------

export interface LiveryAtlasInfo {
  texture: THREE.CanvasTexture | null;
  size: number;
}

function drawTopPattern(
  ctx: CanvasRenderingContext2D,
  S: number,
  style: LiveryStyle,
  primary: string,
  secondary: string,
  accent: string,
  badge: string,
): void {
  const H = S / 2; // ความสูงของครึ่งบน
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, S, H);
  switch (style) {
    case "stripe": {
      ctx.fillStyle = secondary;
      ctx.fillRect(0, H * 0.42, S, H * 0.16);
      ctx.fillStyle = accent;
      ctx.fillRect(0, H * 0.37, S, H * 0.035);
      ctx.fillRect(0, H * 0.595, S, H * 0.035);
      break;
    }
    case "chevron": {
      ctx.fillStyle = secondary;
      for (let i = 0; i < 3; i++) {
        const x0 = S * (0.18 + i * 0.2);
        ctx.beginPath();
        ctx.moveTo(x0, 0);
        ctx.lineTo(x0 + S * 0.08, 0);
        ctx.lineTo(x0 + S * 0.2, H * 0.5);
        ctx.lineTo(x0 + S * 0.08, H);
        ctx.lineTo(x0, H);
        ctx.lineTo(x0 + S * 0.12, H * 0.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = accent;
      ctx.fillRect(0, H * 0.46, S, H * 0.025);
      break;
    }
    case "split": {
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(S * 0.62, 0);
      ctx.lineTo(S * 0.38, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(2, S * 0.012);
      ctx.beginPath();
      ctx.moveTo(S * 0.62, 0);
      ctx.lineTo(S * 0.38, H);
      ctx.stroke();
      break;
    }
    case "endurance": {
      ctx.fillStyle = secondary;
      ctx.fillRect(0, 0, S, H * 0.14);
      ctx.fillRect(0, H * 0.86, S, H * 0.14);
      ctx.fillStyle = accent;
      ctx.fillRect(S * 0.3, H * 0.2, S * 0.06, H * 0.6);
      ctx.fillRect(S * 0.4, H * 0.2, S * 0.025, H * 0.6);
      break;
    }
  }
  // แถบสีคลาสที่ปลายจมูก (ขวาของภาพ = หน้ารถ)
  ctx.fillStyle = badge;
  ctx.fillRect(S * 0.955, 0, S * 0.045, H);
  // แถบสีคลาสท้ายรถ
  ctx.fillRect(0, 0, S * 0.02, H);
  void shade;
}

function drawSidePattern(
  ctx: CanvasRenderingContext2D,
  ox: number,
  S: number,
  style: LiveryStyle,
  primary: string,
  secondary: string,
  accent: string,
  badge: string,
  sponsors: string[],
  team: string,
  mirror: boolean,
): void {
  const half = S / 2;
  const top = half; // canvas y ของด้านบนครึ่งล่าง
  ctx.fillStyle = primary;
  ctx.fillRect(ox, top, half, half);
  // พื้นล่างตัวถังสีเข้ม (sill)
  ctx.fillStyle = shade(primary, -0.55);
  ctx.fillRect(ox, top + half * 0.86, half, half * 0.14);
  // แถบสีคลาสตามขอบล่าง
  ctx.fillStyle = badge;
  ctx.fillRect(ox, top + half * 0.8, half, half * 0.06);

  ctx.save();
  if (mirror) {
    // ข้างขวา: กลับด้านแนวนอนของกราฟิกเพื่อให้ลายวิ่งไปทางเดียวกันเมื่อมองจากด้านขวา
    ctx.translate(ox + half, 0);
    ctx.scale(-1, 1);
    ctx.translate(-ox, 0);
  }
  switch (style) {
    case "stripe":
      ctx.fillStyle = secondary;
      ctx.fillRect(ox, top + half * 0.52, half, half * 0.12);
      ctx.fillStyle = accent;
      ctx.fillRect(ox, top + half * 0.47, half, half * 0.035);
      break;
    case "chevron":
      ctx.fillStyle = secondary;
      for (let i = 0; i < 3; i++) {
        const x0 = ox + half * (0.05 + i * 0.3);
        ctx.beginPath();
        ctx.moveTo(x0, top + half * 0.66);
        ctx.lineTo(x0 + half * 0.12, top + half * 0.66);
        ctx.lineTo(x0 + half * 0.24, top + half * 0.3);
        ctx.lineTo(x0 + half * 0.12, top + half * 0.3);
        ctx.closePath();
        ctx.fill();
      }
      break;
    case "split":
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(ox, top + half * 0.7);
      ctx.lineTo(ox + half, top + half * 0.25);
      ctx.lineTo(ox + half, top + half * 0.7);
      ctx.closePath();
      ctx.fill();
      break;
    case "endurance":
      ctx.fillStyle = secondary;
      ctx.fillRect(ox, top + half * 0.62, half, half * 0.16);
      ctx.fillStyle = accent;
      ctx.fillRect(ox + half * 0.62, top + half * 0.2, half * 0.04, half * 0.6);
      break;
  }
  ctx.restore();

  // ชื่อทีมด้านบนของแผงข้าง + สปอนเซอร์ด้านล่าง (ข้อความวาดตรง ไม่กลับด้าน)
  const ink = readableInk(primary);
  drawCrispText(ctx, team, ox + half * 0.5, top + half * 0.12, half * 0.8, half * 0.11, ink, null, true);
  const sp = sponsors.slice(0, 3).join("   ·   ");
  if (sp) drawCrispText(ctx, sp, ox + half * 0.5, top + half * 0.735, half * 0.86, half * 0.065, readableInk(badge) === "#111418" && relativeLuminance(primary) < 0.45 ? "#F7F7F2" : ink);
}

export function createRacingLiveryTexture(spec: FullPhaseCarSpec, lod: LodLevel = 0): THREE.CanvasTexture | null {
  const S = realisticTextureSize(lod);
  const canvas = makeCanvas(S, S);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const lv = spec.livery;
  drawTopPattern(ctx, S, lv.livery_style, lv.primary, lv.secondary, lv.accent, lv.class_badge_color);
  drawSidePattern(ctx, 0, S, lv.livery_style, lv.primary, lv.secondary, lv.accent, lv.class_badge_color, lv.sponsors, lv.team_name, false);
  drawSidePattern(ctx, S / 2, S, lv.livery_style, lv.primary, lv.secondary, lv.accent, lv.class_badge_color, lv.sponsors, lv.team_name, true);
  return finishTexture(canvas, "livery_" + spec.id + "_lod" + lod, lod);
}

// ---------------------------------------------------------------------------
// Number plate decal (flat, UV 0..1)
// ---------------------------------------------------------------------------

export type NumberPlateKind = "side" | "nose" | "roof";

export function createNumberPlateTexture(
  spec: FullPhaseCarSpec,
  kind: NumberPlateKind,
  lod: LodLevel = 0,
): THREE.CanvasTexture | null {
  const S = lod === 0 ? 512 : lod === 1 ? 256 : 128;
  const canvas = makeCanvas(S, S);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const lv = spec.livery;
  const badge = lv.class_badge_color;
  // พื้นแผ่นป้าย: ขาวสำหรับ endurance (LMGT3/GT/Hypercar/LMP2) ให้เหมือนป้ายเบอร์ WEC, สีทีมสำหรับคลาสอื่น
  const plateBg = kind === "side" ? "#F6F5F0" : "#F6F5F0";
  ctx.fillStyle = plateBg;
  ctx.fillRect(0, 0, S, S);
  // แถบสีคลาสด้านบนของป้าย
  ctx.fillStyle = badge;
  ctx.fillRect(0, 0, S, S * 0.16);
  drawCrispText(ctx, lv.team_name, S * 0.5, S * 0.085, S * 0.9, S * 0.1, readableInk(badge));
  // กรอบ
  ctx.strokeStyle = "#1A1C1F";
  ctx.lineWidth = Math.max(2, S * 0.02);
  ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, S - ctx.lineWidth, S - ctx.lineWidth);
  // ตัวเลข — วาดตรงกลาง ไม่เอียง ไม่บิด
  // แผ่นป้ายพื้นขาวเสมอ จึงใช้หมึกเข้มเสมอ (สี number_color เดิมบางคันเป็นสีขาว ทำให้อ่านไม่ออก)
  void lv.number_color;
  const ink = "#111418";
  drawCrispText(ctx, lv.number, S * 0.5, S * 0.57, S * 0.82, S * 0.66, ink, null, false);
  // แถบล่างเล็ก
  ctx.fillStyle = badge;
  ctx.fillRect(S * 0.2, S * 0.9, S * 0.6, S * 0.035);
  return finishTexture(canvas, "number_" + kind + "_" + spec.id + "_lod" + lod, lod);
}

// ---------------------------------------------------------------------------
// Windscreen sunstrip
// ---------------------------------------------------------------------------

export function createSunstripTexture(spec: FullPhaseCarSpec, lod: LodLevel = 0): THREE.CanvasTexture | null {
  const W = lod === 0 ? 1024 : lod === 1 ? 512 : 256;
  const H = Math.round(W / 8);
  const canvas = makeCanvas(W, H);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const lv = spec.livery;
  ctx.fillStyle = "#0D0F12";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = lv.class_badge_color;
  ctx.fillRect(0, 0, W * 0.08, H);
  ctx.fillRect(W * 0.92, 0, W * 0.08, H);
  ctx.fillStyle = lv.accent;
  ctx.fillRect(0, H * 0.88, W, H * 0.06);
  const text = lv.windscreen_banner_text + "   " + lv.number;
  drawCrispText(ctx, text, W * 0.5, H * 0.48, W * 0.78, H * 0.62, "#FFFFFF", null, true);
  return finishTexture(canvas, "sunstrip_" + spec.id + "_lod" + lod, lod);
}

// ---------------------------------------------------------------------------
// Carbon fibre 2×2 twill
// ---------------------------------------------------------------------------

export function createCarbonTexture(lod: LodLevel = 0): THREE.CanvasTexture | null {
  const S = lod === 0 ? 512 : lod === 1 ? 256 : 128;
  const canvas = makeCanvas(S, S);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(S, S);
  const data = img.data;
  // 2×2 twill: แต่ละเซลล์เป็นเส้นใยแนวนอนหรือแนวตั้ง สลับเป็นแนวทแยงทีละ 1 เซลล์ทุก 2 เซลล์
  const cells = 16; // จำนวนเซลล์ต่อด้าน (ต้องหาร S ลงตัว: 512/16=32)
  const cell = S / cells;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);
      const fx = (x - cx * cell) / cell; // 0..1 ในเซลล์
      const fy = (y - cy * cell) / cell;
      const diag = ((cx - cy) % 4 + 4) % 4;
      const horizontal = diag < 2;
      // เงาเส้นใย: ลายเส้นตามทิศของเส้นใย + โค้งนูนกลางเส้น
      const across = horizontal ? fy : fx;
      const along = horizontal ? fx : fy;
      const strand = Math.sin(across * Math.PI); // 0 ที่ขอบเส้น 1 กลางเส้น
      const fibre = 0.5 + 0.5 * Math.sin(along * Math.PI * 6);
      let v = 18 + 46 * strand + 10 * fibre * strand;
      // ขอบเซลล์เข้มขึ้นให้เห็นรอยทอ
      if (across < 0.06 || across > 0.94) v *= 0.55;
      const i = (y * S + x) * 4;
      data[i] = v;
      data[i + 1] = v * 1.02;
      data[i + 2] = v * 1.08;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = finishTexture(canvas, "carbon_twill_lod" + lod, lod, true);
  tex.repeat.set(6, 6);
  return tex;
}

// ---------------------------------------------------------------------------
// Brake disc (steel / carbon-ceramic look with drilled holes)
// ---------------------------------------------------------------------------

export function createBrakeDiscTexture(lod: LodLevel = 0): THREE.CanvasTexture | null {
  const S = lod === 0 ? 512 : lod === 1 ? 256 : 64;
  const canvas = makeCanvas(S, S);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const c = S / 2;
  const g = ctx.createRadialGradient(c, c, S * 0.1, c, c, c);
  g.addColorStop(0, "#5A5D61");
  g.addColorStop(0.45, "#8A8D91");
  g.addColorStop(0.8, "#A3A6AA");
  g.addColorStop(1, "#6E7175");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  // รอยครูดเป็นวง
  ctx.strokeStyle = "rgba(40,42,45,0.35)";
  ctx.lineWidth = Math.max(1, S / 256);
  for (let r = 0.42; r < 0.98; r += 0.035) {
    ctx.beginPath();
    ctx.arc(c, c, c * r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // รูเจาะระบายความร้อน
  ctx.fillStyle = "#151618";
  const rings = [0.55, 0.68, 0.81, 0.92];
  rings.forEach((rr, ri) => {
    const n = 18 + ri * 6;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + ri * 0.17;
      ctx.beginPath();
      ctx.arc(c + Math.cos(a) * c * rr, c + Math.sin(a) * c * rr, Math.max(1, S * 0.011), 0, Math.PI * 2);
      ctx.fill();
    }
  });
  // ดุมกลาง
  ctx.fillStyle = "#2B2D30";
  ctx.beginPath();
  ctx.arc(c, c, c * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#9A9DA1";
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(c + Math.cos(a) * c * 0.24, c + Math.sin(a) * c * 0.24, S * 0.018, 0, Math.PI * 2);
    ctx.fill();
  }
  return finishTexture(canvas, "brake_disc_lod" + lod, lod);
}

// ---------------------------------------------------------------------------
// Tyre sidewall (dark rubber + subtle branding ring, fictional)
// ---------------------------------------------------------------------------

export function createTireSidewallTexture(lod: LodLevel = 0): THREE.CanvasTexture | null {
  const S = lod === 0 ? 256 : 128;
  const canvas = makeCanvas(S, S);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#17181A";
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = "#26282B";
  ctx.lineWidth = S * 0.02;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.4, 0, Math.PI * 2);
  ctx.stroke();
  return finishTexture(canvas, "tire_sidewall_lod" + lod, lod);
}

// ---------------------------------------------------------------------------
// Contact AO shadow: rounded-rect soft dark blob (alpha), drawn procedurally
// ---------------------------------------------------------------------------

export function createContactShadowTexture(lod: LodLevel = 0): THREE.CanvasTexture | null {
  const S = lod === 0 ? 256 : lod === 1 ? 128 : 64;
  const canvas = makeCanvas(S, S);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, S, S);
  const img = ctx.createImageData(S, S);
  const d = img.data;
  // elliptical radial alpha gradient: opaque core, fades smoothly to alpha = 0 at 80% of the radius (no hard edge)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const nx = ((x + 0.5) / S) * 2 - 1;
      const ny = ((y + 0.5) / S) * 2 - 1;
      const r = Math.hypot(nx, ny);
      let a = 1 - smooth(0.18, 0.8, r);
      a = Math.pow(Math.max(0, Math.min(1, a)), 1.25) * 0.8;
      if (r >= 0.8) a = 0;
      const i = (y * S + x) * 4;
      d[i] = 0;
      d[i + 1] = 0;
      d[i + 2] = 0;
      d[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.name = "contact_shadow_lod" + lod;
  tex.needsUpdate = true;
  return tex;
}

function smooth(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------
// Material set
// ---------------------------------------------------------------------------

export interface RealisticVehicleMaterials {
  body_paint: THREE.MeshPhysicalMaterial;
  carbon: THREE.MeshPhysicalMaterial;
  tire: THREE.MeshStandardMaterial;
  alloy: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  interior: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
  brake_light: THREE.MeshStandardMaterial;
  rain_light: THREE.MeshStandardMaterial;
  number_panel: THREE.MeshStandardMaterial;
  position_strip: THREE.MeshStandardMaterial;
  brake_disc: THREE.MeshStandardMaterial;
  caliper: THREE.MeshStandardMaterial;
  number_plate: THREE.MeshStandardMaterial;
  sunstrip: THREE.MeshStandardMaterial;
  /** จอ MFD บนแดชบอร์ด */
  dash: THREE.MeshStandardMaterial;
  /** แถบไฟ DRL สีขาวสว่าง */
  drl: THREE.MeshStandardMaterial;
  /** โคมไฟสีดำด้านหลังแถบ DRL / ไฟท้าย */
  lamp_housing: THREE.MeshStandardMaterial;
  /** เงาใต้ท้องรถ */
  contact_shadow: THREE.MeshBasicMaterial;
  textures: THREE.Texture[];
  headBaseIntensity: number;
  brakeBaseIntensity: number;
  brakeDiscCold: THREE.Color;
  brakeDiscHot: THREE.Color;
  dispose(): void;
}

export interface RealisticMaterialOptions {
  /** ใช้ texture หรือไม่ (ค่าเริ่มต้น true; ถ้าไม่มี document จะ fallback เป็นสีล้วนเสมอ) */
  textures?: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function createRealisticVehicleMaterials(
  spec: FullPhaseCarSpec,
  lod: LodLevel = 0,
  options: RealisticMaterialOptions = {},
): RealisticVehicleMaterials {
  const useTex = options.textures ?? true;
  const textures: THREE.Texture[] = [];
  const track = <T extends THREE.Texture | null>(t: T): T => {
    if (t) textures.push(t);
    return t;
  };
  const lv = spec.livery;
  const family = bodyFamilyOf(spec.car_class);

  const liveryTex = useTex ? track(createRacingLiveryTexture(spec, lod)) : null;
  const carbonTex = useTex && lod < 2 ? track(createCarbonTexture(lod)) : null;
  const discTex = useTex && lod < 2 ? track(createBrakeDiscTexture(lod)) : null;
  const plateTex = useTex ? track(createNumberPlateTexture(spec, "side", lod)) : null;
  const sunTex = useTex ? track(createSunstripTexture(spec, lod)) : null;

  const paintSpec = spec.materials.find((m) => m.role === "body_paint");
  const body_paint = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(liveryTex ? "#FFFFFF" : (paintSpec?.color ?? lv.primary)),
    metalness: clamp(0.22, 0.15, 0.3),
    roughness: 0.44,
    clearcoat: 0.35,
    clearcoatRoughness: 0.32,
    map: liveryTex,
    envMapIntensity: 1.2,
  });
  body_paint.name = spec.id + "_race_paint";

  const carbon = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(carbonTex ? "#FFFFFF" : "#1A1C1F"),
    metalness: 0.25,
    roughness: 0.38,
    clearcoat: 0.6,
    clearcoatRoughness: 0.18,
    map: carbonTex,
  });
  carbon.name = spec.id + "_carbon_twill";

  // DoubleSide: ยางเป็นทรงกระบอกเปิดปลาย ผิวจึงต้องแสดงผลได้จากทั้งสองด้านเมื่อมองเห็นแก้มยาง/ด้านใน
  const tire = new THREE.MeshStandardMaterial({ color: new THREE.Color("#141517"), metalness: 0.0, roughness: 0.92, side: THREE.DoubleSide });
  tire.name = spec.id + "_tire";
  const alloy = new THREE.MeshStandardMaterial({ color: new THREE.Color("#22262D"), metalness: 0.75, roughness: 0.42 });
  alloy.name = spec.id + "_alloy";

  const glass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#0B0E14"),
    metalness: 0.1,
    roughness: 0.06,
    transmission: 0.0,
    transparent: true,
    opacity: 0.92,
    clearcoat: 0.6,
    clearcoatRoughness: 0.08,
    depthWrite: false,
  });
  glass.name = spec.id + "_glass";

  const interior = new THREE.MeshStandardMaterial({ color: new THREE.Color("#1A1B1E"), metalness: 0.05, roughness: 0.8 });
  interior.name = spec.id + "_interior";

  // ไฟหน้า: ขาวเย็นสำหรับ Hypercar/LMP2/Prototype/Formula, เหลืองอมอุ่น endurance สำหรับ LMGT3/GT/Touring
  const warm = family === "gt" || family === "touring";
  const headColor = warm ? "#FFE2A8" : "#EAF4FF";
  const headlight = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#DDE3E8"),
    emissive: new THREE.Color(headColor),
    emissiveIntensity: 0.15,
    roughness: 0.15,
    metalness: 0.0,
  });
  headlight.name = spec.id + "_headlight_led";

  const brake_light = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#4A0808"),
    emissive: new THREE.Color("#FF1E1E"),
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });
  brake_light.name = spec.id + "_brake_led";

  const rain_light = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#3A0505"),
    emissive: new THREE.Color("#FF1010"),
    emissiveIntensity: 0.05,
    roughness: 0.3,
  });
  rain_light.name = spec.id + "_rain_light";

  const number_panel = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#F4F1E4"),
    emissive: new THREE.Color(spec.lighting.light_number_panel_l.color),
    emissiveIntensity: 0.0,
    roughness: 0.5,
    map: plateTex,
    // ใช้ emissiveMap เป็นลายป้ายเดียวกัน เพื่อให้ตัวเลขยังเข้มและอ่านออกเมื่อแผงเรืองแสงตอนกลางคืน
    emissiveMap: plateTex,
  });
  number_panel.name = spec.id + "_number_panel";

  const position_strip = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#202428"),
    emissive: new THREE.Color(spec.lighting.light_position_strip.color),
    emissiveIntensity: 0.0,
    roughness: 0.3,
  });
  position_strip.name = spec.id + "_position_strip";

  const cold = spec.lighting.brake_disc_glow.color_cold;
  const hot = spec.lighting.brake_disc_glow.color_hot;
  const brake_disc = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#8A8D91"),
    metalness: 0.85,
    roughness: 0.42,
    map: discTex,
    emissive: new THREE.Color(cold),
    emissiveIntensity: 0.0,
  });
  brake_disc.name = spec.id + "_brake_disc";

  const caliper = new THREE.MeshStandardMaterial({
    color: new THREE.Color(lv.caliper_color),
    metalness: 0.35,
    roughness: 0.35,
  });
  caliper.name = spec.id + "_caliper";

  const number_plate = new THREE.MeshStandardMaterial({
    color: new THREE.Color(plateTex ? "#FFFFFF" : "#F6F5F0"),
    map: plateTex,
    roughness: 0.45,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  number_plate.name = spec.id + "_number_plate";

  const dash = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#05070A"),
    emissive: new THREE.Color("#39D0FF"),
    emissiveIntensity: 1.1,
    roughness: 0.3,
  });
  dash.name = spec.id + "_dash_mfd";

  const drl = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#F4F8FF"),
    emissive: new THREE.Color(warm ? "#FFF1D6" : "#F2F7FF"),
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.0,
  });
  drl.name = spec.id + "_drl";

  const lamp_housing = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#07080A"),
    roughness: 0.35,
    metalness: 0.2,
  });
  lamp_housing.name = spec.id + "_lamp_housing";

  const shadowTex = useTex ? track(createContactShadowTexture(lod)) : null;
  const contact_shadow = new THREE.MeshBasicMaterial({
    color: new THREE.Color(shadowTex ? "#FFFFFF" : "#000000"),
    map: shadowTex,
    transparent: true,
    opacity: shadowTex ? 1.0 : 0.45,
    depthWrite: false,
    toneMapped: false,
  });
  contact_shadow.name = spec.id + "_contact_shadow";

  const sunstrip = new THREE.MeshStandardMaterial({
    color: new THREE.Color(sunTex ? "#FFFFFF" : "#0D0F12"),
    map: sunTex,
    roughness: 0.2,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  sunstrip.name = spec.id + "_sunstrip";

  const all: THREE.Material[] = [
    body_paint, carbon, tire, alloy, glass, interior, headlight, brake_light, rain_light,
    number_panel, position_strip, brake_disc, caliper, number_plate, sunstrip,
    dash, drl, lamp_housing, contact_shadow,
  ];
  let disposed = false;
  return {
    body_paint, carbon, tire, alloy, glass, interior, headlight, brake_light, rain_light,
    number_panel, position_strip, brake_disc, caliper, number_plate, sunstrip,
    dash, drl, lamp_housing, contact_shadow,
    textures,
    headBaseIntensity: 0.15,
    brakeBaseIntensity: 0.25,
    brakeDiscCold: new THREE.Color(cold),
    brakeDiscHot: new THREE.Color(hot),
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const m of all) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
