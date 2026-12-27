/**
 * วัสดุ PBR สไตล์ claymation + ลายรถจาก HTML5 Canvas
 */
import * as THREE from "three";
import type { CarModelSpec, LodLevel, MaterialRole, PbrMaterialSpec } from "./types";

export interface VehicleMaterials {
  body_paint: THREE.MeshPhysicalMaterial;
  carbon: THREE.MeshStandardMaterial;
  tire: THREE.MeshStandardMaterial;
  alloy: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
  brake_light: THREE.MeshStandardMaterial;
  /** texture ลายรถ (null ถ้าไม่มี canvas) */
  liveryTexture: THREE.Texture | null;
  /** ความเข้มไฟเบรกตอนไม่เบรก */
  brakeBaseIntensity: number;
  brakeMaxIntensity: number;
  dispose(): void;
}

const FALLBACK: Record<MaterialRole, PbrMaterialSpec> = {
  body_paint: { role: "body_paint", color: "#F4F1EA", metalness: 0.02, roughness: 0.55, clearcoat: 0.22, clearcoatRoughness: 0.4 },
  carbon: { role: "carbon", color: "#1A1C1F", metalness: 0.15, roughness: 0.42, clearcoat: 0.08, clearcoatRoughness: 0.4 },
  tire: { role: "tire", color: "#1C1C1C", metalness: 0, roughness: 0.88, clearcoat: 0, clearcoatRoughness: 0 },
  alloy: { role: "alloy", color: "#C5C7CB", metalness: 0.65, roughness: 0.38, clearcoat: 0.1, clearcoatRoughness: 0.3 },
  glass: { role: "glass", color: "#2A3138", metalness: 0, roughness: 0.1, clearcoat: 0.2, clearcoatRoughness: 0.1, opacity: 0.45, transparent: true },
  headlight: { role: "headlight", color: "#FFF4D2", metalness: 0, roughness: 0.25, clearcoat: 0, clearcoatRoughness: 0, emissive: "#FFF4D2", emissiveIntensity: 0.6 },
  brake_light: { role: "brake_light", color: "#5A0A0A", metalness: 0, roughness: 0.3, clearcoat: 0, clearcoatRoughness: 0, emissive: "#FF2A2A", emissiveIntensity: 0.35 },
};

export function getMaterialSpec(spec: CarModelSpec, role: MaterialRole): PbrMaterialSpec {
  return spec.materials.find((m) => m.role === role) ?? FALLBACK[role];
}

export function liveryTextureSize(lod: LodLevel): number {
  return lod === 0 ? 1024 : lod === 1 ? 512 : 256;
}

function hasDomCanvas(): boolean {
  return typeof document !== "undefined" && typeof document.createElement === "function";
}

function drawNumber(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  size: number,
  fill: string,
  outline: string | null,
): void {
  ctx.save();
  ctx.font = `bold ${Math.round(size)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (outline) {
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2, size * 0.16);
    ctx.strokeStyle = outline;
    ctx.strokeText(text, cx, cy);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, cx, cy);
  ctx.restore();
}

/**
 * วาดลายรถต้นฉบับลง atlas:
 *  - ครึ่งบน (v 0.5–1.0): มุมมองบน (top) แกน x ของรถจากท้าย (ซ้าย) ไปหน้า (ขวา)
 *  - ครึ่งล่างซ้าย: แผงข้างซ้าย, ครึ่งล่างขวา: แผงข้างขวา
 * คืน null เมื่อไม่มี document (เช่น Node unit test) — ผู้เรียกใช้สี primary แทน
 */
export function createLiveryTexture(spec: CarModelSpec, lod: LodLevel = 0): THREE.CanvasTexture | null {
  if (!hasDomCanvas()) return null;
  const size = liveryTextureSize(lod);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const { primary, secondary, accent, number, number_color, number_outline } = spec.livery;
  const S = size;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, S, S);

  const half = S / 2;
  switch (spec.car_class) {
    case "formula_open": {
      // top: แถบแดงกลางจมูกถึงฝาครอบเครื่อง + แถบเหลืองขอบ
      ctx.fillStyle = secondary;
      ctx.fillRect(0, half * 0.42, S, half * 0.16);
      ctx.fillStyle = accent;
      ctx.fillRect(0, half * 0.36, S, half * 0.05);
      ctx.fillRect(0, half * 0.59, S, half * 0.05);
      // sides: แผงขาว + หมายเลขดำ
      for (const ox of [0, half]) {
        ctx.fillStyle = primary;
        ctx.fillRect(ox, half, half, half);
        ctx.fillStyle = secondary;
        ctx.fillRect(ox, half + half * 0.08, half, half * 0.1);
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.ellipse(ox + half * 0.5, half + half * 0.55, half * 0.3, half * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        drawNumber(ctx, number, ox + half * 0.5, half + half * 0.56, half * 0.42, number_color, number_outline);
      }
      break;
    }
    case "gt_coupe": {
      // top: หลังคาสีครีม + แถบส้มพาดไหล่
      ctx.fillStyle = secondary;
      ctx.fillRect(S * 0.3, half * 0.3, S * 0.36, half * 0.4);
      ctx.fillStyle = accent;
      ctx.fillRect(0, half * 0.08, S, half * 0.1);
      ctx.fillRect(0, half * 0.82, S, half * 0.1);
      drawNumber(ctx, number, S * 0.48, half * 0.5, half * 0.34, number_color, number_outline);
      for (const ox of [0, half]) {
        ctx.fillStyle = primary;
        ctx.fillRect(ox, half, half, half);
        ctx.fillStyle = accent;
        ctx.fillRect(ox, half + half * 0.18, half, half * 0.1);
        ctx.fillStyle = secondary;
        ctx.beginPath();
        ctx.arc(ox + half * 0.5, half + half * 0.58, half * 0.28, 0, Math.PI * 2);
        ctx.fill();
        drawNumber(ctx, number, ox + half * 0.5, half + half * 0.59, half * 0.38, number_color, number_outline);
      }
      break;
    }
    case "prototype": {
      // top: แถบไลม์ตามสันหลังคา
      ctx.fillStyle = secondary;
      ctx.fillRect(0, half * 0.44, S, half * 0.12);
      ctx.fillStyle = accent;
      drawNumber(ctx, number, S * 0.8, half * 0.22, half * 0.26, accent, null);
      drawNumber(ctx, number, S * 0.18, half * 0.78, half * 0.26, accent, null);
      for (const ox of [0, half]) {
        ctx.fillStyle = primary;
        ctx.fillRect(ox, half, half, half);
        ctx.fillStyle = secondary;
        ctx.fillRect(ox, half + half * 0.7, half, half * 0.12);
        drawNumber(ctx, number, ox + half * 0.5, half + half * 0.4, half * 0.4, number_color, number_outline);
      }
      break;
    }
    case "touring": {
      // top: แถบเหลืองกลางหลังคา
      ctx.fillStyle = secondary;
      ctx.fillRect(0, half * 0.4, S, half * 0.2);
      for (const ox of [0, half]) {
        ctx.fillStyle = primary;
        ctx.fillRect(ox, half, half, half);
        ctx.fillStyle = secondary;
        ctx.fillRect(ox, half + half * 0.55, half, half * 0.14);
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(ox + half * 0.26, half + half * 0.1, half * 0.48, half * 0.38);
        drawNumber(ctx, number, ox + half * 0.5, half + half * 0.3, half * 0.32, spec.livery.primary, number_outline);
      }
      break;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = lod === 0 ? 4 : 1;
  tex.name = `livery_${spec.id}_lod${lod}`;
  tex.needsUpdate = true;
  return tex;
}

function std(p: PbrMaterialSpec, name: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(p.color),
    metalness: p.metalness,
    roughness: p.roughness,
  });
  if (p.emissive) {
    m.emissive = new THREE.Color(p.emissive);
    m.emissiveIntensity = p.emissiveIntensity ?? 1;
  }
  if (p.transparent) {
    m.transparent = true;
    m.opacity = p.opacity ?? 1;
    m.depthWrite = false;
  }
  m.name = name;
  return m;
}

export function createVehicleMaterials(spec: CarModelSpec, lod: LodLevel = 0): VehicleMaterials {
  const paintSpec = getMaterialSpec(spec, "body_paint");
  const liveryTexture = createLiveryTexture(spec, lod);
  const body_paint = new THREE.MeshPhysicalMaterial({
    // ถ้ามีลาย ให้ใช้ขาวเพื่อไม่ให้สี primary คูณซ้ำกับ texture (texture วาด primary ไว้แล้ว)
    color: new THREE.Color(liveryTexture ? "#FFFFFF" : paintSpec.color),
    metalness: paintSpec.metalness,
    roughness: paintSpec.roughness,
    clearcoat: paintSpec.clearcoat,
    clearcoatRoughness: paintSpec.clearcoatRoughness,
    map: liveryTexture,
  });
  body_paint.name = `${spec.id}_body_paint`;

  const carbon = std(getMaterialSpec(spec, "carbon"), `${spec.id}_carbon`);
  const tire = std(getMaterialSpec(spec, "tire"), `${spec.id}_tire`);
  const alloy = std(getMaterialSpec(spec, "alloy"), `${spec.id}_alloy`);
  const glass = std(getMaterialSpec(spec, "glass"), `${spec.id}_glass`);
  const headlight = std(getMaterialSpec(spec, "headlight"), `${spec.id}_headlight`);
  const brakeSpec = getMaterialSpec(spec, "brake_light");
  const brake_light = std(brakeSpec, `${spec.id}_brake_light`);
  const brakeBaseIntensity = brakeSpec.emissiveIntensity ?? 0.35;

  const all: THREE.Material[] = [body_paint, carbon, tire, alloy, glass, headlight, brake_light];
  return {
    body_paint,
    carbon,
    tire,
    alloy,
    glass,
    headlight,
    brake_light,
    liveryTexture,
    brakeBaseIntensity,
    brakeMaxIntensity: 3.0,
    dispose() {
      for (const m of all) m.dispose();
      liveryTexture?.dispose();
    },
  };
}
