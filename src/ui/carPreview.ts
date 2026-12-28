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
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.32;
    this.scene.background = new THREE.Color(0xc9d6e4);
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 40);
    this.scene.add(new THREE.HemisphereLight(0xf2f7fc, 0x8a9478, 2.05));
    const sun = new THREE.DirectionalLight(0xfff8ee, 2.85);
    sun.position.set(4.2, 6.4, 3.2);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xd7e4f4, 1.25);
    fill.position.set(-3.4, 2.8, -3.6);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0xfff1d8, 1.55);
    rim.position.set(-1.2, 3.4, 5.2);
    this.scene.add(rim);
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

  private frameOrbitCamera(): void {
    const fallback = () => {
      this.camera.position.set(Math.cos(this.yaw) * 6.4, 2.1, Math.sin(this.yaw) * 6.4);
      this.camera.lookAt(0, 0.55, 0);
    };
    if (!this.rig?.loaded) {
      fallback();
      return;
    }
    this.rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.rig.root);
    if (box.isEmpty()) {
      fallback();
      return;
    }
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const span = Math.max(size.x, size.z, size.y * 1.35);
    const dist = Math.max(6.2, span * 1.55 + 1.4);
    this.camera.position.set(center.x + Math.cos(this.yaw) * dist, center.y + size.y * 0.42 + 0.55, center.z + Math.sin(this.yaw) * dist);
    this.camera.lookAt(center.x, center.y, center.z);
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
      this.frameOrbitCamera();
    }
    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.tick);
  };
}
