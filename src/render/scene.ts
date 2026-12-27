import * as THREE from "three";
import type { TrackLayout } from "../track/types";
import type { VehicleState } from "../physics/types";
import type { CarId } from "../ui/vehicles/types";
import { createCarView, disposeCarView, syncCarView, type CarView } from "./car";
import { CameraRig } from "./cameras";
import { lightingAtHour } from "./lighting";
import { RainField } from "./rain";
import { buildScenery } from "./scenery";
import { buildTrackMeshes } from "./trackMesh";
import { disposeObject3D } from "./dispose";
import type { CameraMode } from "../ui/hud";
import { elevationAt } from "../track/query";

export interface SceneDrawOptions {
  headlightsOn: boolean;
  rainLightOn: boolean;
  timeOfDayH: number;
  rainIntensity01: number;
}

export class RaceRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly cameras: CameraRig;
  private readonly scene = new THREE.Scene();
  private car: CarView;
  private track: TrackLayout;
  private trackRoot: THREE.Group | null = null;
  private sceneryRoot: THREE.Group | null = null;
  private readonly canvas: HTMLCanvasElement;
  private readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly ambient: THREE.AmbientLight;
  private readonly rain: RainField;
  private fogSpanM = 280;

  constructor(canvas: HTMLCanvasElement, track: TrackLayout, visualId: CarId) {
    this.canvas = canvas;
    this.track = track;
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

    this.scene.background = new THREE.Color(0xf0c9a0);
    this.scene.fog = new THREE.Fog(0xe8b888, 80, 280);

    this.hemi = new THREE.HemisphereLight(0xffe2c4, 0x6d7d4a, 0.85);
    this.ambient = new THREE.AmbientLight(0xffe6cc, 0.18);
    this.sun = new THREE.DirectionalLight(0xffd2a1, 1.35);
    this.sun.position.set(60, 90, 30);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 260;
    this.sun.shadow.camera.left = -80;
    this.sun.shadow.camera.right = 80;
    this.sun.shadow.camera.top = 80;
    this.sun.shadow.camera.bottom = -80;
    this.scene.add(this.hemi, this.ambient, this.sun, this.sun.target);
    this.car = createCarView(visualId);
    this.scene.add(this.car.rig.root);
    this.rain = new RainField();
    this.scene.add(this.rain.points);

    this.cameras = new CameraRig(1);
    this.mountTrack(track);
    this.resize();
    window.addEventListener("resize", this.resize);
  }

  get cameraMode(): CameraMode {
    return this.cameras.mode;
  }

  cycleCamera(): CameraMode {
    return this.cameras.cycle();
  }

  setTrack(track: TrackLayout): void {
    this.track = track;
    this.mountTrack(track);
    this.cameras.resetChase();
  }

  setCar(visualId: CarId): void {
    this.scene.remove(this.car.rig.root);
    disposeCarView(this.car);
    this.car = createCarView(visualId);
    this.scene.add(this.car.rig.root);
  }

  resize = (): void => {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.cameras.resize(width / Math.max(1, height));
  };

  draw(state: VehicleState, dtS: number, braking = false, options?: SceneDrawOptions): void {
    const elevationM = elevationAt(this.track, { x: state.xM, y: state.yM });
    const lights = options ?? {
      headlightsOn: false,
      rainLightOn: false,
      timeOfDayH: 13,
      rainIntensity01: 0,
    };
    syncCarView(this.car, state, dtS, elevationM, braking, {
      headlightsOn: lights.headlightsOn,
      rainLightOn: lights.rainLightOn,
    });
    this.cameras.update(state, dtS, elevationM);
    this.applyLighting(state, elevationM, lights);
    this.rain.update(dtS, state.xM, elevationM, -state.yM, lights.rainIntensity01);
    this.renderer.render(this.scene, this.cameras.camera);
  }

  private applyLighting(state: VehicleState, elevationM: number, options: SceneDrawOptions): void {
    const light = lightingAtHour(options.timeOfDayH, options.rainIntensity01, this.fogSpanM);
    const sky = new THREE.Color(light.sky.r, light.sky.g, light.sky.b);
    const fogColor = new THREE.Color(light.fog.r, light.fog.g, light.fog.b);
    this.scene.background = sky;
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(fogColor);
    fog.near = light.fogNearM;
    fog.far = light.fogFarM;
    this.hemi.color.setRGB(light.hemiSky.r, light.hemiSky.g, light.hemiSky.b);
    this.hemi.groundColor.setRGB(light.hemiGround.r, light.hemiGround.g, light.hemiGround.b);
    this.hemi.intensity = light.hemiIntensity;
    this.ambient.intensity = light.ambientIntensity;
    this.sun.color.setRGB(light.sunColor.r, light.sunColor.g, light.sunColor.b);
    this.sun.intensity = light.sunIntensity;
    this.renderer.toneMappingExposure = light.exposure;

    const radius = 90;
    const elev = Math.max(-0.15, light.sunElevationRad);
    const sx = Math.cos(light.sunAzimuthRad) * Math.cos(elev) * radius;
    const sy = Math.sin(elev) * radius + 18;
    const sz = Math.sin(light.sunAzimuthRad) * Math.cos(elev) * radius;
    this.sun.position.set(state.xM + sx, elevationM + sy, -state.yM + sz);
    this.sun.target.position.set(state.xM, elevationM, -state.yM);
    this.sun.target.updateMatrixWorld();
  }

  private mountTrack(track: TrackLayout): void {
    if (this.trackRoot) {
      this.scene.remove(this.trackRoot);
      disposeObject3D(this.trackRoot);
    }
    if (this.sceneryRoot) {
      this.scene.remove(this.sceneryRoot);
      disposeObject3D(this.sceneryRoot);
    }
    this.trackRoot = buildTrackMeshes(track);
    this.sceneryRoot = buildScenery(track);
    this.scene.add(this.trackRoot, this.sceneryRoot);

    const span = Math.hypot(track.bounds.maxX - track.bounds.minX, track.bounds.maxY - track.bounds.minY);
    this.fogSpanM = Math.max(320, span * 1.15);
    this.cameras?.setFar(Math.max(2400, span * 2.4));
  }
}
