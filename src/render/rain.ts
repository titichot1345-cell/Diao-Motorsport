import * as THREE from "three";
import { RAIN_STREAK_COUNT, rainStreakFallMs, rainStreakLengthM, rainVisible } from "./rainMath";

export class RainField {
  readonly lines: THREE.LineSegments;
  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly seeds: Float32Array;

  constructor() {
    this.positions = new Float32Array(RAIN_STREAK_COUNT * 6);
    this.velocities = new Float32Array(RAIN_STREAK_COUNT);
    this.seeds = new Float32Array(RAIN_STREAK_COUNT);
    for (let i = 0; i < RAIN_STREAK_COUNT; i += 1) {
      this.respawn(i, 0, 0, 0, true, 0.5);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    const material = new THREE.LineBasicMaterial({
      color: 0xc9d7e6,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.lines = new THREE.LineSegments(geometry, material);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    this.lines.name = "rain_streaks";
  }

  get points(): THREE.LineSegments {
    return this.lines;
  }

  update(dtS: number, originX: number, originY: number, originZ: number, intensity01: number): void {
    const intensity = Math.max(0, Math.min(1, intensity01));
    this.lines.visible = rainVisible(intensity);
    const material = this.lines.material as THREE.LineBasicMaterial;
    material.opacity = 0.38 + intensity * 0.5;
    if (!this.lines.visible) return;
    const fall = rainStreakFallMs(intensity);
    const length = rainStreakLengthM(intensity);
    const step = Number.isFinite(dtS) && dtS > 0 ? Math.min(0.05, dtS) : 0;
    for (let i = 0; i < RAIN_STREAK_COUNT; i += 1) {
      const i6 = i * 6;
      const drop = (fall + this.velocities[i]) * step;
      this.positions[i6 + 1] -= drop;
      this.positions[i6 + 4] -= drop;
      if (this.positions[i6 + 1] < originY - 0.4) {
        this.respawn(i, originX, originY, originZ, false, intensity);
      } else {
        this.positions[i6 + 3] = this.positions[i6] + this.seeds[i] * 0.04;
        this.positions[i6 + 4] = this.positions[i6 + 1] + length;
        this.positions[i6 + 5] = this.positions[i6 + 2];
      }
    }
    const attr = this.lines.geometry.getAttribute("position") as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  dispose(): void {
    this.lines.geometry.dispose();
    (this.lines.material as THREE.Material).dispose();
  }

  private respawn(index: number, originX: number, originY: number, originZ: number, scatterY: boolean, intensity01: number): void {
    const i6 = index * 6;
    const x = originX + (Math.random() - 0.5) * 46;
    const y = originY + (scatterY ? Math.random() * 16 : 12 + Math.random() * 8);
    const z = originZ + (Math.random() - 0.5) * 46;
    const length = rainStreakLengthM(intensity01);
    this.positions[i6] = x;
    this.positions[i6 + 1] = y;
    this.positions[i6 + 2] = z;
    this.positions[i6 + 3] = x + 0.03;
    this.positions[i6 + 4] = y + length;
    this.positions[i6 + 5] = z;
    this.velocities[index] = Math.random() * 6;
    this.seeds[index] = Math.random() * 2 - 1;
  }
}
