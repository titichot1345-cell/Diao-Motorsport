/**
 * Pooled surface particles for the race view.
 * Hot loops write preallocated point buffers only.
 */

import * as THREE from "three";
import type { VehicleState } from "../physics/types";
import { ParticlePool, planSurfaceVfx, type VfxKind } from "./vfxMath";
import { vfxBudgetForQuality, type QualitySetting, type QualityTier } from "./qualityScaler";

const KIND_ORDER: VfxKind[] = ["smoke", "dust", "snow", "mist", "spark"];

const KIND_STYLE: Record<
  VfxKind,
  { color: number; size: number; lifeS: number; rise: number; drag: number; opacity: number; additive: boolean }
> = {
  smoke: { color: 0xd5dbe0, size: 0.3, lifeS: 0.72, rise: 0.48, drag: 0.9, opacity: 0.26, additive: false },
  dust: { color: 0xb08958, size: 0.16, lifeS: 0.58, rise: 0.7, drag: 0.86, opacity: 0.28, additive: false },
  snow: { color: 0xe8eef4, size: 0.12, lifeS: 0.5, rise: 0.55, drag: 0.88, opacity: 0.34, additive: false },
  mist: { color: 0xd5e2ec, size: 0.34, lifeS: 0.62, rise: 0.34, drag: 0.9, opacity: 0.38, additive: false },
  spark: { color: 0xffc46a, size: 0.06, lifeS: 0.22, rise: 1.4, drag: 0.78, opacity: 0.85, additive: true },
};

interface Layer {
  kind: VfxKind;
  pool: ParticlePool;
  points: THREE.Points;
  positions: Float32Array;
  px: Float32Array;
  py: Float32Array;
  pz: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  vz: Float32Array;
}

export interface SurfaceVfxInput {
  uiClass: string;
  wet01: number;
  bottoming01: number;
  quality: QualitySetting | QualityTier;
}

export class SurfaceVfx {
  readonly root = new THREE.Group();
  private readonly layers: Layer[] = [];
  private readonly sprite: THREE.DataTexture;
  private seed = 1;

  constructor() {
    this.root.name = "surface_vfx";
    this.sprite = makeSoftSprite();
    for (const kind of KIND_ORDER) {
      const style = KIND_STYLE[kind];
      const capacity = kind === "spark" ? 40 : 64;
      const positions = new Float32Array(capacity * 3);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const material = new THREE.PointsMaterial({
        color: style.color,
        map: this.sprite,
        size: style.size,
        transparent: true,
        opacity: style.opacity,
        depthWrite: false,
        sizeAttenuation: true,
        blending: style.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      const points = new THREE.Points(geometry, material);
      points.frustumCulled = false;
      points.visible = false;
      const pool = new ParticlePool(capacity);
      this.layers.push({
        kind,
        pool,
        points,
        positions,
        px: new Float32Array(capacity),
        py: new Float32Array(capacity),
        pz: new Float32Array(capacity),
        vx: new Float32Array(capacity),
        vy: new Float32Array(capacity),
        vz: new Float32Array(capacity),
      });
      this.root.add(points);
    }
  }

  update(state: VehicleState, dtS: number, input: SurfaceVfxInput): void {
    const dt = Number.isFinite(dtS) && dtS > 0 ? Math.min(0.05, dtS) : 0;
    const speedMS = Math.hypot(state.uMs, state.vMs);
    const slip = peakSlip(state);
    const plan = planSurfaceVfx({
      surface: state.surface,
      wet01: input.wet01,
      slipRatio: slip.slipRatio,
      slipAngleRad: slip.slipAngleRad,
      speedMS,
      onKerb: state.surface === "kerb",
      bottoming01: input.bottoming01,
      uiClass: input.uiClass,
    });
    const budget = vfxBudgetForQuality(input.quality);
    const heading = state.headingRad;
    const backX = -Math.cos(heading);
    const backY = -Math.sin(heading);
    const originX = state.xM + backX * 1.15;
    const originZ = -state.yM - backY * 1.15;
    const originY = (state.zM || 0) + 0.1;

    for (const layer of this.layers) {
      const rate = plan[layer.kind] * budget;
      if (rate > 0.02 && dt > 0) {
        const want = Math.max(1, Math.round(rate * (layer.kind === "spark" ? 8 : layer.kind === "mist" ? 16 : 10) * dt * 60));
        this.emit(layer, want, originX, originY, originZ, backX, backY, speedMS);
      }
      this.stepLayer(layer, dt);
    }
  }

  reset(): void {
    for (const layer of this.layers) {
      layer.pool.reset();
      layer.points.visible = false;
      layer.points.geometry.setDrawRange(0, 0);
    }
  }

  dispose(): void {
    this.reset();
    this.sprite.dispose();
    for (const layer of this.layers) {
      layer.points.geometry.dispose();
      const material = layer.points.material;
      if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
      else material.dispose();
    }
    this.root.removeFromParent();
    this.root.clear();
  }

  private emit(
    layer: Layer,
    want: number,
    originX: number,
    originY: number,
    originZ: number,
    backX: number,
    backY: number,
    speedMS: number,
  ): void {
    const style = KIND_STYLE[layer.kind];
    let spawned = 0;
    for (let i = 0; i < layer.pool.capacity && spawned < want; i += 1) {
      if (layer.pool.lifeS[i] > 0) continue;
      layer.pool.lifeS[i] = style.lifeS * (0.75 + this.rand() * 0.4);
      const jitter = (this.rand() - 0.5) * 0.55;
      layer.px[i] = originX + jitter;
      layer.py[i] = originY + this.rand() * 0.06;
      layer.pz[i] = originZ + (this.rand() - 0.5) * 0.55;
      const kick = 0.45 + this.rand() * 1.1 + speedMS * 0.02;
      layer.vx[i] = backX * kick + (this.rand() - 0.5) * 0.55;
      layer.vy[i] = style.rise * (0.35 + this.rand());
      layer.vz[i] = -backY * kick + (this.rand() - 0.5) * 0.55;
      spawned += 1;
    }
    layer.pool.liveCount += spawned;
  }

  private stepLayer(layer: Layer, dt: number): void {
    const style = KIND_STYLE[layer.kind];
    let write = 0;
    for (let i = 0; i < layer.pool.capacity; i += 1) {
      if (layer.pool.lifeS[i] <= 0) continue;
      layer.pool.lifeS[i] -= dt;
      if (layer.pool.lifeS[i] <= 0) {
        layer.pool.lifeS[i] = 0;
        continue;
      }
      layer.vx[i] *= style.drag;
      layer.vz[i] *= style.drag;
      layer.vy[i] += (layer.kind === "spark" ? -6.5 : 0.12) * dt;
      layer.px[i] += layer.vx[i] * dt;
      layer.py[i] += layer.vy[i] * dt;
      layer.pz[i] += layer.vz[i] * dt;
      const i3 = write * 3;
      layer.positions[i3] = layer.px[i];
      layer.positions[i3 + 1] = layer.py[i];
      layer.positions[i3 + 2] = layer.pz[i];
      write += 1;
    }
    layer.pool.liveCount = write;
    const attr = layer.points.geometry.getAttribute("position") as THREE.BufferAttribute;
    attr.needsUpdate = write > 0;
    layer.points.geometry.setDrawRange(0, write);
    layer.points.visible = write > 0;
  }

  private rand(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
}

function peakSlip(state: VehicleState): { slipRatio: number; slipAngleRad: number } {
  const wheels = state.wheels;
  if (!wheels) return { slipRatio: 0, slipAngleRad: 0 };
  let slipRatio = 0;
  let slipAngleRad = 0;
  const ids = ["fl", "fr", "rl", "rr"] as const;
  for (const id of ids) {
    const wheel = wheels[id];
    if (Math.abs(wheel.slipRatio) > Math.abs(slipRatio)) slipRatio = wheel.slipRatio;
    if (Math.abs(wheel.slipAngleRad) > Math.abs(slipAngleRad)) slipAngleRad = wheel.slipAngleRad;
  }
  return { slipRatio, slipAngleRad };
}

function makeSoftSprite(): THREE.DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  const mid = (size - 1) * 0.5;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - mid) / mid;
      const dy = (y - mid) / mid;
      const r = Math.sqrt(dx * dx + dy * dy);
      const alpha = r >= 1 ? 0 : Math.round((1 - r) * (1 - r) * 255);
      const i = (y * size + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = alpha;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.needsUpdate = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}
