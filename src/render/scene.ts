import * as THREE from "three";
import type { TrackLayout } from "../track/types";
import type { VehicleState } from "../physics/types";
import { createCarView, disposeCarView, setCarGhostOpacity, setCockpitBodyVisible, syncCarView, type CarView } from "./car";
import { buildRacingLineMesh } from "./racingLineMesh";
import { CameraRig, type CameraMode } from "./cameras";
import { lightingAtHour } from "./lighting";
import { weatherOvercast01, type WeatherPreset } from "../physics/environment";
import { RainField } from "./rain";
import { buildScenery } from "./scenery";
import { buildTrackMeshes } from "./trackMesh";
import { disposeObject3D } from "./dispose";
import { elevationAt } from "../track/query";
import { applyRoadWetness } from "./roadMaterial";
import { crossSectionHeightM, sampleHalfWidthM, steepestStationIndex } from "./roadProfile";
import { toWorld } from "./coords";
import { SurfaceVfx } from "./vfx";

export interface SceneDrawOptions {
  headlightsOn: boolean;
  rainLightOn: boolean;
  timeOfDayH: number;
  rainIntensity01: number;
  wet: boolean;
  weather?: WeatherPreset | string;
  overcast01?: number;
  uiClass?: string;
  bottoming01?: number;
  ghost?: { visualId: string; state: VehicleState } | null;
}

export interface OpponentDraw {
  id: string;
  visualId: string;
  state: VehicleState;
  braking: boolean;
  headlightsOn: boolean;
  rainLightOn: boolean;
}

export class RaceRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly cameras: CameraRig;
  private readonly scene = new THREE.Scene();
  private car: CarView;
  private ghost: CarView | null = null;
  private opponents: CarView[] = [];
  private track: TrackLayout;
  private trackRoot: THREE.Group | null = null;
  private sceneryRoot: THREE.Group | null = null;
  private racingLineRoot: THREE.Group | null = null;
  racingLineVisible = false;
  private surveyIndex = -1;
  private readonly canvas: HTMLCanvasElement;
  private readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly ambient: THREE.AmbientLight;
  private readonly rain: RainField;
  private readonly vfx: SurfaceVfx;
  private fogSpanM = 280;
  quality: "low" | "auto" | "high" = "high";

  constructor(canvas: HTMLCanvasElement, track: TrackLayout, visualId: string) {
    this.canvas = canvas;
    this.track = track;
    const context = canvas.getContext("webgl2", { antialias: true, alpha: false, preserveDrawingBuffer: true });
    if (!context) {
      throw new Error("WebGL2 is required for the Diao-Motorsport prototype");
    }
    this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;

    this.scene.background = new THREE.Color(0x6fa6dc);
    this.scene.fog = new THREE.Fog(0xc9ddf0, 80, 280);

    this.hemi = new THREE.HemisphereLight(0xb9d7f2, 0x3f6e2c, 0.78);
    this.ambient = new THREE.AmbientLight(0xe8eef4, 0.18);
    this.sun = new THREE.DirectionalLight(0xfff6e8, 1.22);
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
    this.scene.add(this.rain.lines);
    this.vfx = new SurfaceVfx();
    this.scene.add(this.vfx.root);

    this.cameras = new CameraRig(1);
    this.cameras.bindCar(this.car.rig.root, this.car.rig);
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

  setCameraMode(mode: CameraMode): void {
    this.cameras.setMode(mode);
  }

  setQuality(quality: "low" | "auto" | "high"): void {
    this.quality = quality;
    const low = quality === "low";
    this.renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio, quality === "high" ? 2 : 1.5));
    this.renderer.shadowMap.enabled = !low;
    this.sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
  }

  setTrack(track: TrackLayout): void {
    this.track = track;
    this.mountTrack(track);
    this.vfx.reset();
    this.cameras.resetChase();
  }

  setCar(visualId: string): void {
    this.scene.remove(this.car.rig.root);
    disposeCarView(this.car);
    this.car = createCarView(visualId);
    this.scene.add(this.car.rig.root);
    this.vfx.reset();
    this.cameras.bindCar(this.car.rig.root, this.car.rig);
  }

  setOpponents(visualIds: string[]): void {
    for (const view of this.opponents) {
      this.scene.remove(view.rig.root);
      disposeCarView(view);
    }
    this.opponents = visualIds.map((id) => {
      const view = createCarView(id, 1);
      this.scene.add(view.rig.root);
      return view;
    });
  }

  get opponentCount(): number {
    return this.opponents.length;
  }

  resize = (): void => {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.cameras.resize(width / Math.max(1, height));
  };

  draw(
    state: VehicleState,
    dtS: number,
    braking = false,
    options?: SceneDrawOptions,
    opponents: OpponentDraw[] = [],
    cameraState: VehicleState = state,
  ): void {
    const elevationM = elevationAt(this.track, { x: state.xM, y: state.yM });
    const lights = options ?? {
      headlightsOn: false,
      rainLightOn: false,
      timeOfDayH: 13,
      rainIntensity01: 0,
      wet: false,
      weather: "clear",
      overcast01: 0,
    };
    syncCarView(this.car, state, dtS, elevationM, braking, {
      headlightsOn: lights.headlightsOn,
      rainLightOn: lights.rainLightOn,
      wet: lights.wet,
    });
    for (let i = 0; i < this.opponents.length; i += 1) {
      const view = this.opponents[i];
      const opponent = opponents[i];
      if (!opponent) {
        view.rig.root.visible = false;
        continue;
      }
      view.rig.root.visible = true;
      const oppElev = elevationAt(this.track, { x: opponent.state.xM, y: opponent.state.yM });
      syncCarView(view, opponent.state, dtS, oppElev, opponent.braking, {
        headlightsOn: opponent.headlightsOn,
        rainLightOn: opponent.rainLightOn,
        wet: lights.wet,
      });
    }
    this.syncGhost(lights.ghost ?? null, dtS, lights.wet);
    setCockpitBodyVisible(this.car, this.cameras.mode !== "cockpit");
    if (this.surveyIndex >= 0) this.placeSurveyCamera();
    else {
      const camElev = elevationAt(this.track, { x: cameraState.xM, y: cameraState.yM });
      this.cameras.update(cameraState, dtS, camElev);
    }
    const wet01 = lights.wet ? Math.max(0.55, lights.rainIntensity01) : lights.rainIntensity01;
    applyRoadWetness(this.trackRoot, wet01);
    this.applyLighting(state, elevationM, lights);
    this.rain.update(dtS, state.xM, elevationM, -state.yM, lights.rainIntensity01);
    this.vfx.update(state, dtS, {
      uiClass: lights.uiClass ?? "formula",
      wet01: lights.wet ? Math.max(0.35, lights.rainIntensity01) : lights.rainIntensity01,
      bottoming01: lights.bottoming01 ?? 0,
      quality: this.quality,
    });
    this.renderer.render(this.scene, this.cameras.camera);
  }

  private syncGhost(ghost: { visualId: string; state: VehicleState } | null, dtS: number, wet: boolean): void {
    if (!ghost) {
      if (this.ghost) this.ghost.rig.root.visible = false;
      return;
    }
    if (!this.ghost || this.ghost.visualId !== ghost.visualId) {
      if (this.ghost) {
        this.scene.remove(this.ghost.rig.root);
        disposeCarView(this.ghost);
      }
      this.ghost = createCarView(ghost.visualId, 1);
      this.scene.add(this.ghost.rig.root);
      setCarGhostOpacity(this.ghost, 0.38);
    }
    this.ghost.rig.root.visible = true;
    const elev = elevationAt(this.track, { x: ghost.state.xM, y: ghost.state.yM });
    syncCarView(this.ghost, ghost.state, dtS, elev, false, {
      headlightsOn: false,
      rainLightOn: false,
      wet,
    });
    setCarGhostOpacity(this.ghost, 0.38);
  }

  drawShowcase(yaw: number, dtS: number): void {
    const start = this.track.startPose;
    this.car.rig.applyPhysicsPose({
      x_m: start.position.x,
      y_m: start.position.y,
      heading_rad: start.headingRad + yaw,
    });
    this.car.rig.root.position.y = start.elevationM;
    this.car.rig.updateWheels({ speed_mps: 0, dt_s: dtS, steer_rad: 0 });
    if (this.ghost) this.ghost.rig.root.visible = false;
    setCockpitBodyVisible(this.car, true);
    this.cameras.setMode("chase");
    const focus = this.car.rig.root.position;
    this.cameras.camera.position.set(focus.x + Math.cos(yaw) * 7.2, focus.y + 2.2, focus.z + Math.sin(yaw) * 7.2);
    this.cameras.camera.lookAt(focus.x, focus.y + 0.55, focus.z);
    this.renderer.render(this.scene, this.cameras.camera);
  }

  private applyLighting(state: VehicleState, elevationM: number, options: SceneDrawOptions): void {
    const overcast = options.overcast01 ?? weatherOvercast01(options.weather ?? "clear", options.rainIntensity01);
    const light = lightingAtHour(options.timeOfDayH, options.rainIntensity01, this.fogSpanM, overcast);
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

  holdSurveyView(): void {
    this.surveyIndex = steepestStationIndex(this.track);
  }

  private placeSurveyCamera(): void {
    const samples = this.track.samples;
    if (this.surveyIndex < 0 || samples.length === 0) return;
    const index = Math.min(this.surveyIndex, samples.length - 1);
    const sample = samples[index];
    const half = sampleHalfWidthM(this.track, sample);
    const bank = sample.bankSlope ?? 0;
    const side = bank >= 0 ? -1 : 1;
    const lat = side * (half + 5.5);
    const back = 13;
    const camX = sample.position.x - sample.tangent.x * back + sample.normal.x * lat;
    const camY = sample.position.y - sample.tangent.y * back + sample.normal.y * lat;
    const camH = crossSectionHeightM(sample, lat) + 6.2;
    const ahead = samples[this.track.closed === false ? Math.min(samples.length - 1, index + 10) : (index + 10) % samples.length];
    const camera = this.cameras.camera;
    camera.fov = 62;
    camera.updateProjectionMatrix();
    camera.position.copy(toWorld(camX, camY, camH));
    camera.up.set(0, 1, 0);
    camera.lookAt(toWorld(ahead.position.x, ahead.position.y, crossSectionHeightM(ahead, 0) + 0.9));
    this.canvas.dataset.shot = "ready";
  }

  private mountTrack(track: TrackLayout): void {
    this.surveyIndex = -1;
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
    this.setRacingLineVisible(this.racingLineVisible);
    this.cameras.bindTrack(track);

    const span = Math.hypot(track.bounds.maxX - track.bounds.minX, track.bounds.maxY - track.bounds.minY);
    this.fogSpanM = Math.max(320, span * 1.15);
    this.cameras?.setFar(Math.max(2400, span * 2.4));
  }

  setRacingLineVisible(visible: boolean): void {
    this.racingLineVisible = visible;
    if (this.racingLineRoot) {
      this.scene.remove(this.racingLineRoot);
      disposeObject3D(this.racingLineRoot);
      this.racingLineRoot = null;
    }
    if (!visible) return;
    this.racingLineRoot = buildRacingLineMesh(this.track);
    this.scene.add(this.racingLineRoot);
  }

  toggleRacingLine(): boolean {
    this.setRacingLineVisible(!this.racingLineVisible);
    return this.racingLineVisible;
  }
}
