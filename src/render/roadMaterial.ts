import * as THREE from "three";

export interface RoadMaps {
  albedo: Uint8Array;
  normal: Uint8Array;
  roughness: Uint8Array;
  width: number;
  height: number;
}

function hash2(ix: number, iy: number): number {
  let n = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0);
  const b = hash2(x0 + 1, y0);
  const c = hash2(x0, y0 + 1);
  const d = hash2(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function grain(across: number, along: number): number {
  return valueNoise(across * 46, along * 46) * 0.62 + valueNoise(across * 130, along * 130) * 0.38;
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/**
 * Tileable asphalt maps. U runs across the road (0 left, 1 right), V runs along the track.
 * Edge lines, the darker rubbered line, and aggregate grain are painted here.
 * Roughness is stored in every channel; MeshStandardMaterial reads the green channel.
 */
export function paintRoadMaps(width = 512, height = 512): RoadMaps {
  const albedo = new Uint8Array(width * height * 4);
  const normal = new Uint8Array(width * height * 4);
  const roughness = new Uint8Array(width * height * 4);
  const heights: number[] = new Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const across = x / Math.max(1, width - 1);
      const along = y / Math.max(1, height - 1);
      const g = grain(across, along);
      heights[y * width + x] = g;
      const edge = across < 0.018 || across > 0.982;
      const wander = Math.sin(along * Math.PI * 6) * 0.03;
      const rubber = Math.abs(across - (0.46 + wander)) < 0.065;
      let r = 63 + (g - 0.5) * 22;
      let gc = 66 + (g - 0.5) * 20;
      let b = 71 + (g - 0.5) * 18;
      let rough = 188 + (g - 0.5) * 24;
      if (rubber) {
        r = 40 + (g - 0.5) * 10;
        gc = 42 + (g - 0.5) * 10;
        b = 46 + (g - 0.5) * 8;
        rough = 132 + (g - 0.5) * 12;
      }
      if (edge) {
        r = 232 + (g - 0.5) * 10;
        gc = 232 + (g - 0.5) * 10;
        b = 228 + (g - 0.5) * 8;
        rough = 150;
      }
      const i = (y * width + x) * 4;
      albedo[i] = clampByte(r);
      albedo[i + 1] = clampByte(gc);
      albedo[i + 2] = clampByte(b);
      albedo[i + 3] = 255;
      const roughByte = clampByte(rough);
      roughness[i] = roughByte;
      roughness[i + 1] = roughByte;
      roughness[i + 2] = roughByte;
      roughness[i + 3] = 255;
    }
  }
  const strength = 2.4;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sample = (sx: number, sy: number) => heights[sy * width + sx];
      const xm = Math.max(0, x - 1);
      const xp = Math.min(width - 1, x + 1);
      const ym = Math.max(0, y - 1);
      const yp = Math.min(height - 1, y + 1);
      const dx = (sample(xp, y) - sample(xm, y)) * strength;
      const dy = (sample(x, yp) - sample(x, ym)) * strength;
      const len = Math.hypot(dx, dy, 1) || 1;
      const i = (y * width + x) * 4;
      normal[i] = clampByte((-dx / len) * 127 + 128);
      normal[i + 1] = clampByte((-dy / len) * 127 + 128);
      normal[i + 2] = clampByte((1 / len) * 127 + 128);
      normal[i + 3] = 255;
    }
  }
  return { albedo, normal, roughness, width, height };
}

/** 8×2 chequer for the start/finish strip. */
export function paintChequerAlbedo(width = 64, height = 32): Uint8Array {
  const data = new Uint8Array(width * height * 4);
  const cols = 8;
  const rows = 2;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const col = Math.min(cols - 1, Math.floor((x / width) * cols));
      const row = Math.min(rows - 1, Math.floor((y / height) * rows));
      const light = (col + row) % 2 === 0;
      const value = light ? 236 : 18;
      const i = (y * width + x) * 4;
      data[i] = value;
      data[i + 1] = value;
      data[i + 2] = value;
      data[i + 3] = 255;
    }
  }
  return data;
}

let sharedRoad: { map: THREE.DataTexture; normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } | null = null;
let sharedChequer: THREE.DataTexture | null = null;

function retain(texture: THREE.DataTexture, wrapS: THREE.Wrapping, wrapT: THREE.Wrapping, colorSpace: THREE.ColorSpace): THREE.DataTexture {
  texture.colorSpace = colorSpace;
  texture.wrapS = wrapS;
  texture.wrapT = wrapT;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.userData.shared = true;
  texture.needsUpdate = true;
  return texture;
}

function roadTextures(): { map: THREE.DataTexture; normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  if (sharedRoad) return sharedRoad;
  const maps = paintRoadMaps(512, 512);
  const map = retain(new THREE.DataTexture(maps.albedo, maps.width, maps.height), THREE.ClampToEdgeWrapping, THREE.RepeatWrapping, THREE.SRGBColorSpace);
  const normalMap = retain(new THREE.DataTexture(maps.normal, maps.width, maps.height), THREE.ClampToEdgeWrapping, THREE.RepeatWrapping, THREE.NoColorSpace);
  const roughnessMap = retain(new THREE.DataTexture(maps.roughness, maps.width, maps.height), THREE.ClampToEdgeWrapping, THREE.RepeatWrapping, THREE.NoColorSpace);
  sharedRoad = { map, normalMap, roughnessMap };
  return sharedRoad;
}

/**
 * Dry roughness factor is 1, so the roughness map shows through.
 * Wet weather scales the factor down. Three.js multiplies roughnessMap by this factor,
 * which is the visual pair of the rain/wet grip path.
 */
export function roadRoughnessFactor(wet01: number): number {
  const wet = Math.min(1, Math.max(0, Number.isFinite(wet01) ? wet01 : 0));
  return 1 - wet * 0.72;
}

export function createRoadMaterial(): THREE.MeshStandardMaterial {
  const maps = roadTextures();
  const material = new THREE.MeshStandardMaterial({
    name: "asphalt_pbr",
    map: maps.map,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
    roughness: 1,
    metalness: 0.03,
    color: 0xffffff,
    side: THREE.DoubleSide,
  });
  material.normalScale.set(0.7, 0.7);
  return material;
}

export function createStartFinishMaterial(): THREE.MeshStandardMaterial {
  if (!sharedChequer) {
    const albedo = paintChequerAlbedo();
    sharedChequer = retain(new THREE.DataTexture(albedo, 64, 32), THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping, THREE.SRGBColorSpace);
  }
  return new THREE.MeshStandardMaterial({
    name: "start_finish_pbr",
    map: sharedChequer,
    roughness: 0.58,
    metalness: 0.02,
    color: 0xffffff,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

export function applyRoadWetness(root: THREE.Object3D | null, wet01: number): void {
  if (!root) return;
  const material = root.userData.roadMaterial as THREE.MeshStandardMaterial | undefined;
  if (!material || !material.isMaterial) return;
  material.roughness = roadRoughnessFactor(wet01);
}
