import * as THREE from "three";
import { nearestSampleIndex } from "../track/query";
import type { TrackLayout } from "../track/types";
import { crossSectionHeightM } from "./roadProfile";

/** Render clearance under the ribbon so the road and terrain do not z-fight. Not a DEM offset. */
export const TERRAIN_CLEARANCE_M = 0.04;
export const TERRAIN_VERTEX_BUDGET = 110_000;

export type TerrainTheme = "eifel" | "forest" | "urban" | "alpine" | "grass";

export interface ContourScratch {
  heightM: number;
  distM: number;
  lateralM: number;
}

export interface TerrainGridSpec {
  cols: number;
  rows: number;
  cellM: number;
  marginM: number;
}

type Rgb = [number, number, number];

const PALETTE: Record<TerrainTheme, { grass: Rgb; forest: Rgb; rock: Rgb; gravel: Rgb }> = {
  eifel: { grass: [0.24, 0.36, 0.16], forest: [0.1, 0.18, 0.09], rock: [0.45, 0.42, 0.38], gravel: [0.48, 0.45, 0.4] },
  forest: { grass: [0.25, 0.42, 0.16], forest: [0.12, 0.24, 0.1], rock: [0.42, 0.39, 0.34], gravel: [0.47, 0.43, 0.36] },
  urban: { grass: [0.34, 0.38, 0.3], forest: [0.3, 0.32, 0.3], rock: [0.5, 0.48, 0.44], gravel: [0.42, 0.42, 0.4] },
  alpine: { grass: [0.36, 0.44, 0.18], forest: [0.32, 0.36, 0.2], rock: [0.56, 0.44, 0.32], gravel: [0.52, 0.44, 0.32] },
  grass: { grass: [0.28, 0.44, 0.18], forest: [0.16, 0.3, 0.12], rock: [0.46, 0.42, 0.36], gravel: [0.5, 0.46, 0.38] },
};

export function terrainThemeId(trackId: string): TerrainTheme {
  const id = trackId.toLowerCase();
  if (id.includes("nurburgring") || id.includes("nordschleife")) return "eifel";
  if (id.includes("monaco") || id.includes("singapore") || id.includes("baku") || id.includes("jeddah") || id.includes("vegas")) return "urban";
  if (id.includes("cota") || id.includes("portimao") || id.includes("austin")) return "alpine";
  if (id.includes("spa") || id.includes("red-bull") || id.includes("suzuka") || id.includes("interlagos")) return "forest";
  return "grass";
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Stylised colour. Slope and distance pick the material; height itself comes only from the centreline. */
export function terrainVertexColor(theme: TerrainTheme, slope: number, distBeyondM: number, salt: number): { r: number; g: number; b: number } {
  const pal = PALETTE[theme];
  let rgb = pal.grass;
  if (distBeyondM < 3.2) rgb = pal.gravel;
  else if (slope > 0.26) rgb = pal.rock;
  else if (slope > 0.14) rgb = mix(pal.grass, pal.rock, (slope - 0.14) / 0.12);
  else if (distBeyondM > 22) rgb = pal.forest;
  const scale = 0.92 + Math.min(1, Math.max(0, salt)) * 0.16;
  return { r: rgb[0] * scale, g: rgb[1] * scale, b: rgb[2] * scale };
}

export function terrainGridSpec(spanXM: number, spanYM: number, maxVertices = TERRAIN_VERTEX_BUDGET): TerrainGridSpec {
  const marginM = 80;
  const width = Math.max(16, spanXM) + marginM * 2;
  const height = Math.max(16, spanYM) + marginM * 2;
  let cellM = 8;
  let cols = Math.ceil(width / cellM) + 1;
  let rows = Math.ceil(height / cellM) + 1;
  while (cols * rows > maxVertices && cellM < 28) {
    cellM += 2;
    cols = Math.ceil(width / cellM) + 1;
    rows = Math.ceil(height / cellM) + 1;
  }
  return { cols, rows, cellM, marginM };
}

const CELL_STRIDE = 200003;

function cellKey(cx: number, cy: number): number {
  return cx * CELL_STRIDE + cy;
}

/**
 * Height field derived only from the track's own SI samples.
 * Inside the barrier corridor the height is the physics cross-section.
 * Outside, inverse-distance weighting of those same centreline elevations
 * carries the hills across the infield. No extra DEM values are added.
 */
export function createContourSampler(track: TrackLayout): (x: number, y: number, out: ContourScratch) => void {
  const samples = track.samples;
  const n = samples.length;
  const cell = 48;
  const buckets = new Map<number, number[]>();
  for (let i = 0; i < n; i += 1) {
    const key = cellKey(Math.floor(samples[i].position.x / cell), Math.floor(samples[i].position.y / cell));
    const bucket = buckets.get(key);
    if (bucket) bucket.push(i);
    else buckets.set(key, [i]);
  }
  const radius = 220;
  const reach = Math.ceil(radius / cell);
  const barrier = track.barrierOffsetM;

  return (x: number, y: number, out: ContourScratch) => {
    if (n === 0) {
      out.heightM = 0;
      out.distM = 0;
      out.lateralM = 0;
      return;
    }
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    let nearest = samples[0];
    let nearestD = Infinity;
    let wSum = 0;
    let hSum = 0;
    for (let ox = -reach; ox <= reach; ox += 1) {
      for (let oy = -reach; oy <= reach; oy += 1) {
        const bucket = buckets.get(cellKey(cx + ox, cy + oy));
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k += 1) {
          const sample = samples[bucket[k]];
          const dx = sample.position.x - x;
          const dy = sample.position.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 < nearestD) {
            nearestD = d2;
            nearest = sample;
          }
          if (d2 <= radius * radius) {
            const w = 1 / (d2 + 36);
            wSum += w;
            hSum += w * sample.elevationM;
          }
        }
      }
    }
    if (!Number.isFinite(nearestD)) {
      const index = nearestSampleIndex(track, { x, y });
      nearest = samples[index];
      const dx = nearest.position.x - x;
      const dy = nearest.position.y - y;
      nearestD = dx * dx + dy * dy;
      wSum = 1;
      hSum = nearest.elevationM;
    }
    const dist = Math.sqrt(nearestD);
    const lateral = (x - nearest.position.x) * nearest.normal.x + (y - nearest.position.y) * nearest.normal.y;
    const idw = wSum > 0 ? hSum / wSum : nearest.elevationM;
    const lipLateral = Math.max(-barrier, Math.min(barrier, lateral));
    const lip = crossSectionHeightM(nearest, lipLateral);
    out.distM = dist;
    out.lateralM = lateral;
    // Snap a band wider than one terrain cell so a coarse triangle cannot cut through the ribbon.
    const snap = barrier + 24;
    if (dist <= snap && Math.abs(lateral) <= snap) {
      out.heightM = lip - TERRAIN_CLEARANCE_M;
      return;
    }
    const beyond = Math.max(0, Math.max(dist, Math.abs(lateral)) - snap);
    const t = Math.min(1, beyond / 140);
    const s = t * t * (3 - 2 * t);
    out.heightM = (lip - TERRAIN_CLEARANCE_M) * (1 - s) + idw * s;
  };
}

function srgbToLinear(channel: number): number {
  const c = Math.min(1, Math.max(0, channel));
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function saltAt(ix: number, iz: number): number {
  let n = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function buildTerrainMesh(track: TrackLayout, sampleAt: (x: number, y: number, out: ContourScratch) => void): THREE.Mesh {
  const spanX = track.bounds.maxX - track.bounds.minX;
  const spanY = track.bounds.maxY - track.bounds.minY;
  const grid = terrainGridSpec(spanX, spanY);
  const originX = track.bounds.minX - grid.marginM;
  const originY = track.bounds.minY - grid.marginM;
  const count = grid.cols * grid.rows;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const heights = new Float32Array(count);
  const distBeyond = new Float32Array(count);
  const scratch: ContourScratch = { heightM: 0, distM: 0, lateralM: 0 };
  const barrier = track.barrierOffsetM;
  let minH = Infinity;
  let maxH = -Infinity;
  for (let iz = 0; iz < grid.rows; iz += 1) {
    for (let ix = 0; ix < grid.cols; ix += 1) {
      const x = originX + ix * grid.cellM;
      const trackY = originY + iz * grid.cellM;
      sampleAt(x, trackY, scratch);
      const index = iz * grid.cols + ix;
      heights[index] = scratch.heightM;
      distBeyond[index] = Math.max(0, scratch.distM - barrier);
      positions[index * 3] = x;
      positions[index * 3 + 1] = scratch.heightM;
      positions[index * 3 + 2] = -trackY;
      if (scratch.heightM < minH) minH = scratch.heightM;
      if (scratch.heightM > maxH) maxH = scratch.heightM;
    }
  }
  const theme = terrainThemeId(track.id);
  for (let iz = 0; iz < grid.rows; iz += 1) {
    for (let ix = 0; ix < grid.cols; ix += 1) {
      const index = iz * grid.cols + ix;
      const left = heights[iz * grid.cols + Math.max(0, ix - 1)];
      const right = heights[iz * grid.cols + Math.min(grid.cols - 1, ix + 1)];
      const down = heights[Math.max(0, iz - 1) * grid.cols + ix];
      const up = heights[Math.min(grid.rows - 1, iz + 1) * grid.cols + ix];
      const slope = Math.hypot(right - left, up - down) / Math.max(grid.cellM, 1e-3);
      const color = terrainVertexColor(theme, slope, distBeyond[index], saltAt(ix, iz));
      colors[index * 3] = srgbToLinear(color.r);
      colors[index * 3 + 1] = srgbToLinear(color.g);
      colors[index * 3 + 2] = srgbToLinear(color.b);
    }
  }
  const quadsX = grid.cols - 1;
  const quadsY = grid.rows - 1;
  const indices = new Uint32Array(quadsX * quadsY * 6);
  let cursor = 0;
  for (let iz = 0; iz < quadsY; iz += 1) {
    for (let ix = 0; ix < quadsX; ix += 1) {
      const a = iz * grid.cols + ix;
      const b = a + 1;
      const c = a + grid.cols;
      const d = c + 1;
      indices[cursor] = a;
      indices[cursor + 1] = b;
      indices[cursor + 2] = c;
      indices[cursor + 3] = b;
      indices[cursor + 4] = d;
      indices[cursor + 5] = c;
      cursor += 6;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    name: "terrain_vertex",
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "terrain";
  mesh.receiveShadow = true;
  mesh.userData.cellM = grid.cellM;
  mesh.userData.elevationSpanM = (Number.isFinite(maxH) ? maxH : 0) - (Number.isFinite(minH) ? minH : 0);
  mesh.userData.theme = theme;
  return mesh;
}
