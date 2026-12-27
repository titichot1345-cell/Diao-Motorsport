import * as THREE from "three";
import type { TrackLayout } from "../track/types";
import type { VehicleState } from "../physics/types";
import { createCarView, syncCarView, type CarView } from "./car";
import { CameraRig } from "./cameras";
import { palette } from "./materials";
import { buildScenery } from "./scenery";
import { buildTrackMeshes } from "./trackMesh";
import type { CameraMode } from "../ui/hud";

export class RaceRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly cameras: CameraRig;
  private readonly scene = new THREE.Scene();
  private readonly car: CarView;
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, track: TrackLayout) {
    this.canvas = canvas;
    const context = canvas.getContext("webgl2", { antialias: true, alpha: false });
    if (!context) {
      throw new Error("WebGL2 is required for the Diao-Motorsport prototype");
    }
    this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene.background = new THREE.Color(palette.sky);
    this.scene.fog = new THREE.Fog(palette.fog, 80, 280);

    const hemi = new THREE.HemisphereLight(0xffe2c4, 0x6d7d4a, 0.85);
    const sun = new THREE.DirectionalLight(0xffd2a1, 1.35);
    sun.position.set(60, 90, 30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 260;
    sun.shadow.camera.left = -80;
    sun.shadow.camera.right = 80;
    sun.shadow.camera.top = 80;
    sun.shadow.camera.bottom = -80;
    this.scene.add(hemi, sun);
    this.scene.add(buildTrackMeshes(track));
    this.scene.add(buildScenery(track));
    this.car = createCarView();
    this.scene.add(this.car.root);

    this.cameras = new CameraRig(1);
    this.resize();
    window.addEventListener("resize", this.resize);
  }

  get cameraMode(): CameraMode {
    return this.cameras.mode;
  }

  cycleCamera(): CameraMode {
    return this.cameras.cycle();
  }

  resize = (): void => {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.cameras.resize(width / Math.max(1, height));
  };

  draw(state: VehicleState, dtS: number): void {
    syncCarView(this.car, state, dtS);
    this.cameras.update(state, dtS);
    const sun = this.scene.children.find((child) => child instanceof THREE.DirectionalLight) as
      | THREE.DirectionalLight
      | undefined;
    if (sun) {
      sun.position.set(state.xM + 40, 80, -state.yM + 20);
      sun.target.position.set(state.xM, 0, -state.yM);
      sun.target.updateMatrixWorld();
      if (!sun.target.parent) this.scene.add(sun.target);
    }
    this.renderer.render(this.scene, this.cameras.camera);
  }
}
