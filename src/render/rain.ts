import * as THREE from "three";

const RAIN_COUNT = 900;

export class RainField {
  readonly points: THREE.Points;
  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;

  constructor() {
    this.positions = new Float32Array(RAIN_COUNT * 3);
    this.velocities = new Float32Array(RAIN_COUNT);
    for (let i = 0; i < RAIN_COUNT; i += 1) {
      this.respawn(i, 0, 0, 0, true);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0xc9d7e6,
      size: 0.085,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  update(dtS: number, originX: number, originY: number, originZ: number, intensity01: number): void {
    const intensity = Math.max(0, Math.min(1, intensity01));
    this.points.visible = intensity > 0.08;
    const material = this.points.material as THREE.PointsMaterial;
    material.opacity = 0.22 + intensity * 0.5;
    if (!this.points.visible) return;
    const fall = 18 + intensity * 16;
    for (let i = 0; i < RAIN_COUNT; i += 1) {
      const i3 = i * 3;
      this.positions[i3 + 1] -= (fall + this.velocities[i]) * dtS;
      if (this.positions[i3 + 1] < originY - 0.4) {
        this.respawn(i, originX, originY, originZ, false);
      }
    }
    const attr = this.points.geometry.getAttribute("position") as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }

  private respawn(index: number, originX: number, originY: number, originZ: number, scatterY: boolean): void {
    const i3 = index * 3;
    this.positions[i3] = originX + (Math.random() - 0.5) * 46;
    this.positions[i3 + 1] = originY + (scatterY ? Math.random() * 16 : 12 + Math.random() * 8);
    this.positions[i3 + 2] = originZ + (Math.random() - 0.5) * 46;
    this.velocities[index] = Math.random() * 6;
  }
}
