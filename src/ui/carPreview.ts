import * as THREE from "three";
import { attachGlbCar, createPlaceholderCar, type GlbCarView } from "../render/glbCar";

export class CarPreview {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private rig: GlbCarView | null = null;
  private visualId: string | null = null;
  private frame = 0;
  private running = false;
  private yaw = 0.7;
  cockpitView = false;
  private loadToken = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 40);
    this.scene.add(new THREE.HemisphereLight(0xb9d7f2, 0x3f6e2c, 1.05));
    const sun = new THREE.DirectionalLight(0xfff6e8, 1.15);
    sun.position.set(4, 6, 3);
    this.scene.add(sun);
    this.resize();
  }

  setCar(visualId: string): void {
    if (this.visualId === visualId && this.rig) return;
    this.clearCar();
    this.rig = createPlaceholderCar(visualId);
    this.visualId = visualId;
    this.scene.add(this.rig.root);
    const token = ++this.loadToken;
    void attachGlbCar(this.rig, visualId).then(() => {
      if (token !== this.loadToken) return;
    });
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.tick();
  }

  stop(): void {
    this.running = false;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  resize(): void {
    const width = this.canvas.clientWidth || 320;
    const height = this.canvas.clientHeight || 180;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.stop();
    this.clearCar();
    this.renderer.dispose();
  }

  private clearCar(): void {
    if (!this.rig) return;
    this.scene.remove(this.rig.root);
    this.rig.dispose();
    this.rig = null;
    this.visualId = null;
  }

  private tick = (): void => {
    if (!this.running) return;
    this.yaw += 0.01;
    if (this.cockpitView && this.rig) {
      const mount = this.rig.getCameraMount("cockpit");
      this.rig.root.updateMatrixWorld(true);
      const world = new THREE.Vector3();
      mount.getWorldPosition(world);
      this.camera.position.copy(world);
      this.camera.lookAt(world.x + 4, world.y - 0.05, world.z);
    } else {
      this.camera.position.set(Math.cos(this.yaw) * 6.4, 2.1, Math.sin(this.yaw) * 6.4);
      this.camera.lookAt(0, 0.55, 0);
    }
    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.tick);
  };
}
