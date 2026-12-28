import { FixedTimestep } from "./core/timestep";
import { InputManager } from "./input";
import { emptyDriveInput, type DriveInput } from "./input/types";
import { DEFAULT_CAR_ID, getVehiclePreset, listVehiclePresets, type VehicleParams } from "./physics/params";
import { applyCarSetup, clampCarSetup, defaultCarSetup } from "./physics/setup";
import { SetupBook } from "./physics/setupStorage";
import { DEFAULT_ASSISTS, type AssistConfig } from "./physics/assists";
import {
  createEnvironmentState,
  headlightsShouldAutoOn,
  isTimeOfDayPreset,
  isWeatherPreset,
  isWetWeather,
  rainLightBlinkOn,
  stepEnvironment,
  TIME_OF_DAY_HOURS,
  weatherOvercast01,
  type EnvironmentState,
} from "./physics/environment";
import { nextErsMode } from "./physics/energy";
import { createRealRoadState, sampleRealRoad, stepRealRoad, type RealRoadState } from "./physics/realroad";
import {
  createVehicleState,
  getVehicleReadout,
  integrateVehicle,
  interpolateVehicle,
  setVehicleErsMode,
} from "./physics/vehicle";
import type { VehicleState } from "./physics/types";
import { createRaceState, formatLapTime, updateRace, type RaceState } from "./race/session";
import { createBrowserStore } from "./race/storage";
import { RecordBook, formatDeltaS, liveDeltaS, type RecordSubmitResult } from "./race/records";
import {
  ChampionshipStore,
  applyRoundResults,
  createChampionship,
  nextRound,
  type ChampionshipPresetId,
  type ChampionshipState,
} from "./race/championship";
import { createSessionControl, stepSessionControl, type SessionControlState } from "./race/sessionControl";
import { evaluatePlayerFlag, type FlagKind } from "./race/flags";
import { computeStandings, type StandingRow } from "./race/standings";
import {
  applyPitService,
  createPitStopState,
  detectPitSpeeding,
  estimateServiceTimeS,
  type PitRequest,
  type PitStopState,
} from "./race/pit";
import { createPenalty, serveDriveThrough, totalTimePenaltyS, unservedDriveThrough, type PenaltyRecord } from "./race/penalties";
import { createTrackLimitsState, resetLapTrackLimits, stepTrackLimits, type TrackLimitsState } from "./race/trackLimits";
import { CLASS_RANK, type AiDifficulty } from "./ai/difficulty";
import { separateCars } from "./ai/collision";
import { gridPose } from "./ai/grid";
import { stepAiDriver, type AiDriverState, type AiNeighbor } from "./ai/driver";
import { AudioController } from "./audio/controller";
import { peakDriveSlip } from "./audio/math";
import { ReplayRecorder, createPlaybackState, frameAtTime, replayDurationS, stepPlayback, type ReplayPlaybackState } from "./replay/recorder";
import { downloadCsv, formatTelemetryCsv, type TelemetrySample } from "./replay/csv";
import { quantizeReplayTick, replayTickFromDrive, driveFromReplayTick } from "./replay/codec";
import { InputReplayRecorder, makeReplayMetadata, type InputReplay } from "./replay/inputReplay";
import { InputReplayPlayer } from "./replay/player";
import { verifyInputReplay } from "./replay/simulate";
import { GhostBook, formatGhostDeltaS, liveGhostDeltaS, sampleGhostPose, type GhostLap } from "./replay/ghost";
import {
  cameraModeForReplay,
  createReplayViewerState,
  scrubReplay,
  setReplayCamera,
  setReplaySpeed,
  stepReplayViewer,
  toggleReplayPlaying,
  type ReplayViewerState,
} from "./replay/viewer";
import { RaceRenderer, type OpponentDraw } from "./render/scene";
import { DEFAULT_TRACK_ID, isTrackId, loadTrack, preloadPackTrack, type TrackId } from "./track/catalog";
import { steepestStationIndex } from "./render/roadProfile";
import { queryPitLane, synthesizePitLane, PIT_SPEED_LIMIT_M_S, type PitLaneSpec } from "./track/pitLane";
import { queryTrack, stationIndex } from "./track/query";
import type { TrackLayout } from "./track/types";
import { Hud } from "./ui/hud";
import { createMfdState, cycleMfdPage, type MfdState } from "./ui/mfd";
import { defaultSessionSelection, type ScreenId, type SessionSelection, type SettingsState } from "./ui/session";
import { UiShell } from "./ui/shell";
import type { CameraMode } from "./render/cameras";

interface FieldCar {
  id: string;
  name: string;
  params: VehicleParams;
  vehicle: VehicleState;
  previous: VehicleState;
  race: RaceState;
  ai: AiDriverState | null;
  finished: boolean;
}

const AI_NAMES = [
  "Nira Voss",
  "Kenji Mora",
  "Luca Feld",
  "Amara Quinn",
  "Pavel Ryn",
  "Soren Hale",
  "Mina Okada",
  "Theo Brandt",
  "Ilya Chen",
  "Rafi Solen",
  "Helena Park",
  "Omar Veld",
  "June Calder",
  "Viktor Lane",
  "Sable Ortiz",
];

export class Game {
  private track: TrackLayout;
  private params: VehicleParams;
  private pitLane: PitLaneSpec;
  private selection: SessionSelection = defaultSessionSelection(DEFAULT_TRACK_ID, DEFAULT_CAR_ID);
  private readonly clock = new FixedTimestep();
  private readonly input: InputManager;
  private readonly renderer: RaceRenderer;
  private readonly hud: Hud;
  private readonly shell: UiShell;
  private vehicle: VehicleState;
  private previous: VehicleState;
  private race: RaceState;
  private env: EnvironmentState;
  private realroad: RealRoadState;
  private lastFrameMs = performance.now();
  private running = false;
  private braking = false;
  private headlightsManual: boolean | null = null;
  private paused = false;
  private screen: ScreenId = "menu";
  private mfd: MfdState = createMfdState();
  private showcaseYaw = 0.6;
  private pendingShiftUp = false;
  private pendingShiftDown = false;
  private session: SessionControlState;
  private pit: PitStopState;
  private limits: TrackLimitsState = createTrackLimitsState();
  private penalties: PenaltyRecord[] = [];
  private flag: FlagKind = "green";
  private standings: StandingRow[] = [];
  private field: FieldCar[] = [];
  private lastDrive: DriveInput = emptyDriveInput();
  private readonly audio = new AudioController();
  private readonly replay = new ReplayRecorder();
  private playback: ReplayPlaybackState = createPlaybackState("player");
  private replayReturn: ScreenId = "results";
  private penaltySeq = 0;
  private wetSample = 0;
  private readonly records = new RecordBook(createBrowserStore());
  private readonly setupBook = new SetupBook(createBrowserStore());
  private readonly ghostBook = new GhostBook(createBrowserStore());
  private readonly championshipStore = new ChampionshipStore(createBrowserStore());
  private readonly lapReplay = new InputReplayRecorder();
  private lastLapReplay: InputReplay | null = null;
  private activeGhost: GhostLap | null = null;
  private inputPlayer: InputReplayPlayer | null = null;
  private viewer: ReplayViewerState = createReplayViewerState(0);
  private replayVerified: boolean | null = null;
  private orbitDrag: { x: number; y: number } | null = null;
  private activeChampionship: ChampionshipState | null = this.championshipStore.load();
  private championshipRoundApplied = false;
  private championshipSession = false;
  private lastRecordResult: RecordSubmitResult | null = null;
  private lastSubmittedLapTimeS: number | null = null;

  constructor(canvas: HTMLCanvasElement, hudHost: HTMLElement, touchHost: HTMLElement, uiHost: HTMLElement) {
    this.input = new InputManager(touchHost);
    this.selection = this.withLoadedSetup(this.selection);
    this.track = loadTrack(this.selection.trackId);
    this.params = this.tunedParams(this.selection);
    this.pitLane = synthesizePitLane(this.track);
    this.renderer = new RaceRenderer(canvas, this.track, this.params.visualId);
    this.hud = new Hud(hudHost, {
      onReset: () => this.input.requestReset(),
      onCamera: () => this.input.requestCamera(),
      onPause: () => this.input.requestPause(),
      onErs: () => this.input.requestErs(),
      onHeadlights: () => this.input.requestHeadlights(),
      onMfd: () => this.input.requestMfd(),
      onPit: () => this.openPitOverlay(),
      onPitLimiter: () => this.input.requestPitLimiter(),
      onToggleAbs: () => this.toggleAssist("abs"),
      onToggleTc: () => this.toggleAssist("tc"),
      onToggleEsp: () => this.toggleAssist("esp"),
      onToggleSteerAssist: () => this.toggleAssist("steer"),
      onToggleBrakeAssist: () => this.toggleAssist("brake"),
      onToggleGearbox: () => this.toggleAssist("gearbox"),
      onToggleRacingLine: () => this.toggleRacingLine(),
      onToggleGhost: () => this.toggleGhost(),
    });
    this.hud.setVisible(false);
    this.shell = new UiShell(uiHost, this.selection, {
      onQuickRace: () => {
        void this.startRace(this.selection);
      },
      onOpenGarage: () => this.setScreen("garage"),
      onOpenSetup: () => this.setScreen("setup"),
      onOpenSettings: () => this.setScreen("settings"),
      onOpenTimeTrial: () => {
        this.selection = { ...this.selection, sessionMode: "time_trial" };
        this.shell.selection = { ...this.selection, assists: { ...this.selection.assists } };
        this.setScreen("setup");
      },
      onOpenChampionship: () => {
        this.activeChampionship = this.championshipStore.load();
        this.shell.showChampionship(this.activeChampionship);
        this.screen = "championship";
        this.hud.setVisible(false);
      },
      onStartChampionship: (preset, customTrackIds) => {
        void this.startChampionship(preset, customTrackIds);
      },
      onResumeChampionship: () => {
        void this.resumeChampionship();
      },
      onContinueChampionship: () => {
        void this.resumeChampionship();
      },
      onResetChampionship: () => {
        this.championshipStore.clear();
        this.activeChampionship = null;
        this.shell.showChampionship(null);
      },
      onResetRecords: () => {
        this.records.resetAll();
        this.shell.showChampionship(this.championshipStore.load());
      },
      onStartRace: (selection) => {
        void this.startRace(selection);
      },
      onResume: () => this.resumeRace(),
      onRestart: () => {
        void this.startRace(this.selection);
      },
      onQuitMenu: () => this.quitToMenu(),
      onBackGarage: () => this.setScreen("garage"),
      onRaceAgain: () => {
        void this.startRace(this.selection);
      },
      onSelectionChange: (selection) => {
        this.selection = this.withLoadedSetup({ ...selection, assists: { ...selection.assists } });
        this.shell.selection = { ...this.selection, assists: { ...this.selection.assists } };
      },
      onSettingsChange: (settings) => this.applySettings(settings),
      onAssistsChange: (selection) => {
        this.selection = { ...selection, assists: { ...selection.assists } };
      },
      onConfirmPit: (request) => this.confirmPit(request),
      onOpenReplay: () => this.openReplay(),
      onExportCsv: () => this.exportCsv(),
      onEndSession: () => this.finishSession(),
      onReplayPlayPause: () => {
        this.playback = { ...this.playback, playing: !this.playback.playing };
        this.viewer = toggleReplayPlaying(this.viewer);
        this.refreshReplayUi();
      },
      onReplayScrub: (timeS) => {
        this.playback = { ...this.playback, timeS, playing: false };
        this.viewer = scrubReplay(this.viewer, timeS);
        this.inputPlayer?.seekTime(timeS);
        this.refreshReplayUi();
      },
      onReplaySpeed: (speed) => {
        this.playback = { ...this.playback, speed };
        this.viewer = setReplaySpeed(this.viewer, speed);
        this.refreshReplayUi();
      },
      onReplayCamera: (mode) => {
        const view = mode === "tv" || mode === "cockpit" || mode === "orbit" || mode === "chase" ? mode : "chase";
        this.viewer = setReplayCamera(this.viewer, view);
        this.renderer.setCameraMode(cameraModeForReplay(this.viewer.camera));
        this.refreshReplayUi();
      },
      onSetupChange: (setup) => this.applySetup(setup),
      onToggleGhost: () => this.toggleGhost(),
      onReplayFocus: (carId) => {
        this.playback = { ...this.playback, focusCarId: carId };
        this.refreshReplayUi();
      },
      onExitReplay: () => this.exitReplay(),
    });
    this.env = this.makeEnvironment();
    this.realroad = createRealRoadState(this.track.lengthM, this.selection.weather);
    this.vehicle = createVehicleState(this.track, this.params, {
      compound: this.selection.compound,
      waterDepthMm: this.env.waterHintMm,
    });
    this.previous = { ...this.vehicle, tires: { ...this.vehicle.tires } };
    this.race = createRaceState();
    this.session = createSessionControl({
      mode: this.selection.sessionMode,
      startType: this.selection.startType,
      raceLaps: this.selection.raceLaps,
    });
    this.pit = createPitStopState(this.params, this.selection.compound, this.selection.autoPitLimiter);
    this.input.setDrivingEnabled(false);
    this.input.setTouchVisible(false);
    this.setScreen("menu");
    this.bindAudioUnlock();
    this.bindOrbitPointer(canvas);
    void this.maybeShotPreview();
  }

  /** `?shot=<trackId>` frames the steepest stored grade/banking for a still view. */
  private async maybeShotPreview(): Promise<void> {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const shot = params.get("shot");
    if (!shot || !isTrackId(shot)) return;
    try {
      await preloadPackTrack(shot);
      const tod = params.get("tod");
      const weather = params.get("weather");
      const stationArg = params.get("s");
      const chaseShot = params.get("camera") === "chase";
      this.selection = {
        ...this.selection,
        trackId: shot,
        sessionMode: "time_trial",
        aiCount: 0,
        racingLine: false,
        weather: weather && isWeatherPreset(weather) ? weather : "clear",
        timeOfDay: tod && isTimeOfDayPreset(tod) ? tod : this.selection.timeOfDay,
        timeScale: 0,
      };
      this.applySelection(this.selection);
      this.renderer.setQuality("high");
      let index = steepestStationIndex(this.track);
      if (stationArg && stationArg !== "steep") {
        const fraction = Number(stationArg);
        if (Number.isFinite(fraction)) {
          const sM = fraction <= 1 ? fraction * this.track.lengthM : fraction;
          index = stationIndex(this.track, Math.min(this.track.lengthM - 1e-3, Math.max(0, sM)));
        }
      }
      const sample = this.track.samples[index];
      const headingRad = Math.atan2(sample.tangent.y, sample.tangent.x);
      this.vehicle = createVehicleState(this.track, this.params, {
        compound: this.selection.compound,
        pose: {
          xM: sample.position.x,
          yM: sample.position.y,
          headingRad,
        },
      });
      const speed = chaseShot ? 34 : 0;
      this.vehicle = {
        ...this.vehicle,
        uMs: speed,
        vxMs: speed * Math.cos(headingRad),
        vzMs: -speed * Math.sin(headingRad),
      };
      this.previous = { ...this.vehicle, tires: { ...this.vehicle.tires } };
      if (chaseShot) {
        this.renderer.settleChase(this.vehicle);
        this.renderer.armStill();
      } else {
        this.renderer.holdSurveyView();
      }
      this.paused = true;
      this.setScreen("race");
      this.hud.setVisible(false);
      this.input.setDrivingEnabled(false);
      this.input.setTouchVisible(false);
      this.renderer.resize();
    } catch (error) {
      console.error(error);
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    requestAnimationFrame(this.frame);
  }

  private bindAudioUnlock(): void {
    const unlock = () => {
      void this.audio.unlock();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
  }

  private applySettings(settings: SettingsState): void {
    this.renderer.setQuality(settings.quality);
    this.input.gamepad.calibration.steerDeadzone01 = settings.gamepadDeadzone;
    this.input.gamepad.calibration.steerSensitivityExp = settings.gamepadSensitivity;
    this.audio.setVolumes({
      master: settings.masterVolume,
      engine: settings.engineVolume,
      sfx: settings.sfxVolume,
      muted: settings.muted,
    });
  }

  private makeEnvironment(): EnvironmentState {
    return createEnvironmentState({
      weather: this.selection.weather,
      timeOfDayH: TIME_OF_DAY_HOURS[this.selection.timeOfDay],
      timeScale: this.selection.timeScale,
      dynamicWeather: this.selection.dynamicWeather,
    });
  }

  private applySelection(selection: SessionSelection): void {
    this.selection = this.withLoadedSetup({
      ...selection,
      assists: { ...selection.assists },
      aiCount: selection.sessionMode === "time_trial" ? 0 : Math.max(0, Math.min(15, Math.round(selection.aiCount))),
    });
    this.track = loadTrack(this.selection.trackId);
    this.params = this.tunedParams(this.selection);
    this.pitLane = synthesizePitLane(this.track);
    this.renderer.setTrack(this.track);
    this.renderer.setRacingLineVisible(this.selection.racingLine);
    this.renderer.setCar(this.params.visualId);
    this.reset();
  }

  private pickAiCars(): VehicleParams[] {
    const roster = listVehiclePresets();
    const count = this.selection.aiCount;
    const picked: VehicleParams[] = [];
    for (let i = 0; i < count; i += 1) {
      if (this.selection.aiClassMix) {
        picked.push(roster[i % roster.length]);
      } else {
        picked.push(this.params);
      }
    }
    return picked;
  }

  private reset(): void {
    this.env = this.makeEnvironment();
    this.realroad = createRealRoadState(this.track.lengthM, this.selection.weather);
    const openStage = this.track.closed === false;
    const playerSlot = openStage ? this.selection.aiCount : 0;
    const pose = gridPose(this.track, playerSlot);
    this.vehicle = createVehicleState(this.track, this.params, {
      compound: this.selection.compound,
      waterDepthMm: this.env.waterHintMm,
      pose,
    });
    this.previous = { ...this.vehicle, tires: { ...this.vehicle.tires } };
    this.race = createRaceState();
    this.clock.reset();
    this.headlightsManual = null;
    this.paused = false;
    this.session = createSessionControl({
      mode: this.selection.sessionMode,
      startType: this.selection.startType,
      raceLaps: openStage ? 1 : this.selection.raceLaps,
      qualifyingTimeS: openStage
        ? Math.max(240, Math.ceil(this.track.lengthM / 5))
        : this.selection.sessionMode === "practice" ? 240 : 180,
    });
    this.pit = createPitStopState(this.params, this.selection.compound, this.selection.autoPitLimiter);
    this.limits = createTrackLimitsState();
    this.penalties = [];
    this.flag = "green";
    this.replay.reset();
    this.lastLapReplay = null;
    this.inputPlayer = null;
    this.beginLapReplay();
    this.activeGhost = this.ghostBook.get(this.track.id, this.params.id);
    this.penaltySeq = 0;
    const aiCars = this.pickAiCars();
    this.renderer.setOpponents(aiCars.map((car) => car.visualId));
    this.field = aiCars.map((params, index) => {
      const slot = gridPose(this.track, openStage ? aiCars.length - 1 - index : index + 1);
      const vehicle = createVehicleState(this.track, params, {
        compound: this.selection.compound,
        pose: slot,
      });
      const ai: AiDriverState = {
        id: `ai-${index + 1}`,
        name: AI_NAMES[index % AI_NAMES.length],
        carId: params.id,
        classId: params.uiClass,
        difficulty: this.selection.aiDifficulty as AiDifficulty,
        vehicle,
        targetLateralM: 0,
        pitRequested: false,
        inPit: false,
        finished: false,
      };
      return {
        id: ai.id,
        name: ai.name,
        params,
        vehicle,
        previous: { ...vehicle, tires: { ...vehicle.tires } },
        race: createRaceState(),
        ai,
        finished: false,
      };
    });
    this.refreshStandings();
  }

  private setScreen(screen: ScreenId): void {
    this.screen = screen;
    this.hud.setVisible(screen === "race");
    this.input.setDrivingEnabled(screen === "race" && !this.paused);
    this.input.setTouchVisible(screen === "race");
    this.shell.setScreen(screen);
  }

  private async startRace(selection: SessionSelection): Promise<void> {
    await preloadPackTrack(selection.trackId);
    this.applySelection(selection);
    this.lastRecordResult = null;
    this.lastSubmittedLapTimeS = null;
    this.championshipRoundApplied = false;
    this.championshipSession = false;
    this.setScreen("race");
    this.paused = false;
    this.input.setDrivingEnabled(true);
    void this.audio.unlock();
  }

  private async startChampionship(preset: ChampionshipPresetId, customTrackIds: TrackId[]): Promise<void> {
    try {
      const created = createChampionship({
        preset,
        carId: this.selection.carId,
        classId: getVehiclePreset(this.selection.carId).uiClass,
        aiCount: this.selection.aiCount > 0 ? this.selection.aiCount : 5,
        aiDifficulty: this.selection.aiDifficulty,
        customTrackIds,
      });
      this.championshipStore.save(created);
      this.activeChampionship = created;
      await this.startChampionshipRound(created);
    } catch (error) {
      this.shell.showChampionship(this.championshipStore.load());
      this.screen = "championship";
      console.error(error);
    }
  }

  private async resumeChampionship(): Promise<void> {
    let state = this.championshipStore.load();
    if (!state) {
      this.shell.showChampionship(null);
      this.screen = "championship";
      return;
    }
    const current = state.rounds[state.currentRoundIndex];
    if (current?.status === "complete" && state.status !== "complete") {
      state = nextRound(state);
      this.championshipStore.save(state);
    }
    this.activeChampionship = state;
    if (state.status === "complete") {
      this.shell.showChampionship(state);
      this.screen = "championship";
      return;
    }
    await this.startChampionshipRound(state);
  }

  private async startChampionshipRound(state: ChampionshipState): Promise<void> {
    const round = state.rounds[state.currentRoundIndex];
    if (!round) return;
    await this.startRace({
      ...this.selection,
      trackId: round.trackId as TrackId,
      carId: state.carId,
      sessionMode: "race",
      raceLaps: round.laps,
      aiCount: state.aiCount,
      aiDifficulty: state.aiDifficulty as SessionSelection["aiDifficulty"],
      aiClassMix: false,
    });
    this.championshipSession = true;
  }

  private resumeRace(): void {
    this.paused = false;
    this.setScreen("race");
  }

  private quitToMenu(): void {
    this.audio.teardown();
    this.bindAudioUnlock();
    this.setScreen("menu");
  }

  private openPitOverlay(): void {
    if (this.screen !== "race") return;
    this.paused = true;
    this.shell.showPit(this.pit.request);
    this.screen = "pit";
    this.input.setDrivingEnabled(false);
  }

  private confirmPit(request: PitRequest): void {
    this.pit = { ...this.pit, request: { ...request } };
    this.resumeRace();
  }

  private headlightsOn(): boolean {
    if (this.headlightsManual != null) return this.headlightsManual;
    return headlightsShouldAutoOn(this.env.timeOfDayH, this.env.weather, this.env.rainIntensity01);
  }

  private assists(): AssistConfig {
    return this.selection.assists ?? DEFAULT_ASSISTS;
  }

  private toggleAssist(kind: "abs" | "tc" | "esp" | "steer" | "brake" | "gearbox"): void {
    const assists = { ...this.selection.assists };
    if (kind === "abs") assists.abs = assists.abs === "off" ? "low" : "off";
    if (kind === "tc") assists.tc = assists.tc > 0 ? 0 : 2;
    if (kind === "esp") {
      assists.esp = !assists.esp;
      assists.stability01 = assists.esp ? 0.25 : 0;
    }
    if (kind === "steer") assists.steeringAssist = !assists.steeringAssist;
    if (kind === "brake") assists.brakingAssist = !assists.brakingAssist;
    if (kind === "gearbox") assists.gearbox = assists.gearbox === "auto" ? "manual" : "auto";
    this.selection = { ...this.selection, assists };
  }

  private toggleRacingLine(): void {
    this.selection = { ...this.selection, racingLine: !this.selection.racingLine };
    this.renderer.setRacingLineVisible(this.selection.racingLine);
  }

  private refreshStandings(): void {
    const playerQuery = queryTrack(this.track, { x: this.vehicle.xM, y: this.vehicle.yM });
    const cars = [
      {
        id: "player",
        name: "Player",
        classId: this.params.uiClass,
        isPlayer: true,
        finishedLaps: this.race.finishedLaps,
        sM: playerQuery.s,
        totalTimeS: this.session.sessionTimeS,
        bestLapTimeS: this.race.bestLapTimeS,
        lastLapTimeS: this.race.lastLapTimeS,
        finished: this.session.phase === "finished" || this.race.finishedLaps >= (this.track.closed === false ? 1 : this.selection.raceLaps),
        penaltyTimeS: totalTimePenaltyS(this.penalties),
      },
      ...this.field.map((car) => {
        const q = queryTrack(this.track, { x: car.vehicle.xM, y: car.vehicle.yM });
        return {
          id: car.id,
          name: car.name,
          classId: car.params.uiClass,
          isPlayer: false,
          finishedLaps: car.race.finishedLaps,
          sM: q.s,
          totalTimeS: this.session.sessionTimeS,
          bestLapTimeS: car.race.bestLapTimeS,
          lastLapTimeS: car.race.lastLapTimeS,
          finished: car.finished,
          penaltyTimeS: 0,
        };
      }),
    ];
    if (this.selection.sessionMode === "qualifying") {
      cars.sort((a, b) => (a.bestLapTimeS ?? 1e9) - (b.bestLapTimeS ?? 1e9));
    }
    this.standings = computeStandings(cars, this.track.lengthM);
    const others = this.field.map((car) => {
      const q = queryTrack(this.track, { x: car.vehicle.xM, y: car.vehicle.yM });
      return {
        id: car.id,
        classRank: CLASS_RANK[car.params.uiClass],
        sM: q.s,
        speedMS: Math.hypot(car.vehicle.uMs, car.vehicle.vMs),
        finished: car.finished,
        lap: car.race.lap,
      };
    });
    this.flag = evaluatePlayerFlag({
      player: {
        id: "player",
        classRank: CLASS_RANK[this.params.uiClass],
        sM: playerQuery.s,
        speedMS: Math.hypot(this.vehicle.uMs, this.vehicle.vMs),
        finished: this.session.phase === "finished",
        lap: this.race.lap,
      },
      others,
      trackLengthM: this.track.lengthM,
      sessionFinished: this.session.phase === "finished",
      raceLaps: this.selection.raceLaps,
      sessionMode: this.selection.sessionMode,
    });
  }

  private submitTimeTrialRecord(): RecordSubmitResult | null {
    if (this.selection.sessionMode !== "time_trial") return this.lastRecordResult;
    const openStage = this.track.closed === false;
    if (this.lastRecordResult && this.session.phase === "finished") return this.lastRecordResult;
    const timeS = openStage ? this.race.lastLapTimeS ?? this.race.bestLapTimeS : this.race.lastLapTimeS ?? this.race.bestLapTimeS;
    if (timeS == null || timeS === this.lastSubmittedLapTimeS) return this.lastRecordResult;
    const sectors = {
      sector1S: this.race.lastSectorTimesS[0] ?? this.race.bestSectorTimesS[0],
      sector2S: this.race.lastSectorTimesS[1] ?? this.race.bestSectorTimesS[1],
      sector3S: this.race.lastSectorTimesS[2] ?? this.race.bestSectorTimesS[2],
    };
    this.lastRecordResult = this.records.submitAttempt({
      trackId: this.track.id,
      carId: this.params.id,
      classId: this.params.uiClass,
      kind: openStage ? "rally" : "circuit",
      timeS,
      sectors,
      valid: true,
      recordedAtMs: Date.now(),
    });
    this.lastSubmittedLapTimeS = timeS;
    return this.lastRecordResult;
  }

  private timeTrialNote(): string | undefined {
    if (this.selection.sessionMode !== "time_trial") return undefined;
    const pb = this.records.getPersonalBest(this.track.id, this.params.id);
    const pbText = pb ? `PB ${formatLapTime(pb.bestTimeS)}` : "PB --:--.---";
    if (this.lastRecordResult?.notification) return `${this.lastRecordResult.notification} · ${pbText}`;
    const lastDelta = liveDeltaS(this.race.lastLapTimeS ?? Number.NaN, pb?.bestTimeS ?? null);
    if (lastDelta === null) return pbText;
    return `${pbText} · Δ ${formatDeltaS(lastDelta)}`;
  }

  private applyChampionshipIfNeeded(): ChampionshipState | null {
    if (!this.activeChampionship || this.championshipRoundApplied) return this.activeChampionship;
    if (!this.championshipSession || this.selection.sessionMode !== "race") return this.activeChampionship;
    const round = this.activeChampionship.rounds[this.activeChampionship.currentRoundIndex];
    if (!round || round.trackId !== this.track.id || round.status === "complete") return this.activeChampionship;
    const requiredLaps = this.track.closed === false ? 1 : round.laps;
    if (this.race.finishedLaps < requiredLaps) return this.activeChampionship;
    const results = this.standings.map((row) => ({
      entrantId: row.isPlayer ? "player" : row.id,
      position: row.position,
    }));
    const scored = applyRoundResults(this.activeChampionship, results);
    this.championshipStore.save(scored);
    this.activeChampionship = scored;
    this.championshipRoundApplied = true;
    return scored;
  }

  private finishSession(): void {
    this.session = { ...this.session, phase: "finished", holdCars: true };
    this.flag = "checkered";
    this.refreshStandings();
    const record = this.submitTimeTrialRecord();
    const scoredChampionship = this.selection.sessionMode === "race" ? this.applyChampionshipIfNeeded() : this.activeChampionship;
    const showChampionship = Boolean(this.championshipRoundApplied && scoredChampionship);
    if (!this.lastLapReplay && this.lapReplay.ticks.length > 0) this.finishLapReplay();
    this.shell.showResults({
      trackName: this.track.name,
      carName: this.params.displayName,
      rows: this.standings,
      playerBestLapS: this.race.bestLapTimeS,
      recordNotification: record?.notification ?? null,
      deltaToPbS: record?.deltaToPbS ?? null,
      personalBestS: record?.personalBest?.bestTimeS ?? this.records.getPersonalBest(this.track.id, this.params.id)?.bestTimeS ?? null,
      leaderboard: record?.leaderboard ?? this.records.getLeaderboard(this.track.id, { carId: this.params.id }),
      championship: showChampionship && scoredChampionship
        ? { name: scoredChampionship.name, complete: scoredChampionship.status === "complete", standings: scoredChampionship.standings }
        : null,
    });
    this.screen = "results";
    this.hud.setVisible(false);
    this.input.setDrivingEnabled(false);
    this.input.setTouchVisible(false);
  }

  private exportCsv(): void {
    downloadCsv("diao-motorsport-telemetry.csv", formatTelemetryCsv(this.replay.telemetrySamples()));
  }

  private openReplay(): void {
    this.replayReturn = this.screen === "results" ? "results" : "race";
    this.playback = createPlaybackState("player");
    if (!this.lastLapReplay && this.lapReplay.ticks.length > 8) {
      const partial = this.lapReplay.finish(this.lapReplay.ticks.length / 120, this.vehicle);
      if (partial) {
        const verified = verifyInputReplay(partial);
        this.lastLapReplay = {
          ...partial,
          checksum: verified.simulated.checksum,
          parity: verified.simulated.parity,
          lapTimeS: verified.simulated.lapTimeS,
          distanceM: verified.simulated.distanceM,
        };
      }
    }
    if (this.lastLapReplay) {
      this.inputPlayer = new InputReplayPlayer(this.lastLapReplay);
      this.viewer = createReplayViewerState(this.inputPlayer.durationS, "tv");
      this.replayVerified = verifyInputReplay(this.lastLapReplay).ok;
      this.renderer.setCameraMode("tv");
    } else {
      this.inputPlayer = null;
      this.viewer = createReplayViewerState(replayDurationS(this.replay.frames), "chase");
      this.replayVerified = null;
    }
    this.screen = "replay";
    this.hud.setVisible(false);
    this.input.setDrivingEnabled(false);
    this.refreshReplayUi();
  }

  private refreshReplayUi(): void {
    const durationS = this.inputPlayer ? this.inputPlayer.durationS : replayDurationS(this.replay.frames);
    const tick = this.inputPlayer?.currentTick();
    const vehicle = this.inputPlayer?.vehicle;
    this.shell.showReplay({
      playing: this.inputPlayer ? this.viewer.playing : this.playback.playing,
      timeS: this.inputPlayer ? this.viewer.timeS : this.playback.timeS,
      durationS,
      speed: this.viewer.speed,
      camera: this.viewer.camera,
      focusCarId: this.playback.focusCarId,
      cars: [{ id: "player", name: "Player" }, ...this.field.map((car) => ({ id: car.id, name: car.name }))],
      telemetry: vehicle
        ? {
            speedKmh: Math.hypot(vehicle.uMs, vehicle.vMs) * 3.6,
            rpm: vehicle.rpm,
            gear: vehicle.gear,
            throttle: tick?.throttle ?? 0,
            brake: tick?.brake ?? 0,
          }
        : null,
      checksum: this.lastLapReplay?.checksum ?? null,
      verified: this.replayVerified,
    });
  }

  private exitReplay(): void {
    if (this.replayReturn === "results") {
      this.finishSession();
      return;
    }
    this.paused = true;
    this.shell.showPause();
    this.screen = "race";
  }

  private telemetryNow(): TelemetrySample {
    const query = queryTrack(this.track, { x: this.vehicle.xM, y: this.vehicle.yM });
    const readout = getVehicleReadout(this.vehicle, this.params);
    return {
      timestampS: this.session.sessionTimeS,
      lap: this.race.lap,
      trackProgressM: this.race.finishedLaps * this.track.lengthM + query.s,
      speedKmh: readout.speedKmh,
      throttle: this.lastDrive.throttle,
      brake: this.lastDrive.brake,
      steer: this.lastDrive.steer,
      gear: readout.gear,
      rpm: readout.rpm,
      tireTempFlC: readout.tires.fl.tempC,
      tireTempFrC: readout.tires.fr.tempC,
      tireTempRlC: readout.tires.rl.tempC,
      tireTempRrC: readout.tires.rr.tempC,
      tireWearFlPct: readout.tires.fl.wearPct,
      tireWearFrPct: readout.tires.fr.wearPct,
      tireWearRlPct: readout.tires.rl.wearPct,
      tireWearRrPct: readout.tires.rr.wearPct,
      fuelL: readout.fuelL,
      virtualEnergyPct: readout.virtualEnergyPct,
      ersMode: readout.ersMode,
      wetness01: this.wetSample,
      lapValid: this.race.lapValid,
    };
  }

  private recordReplay(dtS: number): void {
    const wet = isWetWeather(this.env.weather, this.env.rainIntensity01);
    const headlightsOn = this.headlightsOn();
    this.replay.maybeRecord(dtS, {
      timeS: this.session.sessionTimeS,
      lap: this.race.lap,
      telemetry: this.telemetryNow(),
      cars: [
        {
          id: "player",
          xM: this.vehicle.xM,
          yM: this.vehicle.yM,
          headingRad: this.vehicle.headingRad,
          speedMS: Math.hypot(this.vehicle.uMs, this.vehicle.vMs),
          steerRad: this.vehicle.steerRad,
          wheelOmegaRadS: this.vehicle.wheelOmegaRadS,
          brake: this.braking,
          headlightsOn,
          rainLightOn: rainLightBlinkOn(this.vehicle.timeS, wet),
        },
        ...this.field.map((car) => ({
          id: car.id,
          xM: car.vehicle.xM,
          yM: car.vehicle.yM,
          headingRad: car.vehicle.headingRad,
          speedMS: Math.hypot(car.vehicle.uMs, car.vehicle.vMs),
          steerRad: car.vehicle.steerRad,
          wheelOmegaRadS: car.vehicle.wheelOmegaRadS,
          brake: false,
          headlightsOn,
          rainLightOn: rainLightBlinkOn(car.vehicle.timeS, wet),
        })),
      ],
    });
  }

  private stepPit(dtS: number): void {
    if (this.track.closed === false) return;
    const pitQuery = queryPitLane(this.track, this.pitLane, { x: this.vehicle.xM, y: this.vehicle.yM });
    if (this.pit.autoLimiter && pitQuery.inEntry) this.pit.limiterActive = true;
    if (!pitQuery.inLane && this.pit.phase !== "servicing" && this.pit.autoLimiter) {
      this.pit.limiterActive = false;
    }
    if (pitQuery.inLane) {
      this.pit.phase = this.pit.phase === "servicing" ? "servicing" : "in_lane";
    } else if (this.pit.phase !== "none" && this.pit.phase !== "servicing") {
      this.pit.phase = "none";
    }
    const speed = Math.hypot(this.vehicle.uMs, this.vehicle.vMs);
    this.pit.speeding = detectPitSpeeding(speed, pitQuery.inSpeedZone, this.pit.limiterActive);
    if (this.pit.speeding && this.selection.sessionMode === "race") {
      const already = this.penalties.some((penalty) => penalty.reason === "pit_speeding" && !penalty.served);
      if (!already) {
        this.penaltySeq += 1;
        this.penalties.push(createPenalty("drive_through", "pit_speeding", this.penaltySeq));
        this.pit.driveThroughPending = true;
      }
    }
    if (this.pit.driveThroughPending && pitQuery.inLane && !pitQuery.boxIndex) {
      // Drive-through is served by traversing the lane under the limiter.
    }
    if (this.pit.driveThroughPending && pitQuery.inExit && this.pit.limiterActive) {
      this.penalties = serveDriveThrough(this.penalties);
      this.pit.driveThroughPending = unservedDriveThrough(this.penalties);
    }

    const stopped = speed < 0.6;
    if (pitQuery.boxIndex === this.pit.assignedBoxIndex && stopped && this.pit.phase !== "servicing" && pitQuery.inLane) {
      this.pit.phase = "servicing";
      this.pit.serviceTotalS = estimateServiceTimeS(this.vehicle, this.params, this.pit.request);
      this.pit.serviceRemainingS = this.pit.serviceTotalS;
    }
    if (this.pit.phase === "servicing") {
      this.vehicle = { ...this.vehicle, uMs: 0, vMs: 0, yawRateRadS: 0 };
      this.pit.serviceRemainingS = Math.max(0, this.pit.serviceRemainingS - dtS);
      if (this.pit.serviceRemainingS <= 0) {
        this.vehicle = applyPitService(this.vehicle, this.params, this.pit.request);
        this.pit.phase = "exiting";
      }
    }
  }

  private separateField(): void {
    const bodies = [
      {
        id: "player",
        xM: this.vehicle.xM,
        yM: this.vehicle.yM,
        halfLengthM: this.params.halfLengthM,
        halfWidthM: this.params.halfWidthM,
      },
      ...this.field.map((car) => ({
        id: car.id,
        xM: car.vehicle.xM,
        yM: car.vehicle.yM,
        halfLengthM: car.params.halfLengthM,
        halfWidthM: car.params.halfWidthM,
      })),
    ];
    const separated = separateCars(bodies);
    const player = separated[0];
    this.vehicle = { ...this.vehicle, xM: player.xM, yM: player.yM };
    this.field = this.field.map((car, index) => ({
      ...car,
      vehicle: { ...car.vehicle, xM: separated[index + 1].xM, yM: separated[index + 1].yM },
    }));
  }

  private frame = (nowMs: number): void => {
    if (!this.running) return;
    const frameDtS = Math.min(0.1, Math.max(0, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.screen === "replay") {
      this.drawReplay(frameDtS);
      requestAnimationFrame(this.frame);
      return;
    }

    const racing = this.screen === "race" && !this.paused;
    this.input.setDrivingEnabled(racing);
    const { drive, actions } = this.input.sample(Math.hypot(this.vehicle.uMs, this.vehicle.vMs));

    if (actions.pause && this.screen === "race") {
      this.paused = true;
      this.input.setDrivingEnabled(false);
      this.hud.setVisible(true);
      this.shell.showPause();
    }
    if (actions.cycleCamera && this.screen === "race") this.renderer.cycleCamera();
    if (actions.cycleMfd && this.screen === "race") this.mfd = cycleMfdPage(this.mfd);
    if (actions.reset && racing) this.reset();
    if (actions.togglePitLimiter && racing) this.pit.limiterActive = !this.pit.limiterActive;
    if (actions.cycleErs && racing && this.params.hybridEnabled) {
      this.vehicle = setVehicleErsMode(this.vehicle, nextErsMode(this.vehicle.ersMode), true);
    }
    if (actions.toggleHeadlights && racing) {
      this.headlightsManual = !this.headlightsOn();
    }
    if (actions.toggleRacingLine && this.screen === "race") this.toggleRacingLine();
    if (actions.toggleAbs && racing) this.toggleAssist("abs");
    if (actions.toggleTc && racing) this.toggleAssist("tc");
    if (actions.toggleEsp && racing) this.toggleAssist("esp");
    if (actions.toggleSteerAssist && racing) this.toggleAssist("steer");
    if (actions.toggleBrakeAssist && racing) this.toggleAssist("brake");
    if (actions.toggleGearbox && racing) this.toggleAssist("gearbox");
    if (drive.shiftUp) this.pendingShiftUp = true;
    if (drive.shiftDown) this.pendingShiftDown = true;

    const driving = racing ? drive : emptyDriveInput();
    this.lastDrive = driving;
    this.braking = driving.brake > 0.05 || driving.handbrake;

    const result = this.clock.consume(racing ? frameDtS : 0, (dtS) => {
      this.previous = this.vehicle;
      const before = { x: this.vehicle.xM, y: this.vehicle.yM };
      this.env = stepEnvironment(this.env, dtS);
      const query = queryTrack(this.track, { x: this.vehicle.xM, y: this.vehicle.yM });
      this.realroad = stepRealRoad(this.realroad, this.env, dtS, query.s, query.onRoad);
      this.session = stepSessionControl(this.session, dtS, this.race.finishedLaps);
      const rawTick = quantizeReplayTick(
        replayTickFromDrive(
          {
            ...driving,
            shiftUp: this.pendingShiftUp,
            shiftDown: this.pendingShiftDown,
          },
          { ersMode: this.vehicle.ersMode, pitLimiter: this.pit.limiterActive },
        ),
      );
      this.pendingShiftUp = false;
      this.pendingShiftDown = false;
      const tickDrive = driveFromReplayTick(rawTick);
      const hold = this.session.holdCars && this.selection.startType === "standing";
      this.vehicle = integrateVehicle(this.vehicle, tickDrive, dtS, this.track, this.params, {
        env: this.env,
        realroad: this.realroad,
        assists: this.assists(),
        pitLimiterActive: this.pit.limiterActive,
        pitSpeedLimitMs: PIT_SPEED_LIMIT_M_S,
        holdOnGrid: hold || this.pit.phase === "servicing",
      });
      if (this.session.holdCars && this.selection.startType === "rolling") {
        this.vehicle = { ...this.vehicle, uMs: Math.max(this.vehicle.uMs, this.session.rollingSpeedMS) };
      }
      const after = queryTrack(this.track, { x: this.vehicle.xM, y: this.vehicle.yM });
      const limitSurface = this.track.closed === false && after.onRoad ? "asphalt" : after.surface;
      const limitStep = stepTrackLimits(this.limits, limitSurface, dtS, this.selection.sessionMode);
      this.limits = limitStep.state;
      if (limitStep.invalidateLap) this.race = { ...this.race, lapValid: false };
      if (limitStep.issued === "time_s" || limitStep.issued === "drive_through" || limitStep.issued === "warning") {
        this.penaltySeq += 1;
        this.penalties.push(createPenalty(limitStep.issued, "track_limits", this.penaltySeq));
        if (limitStep.issued === "drive_through") this.pit.driveThroughPending = true;
      }
      const lapBefore = this.race.finishedLaps;
      this.race = updateRace(this.race, this.track, before, { x: this.vehicle.xM, y: this.vehicle.yM }, dtS);
      if (this.race.finishedLaps > lapBefore) this.limits = resetLapTrackLimits(this.limits);
      this.lapReplay.recordTick(rawTick, this.vehicle, after.s, dtS, before.x, before.y);
      if (this.race.finishedLaps > lapBefore) {
        this.finishLapReplay();
        if (this.selection.sessionMode === "time_trial") this.submitTimeTrialRecord();
      }
      if (this.track.closed === false && this.race.finishedLaps >= 1) {
        this.session = { ...this.session, phase: "finished", holdCars: true };
      }

      const neighbors: AiNeighbor[] = [
        {
          id: "player",
          xM: this.vehicle.xM,
          yM: this.vehicle.yM,
          sM: after.s,
          lateralM: after.lateralM,
          speedMS: Math.hypot(this.vehicle.uMs, this.vehicle.vMs),
          classId: this.params.uiClass,
        },
        ...this.field.map((car) => {
          const q = queryTrack(this.track, { x: car.vehicle.xM, y: car.vehicle.yM });
          return {
            id: car.id,
            xM: car.vehicle.xM,
            yM: car.vehicle.yM,
            sM: q.s,
            lateralM: q.lateralM,
            speedMS: Math.hypot(car.vehicle.uMs, car.vehicle.vMs),
            classId: car.params.uiClass,
          };
        }),
      ];

      this.field = this.field.map((car) => {
        if (!car.ai) return car;
        const prevPos = { x: car.vehicle.xM, y: car.vehicle.yM };
        const stepped = stepAiDriver(car.ai, car.params, {
          track: this.track,
          pit: this.pitLane,
          neighbors,
          hold: this.session.holdCars,
          rollingSpeedMS: this.session.rollingSpeedMS,
          dtS,
          raceLaps: this.track.closed === false ? 1 : this.selection.sessionMode === "race" ? this.selection.raceLaps : 999,
          finishedLaps: car.race.finishedLaps,
        });
        const race = updateRace(
          car.race,
          this.track,
          prevPos,
          { x: stepped.vehicle.xM, y: stepped.vehicle.yM },
          dtS,
        );
        return {
          ...car,
          ai: stepped,
          previous: car.vehicle,
          vehicle: stepped.vehicle,
          race,
          finished: stepped.finished || (this.track.closed === false && race.finishedLaps >= 1) || (this.selection.sessionMode === "race" && race.finishedLaps >= this.selection.raceLaps),
        };
      });
      this.separateField();
      this.stepPit(dtS);
      this.refreshStandings();
      const road = sampleRealRoad(this.realroad, after.s);
      this.wetSample = Math.min(1, road.waterDepthMm / 4.2);
      this.recordReplay(dtS);
    });

    if (this.screen === "race" && this.session.phase === "finished") {
      this.finishSession();
    }

    const visual = interpolateVehicle(this.previous, this.vehicle, result.alpha);
    const wet = isWetWeather(this.env.weather, this.env.rainIntensity01) || this.realroad.waterDepthMm > 0.35;
    const headlightsOn = this.headlightsOn();
    if (this.screen === "menu" || this.screen === "garage") {
      this.showcaseYaw += frameDtS * 0.25;
      this.renderer.drawShowcase(this.showcaseYaw, frameDtS);
    } else if (this.screen === "race" || this.screen === "pit" || this.screen === "results") {
      const opponents: OpponentDraw[] = this.field.map((car) => ({
        id: car.id,
        visualId: car.params.visualId,
        state: interpolateVehicle(car.previous, car.vehicle, result.alpha),
        braking: Math.hypot(car.vehicle.uMs, car.vehicle.vMs) + 0.12 < Math.hypot(car.previous.uMs, car.previous.vMs) || car.vehicle.lastAxMs2 < -1.4,
        headlightsOn,
        rainLightOn: rainLightBlinkOn(car.vehicle.timeS, wet),
      }));
      this.renderer.draw(
        visual,
        frameDtS,
        this.braking,
        {
          headlightsOn,
          rainLightOn: rainLightBlinkOn(this.vehicle.timeS, wet),
          timeOfDayH: this.env.timeOfDayH,
          rainIntensity01: this.env.rainIntensity01,
          wet,
          weather: this.env.weather,
          overcast01: weatherOvercast01(this.env.weather, this.env.rainIntensity01),
          uiClass: this.params.uiClass,
          bottoming01: bottoming01(visual, this.params.suspensionTravelM),
          ghost: this.ghostDrawState(),
        },
        opponents,
      );
    }

    const slip = peakDriveSlip([visual.wheels.fl, visual.wheels.fr, visual.wheels.rl, visual.wheels.rr]);
    this.audio.update(
      {
        rpm: visual.rpm,
        idleRpm: this.params.idleRpm,
        redlineRpm: this.params.redlineRpm,
        throttle: driving.throttle,
        uiClass: this.params.uiClass,
        carId: this.params.id,
        slipRatio: slip.slipRatio,
        slipAngleRad: slip.slipAngleRad,
        rain01: this.env.rainIntensity01,
        speedMS: Math.hypot(visual.uMs, visual.vMs),
        limiterOn: this.pit.limiterActive,
        timeS: visual.timeS,
        lightsLit: this.session.lightsLit,
        lightsOut: this.session.phase === "racing" && this.session.phaseTimeS < 0.4,
        onKerb: visual.surface === "kerb",
        surface: visual.surface,
        ersDeployW: visual.ersDeployW,
      },
      visual.gear,
    );

    if (this.screen === "race") {
      const road = sampleRealRoad(this.realroad, queryTrack(this.track, { x: visual.xM, y: visual.yM }).s);
      const playerRow = this.standings.find((row) => row.isPlayer);
      this.hud.update({
        readout: getVehicleReadout(visual, this.params),
        race: this.race,
        camera: this.renderer.cameraMode,
        budgetExceeded: result.budgetExceeded,
        trackName: this.track.name,
        carName: this.params.displayName,
        drivingSystem: this.params.drivingSystemLabel,
        redlineRpm: this.params.redlineRpm,
        weather: this.env.weather,
        waterDepthMm: road.waterDepthMm,
        rubber01: road.rubber01,
        timeOfDayH: this.env.timeOfDayH,
        headlightsOn,
        steerRad: visual.steerRad,
        hybridEnabled: this.params.hybridEnabled,
        assists: this.selection.assists,
        mfdPage: this.mfd.page,
        mfdVisible: this.mfd.visible,
        gamepadConnected: this.input.gamepadConnected,
        lapTarget: this.track.closed === false ? 1 : this.selection.sessionMode === "race" ? this.selection.raceLaps : this.race.lap,
        flag: this.flag,
        standings: this.standings,
        pit: this.pit,
        session: this.session,
        aiCount: this.field.length,
        playerPosition: playerRow?.position ?? 1,
        timeTrialNote: this.timeTrialNote(),
        ghostEnabled: this.selection.ghostEnabled,
        ghostAvailable: Boolean(this.activeGhost),
        ghostDeltaLabel: this.ghostDeltaLabel(),
        qualityLabel: this.renderer.qualityLabel,
      });
      this.hud.root.dataset.camera = this.renderer.cameraMode;
      this.hud.root.dataset.mfd = String(this.mfd.page);
    }
    requestAnimationFrame(this.frame);
  };

  private drawReplay(frameDtS: number): void {
    if (this.inputPlayer) {
      this.drawInputReplay(frameDtS);
      return;
    }
    const durationS = replayDurationS(this.replay.frames);
    this.playback = stepPlayback(this.playback, frameDtS, durationS);
    const frame = frameAtTime(this.replay.frames, (this.replay.frames[0]?.timeS ?? 0) + this.playback.timeS);
    if (!frame) {
      this.renderer.drawShowcase(this.showcaseYaw, frameDtS);
      return;
    }
    const focus = frame.cars.find((car) => car.id === this.playback.focusCarId) ?? frame.cars[0];
    const playerPose = frame.cars.find((car) => car.id === "player") ?? focus;
    const toState = (pose: typeof focus): VehicleState => ({
      ...this.vehicle,
      xM: pose.xM,
      yM: pose.yM,
      headingRad: pose.headingRad,
      uMs: pose.speedMS,
      vMs: 0,
      steerRad: pose.steerRad,
      wheelOmegaRadS: pose.wheelOmegaRadS,
      timeS: frame.timeS,
    });
    const opponents: OpponentDraw[] = this.field.map((car) => {
      const pose = frame.cars.find((entry) => entry.id === car.id);
      return {
        id: car.id,
        visualId: car.params.visualId,
        state: pose ? toState(pose) : car.vehicle,
        braking: pose?.brake ?? false,
        headlightsOn: pose?.headlightsOn ?? false,
        rainLightOn: pose?.rainLightOn ?? false,
      };
    });
    const cameraState = toState(focus);
    this.renderer.draw(
      toState(playerPose),
      frameDtS,
      playerPose.brake,
      {
        headlightsOn: playerPose.headlightsOn,
        rainLightOn: playerPose.rainLightOn,
        timeOfDayH: this.env.timeOfDayH,
        rainIntensity01: this.env.rainIntensity01,
        wet: this.env.rainIntensity01 > 0.12,
        weather: this.env.weather,
        overcast01: weatherOvercast01(this.env.weather, this.env.rainIntensity01),
        uiClass: this.params.uiClass,
        bottoming01: bottoming01(this.vehicle, this.params.suspensionTravelM),
      },
      opponents,
      cameraState,
    );
    if (this.shell.replay) {
      this.shell.replay.timeS = this.playback.timeS;
      this.shell.replay.playing = this.playback.playing;
    }
  }

  private drawInputReplay(frameDtS: number): void {
    const player = this.inputPlayer;
    if (!player) return;
    this.viewer = stepReplayViewer(this.viewer, frameDtS);
    player.seekTime(this.viewer.timeS);
    const tick = player.currentTick();
    this.renderer.setCameraMode(cameraModeForReplay(this.viewer.camera));
    this.renderer.draw(
      player.vehicle,
      frameDtS,
      (tick?.brake ?? 0) > 0.05,
      {
        headlightsOn: this.headlightsOn(),
        rainLightOn: false,
        timeOfDayH: player.env.timeOfDayH,
        rainIntensity01: player.env.rainIntensity01,
        wet: player.env.rainIntensity01 > 0.12,
        weather: player.env.weather,
        overcast01: weatherOvercast01(player.env.weather, player.env.rainIntensity01),
        uiClass: this.params.uiClass,
        bottoming01: bottoming01(player.vehicle, player.params.suspensionTravelM),
      },
      [],
    );
    if (this.shell.replay) {
      this.shell.replay.timeS = this.viewer.timeS;
      this.shell.replay.playing = this.viewer.playing;
      const tickNow = player.currentTick();
      const telemetry = {
        speedKmh: Math.hypot(player.vehicle.uMs, player.vehicle.vMs) * 3.6,
        rpm: player.vehicle.rpm,
        gear: player.vehicle.gear,
        throttle: tickNow?.throttle ?? 0,
        brake: tickNow?.brake ?? 0,
      };
      this.shell.replay.telemetry = telemetry;
      const timeNote = this.shell.root.querySelector<HTMLElement>("[data-role=replay-time]");
      if (timeNote) timeNote.textContent = `t ${this.viewer.timeS.toFixed(2)} / ${player.durationS.toFixed(2)} s · 120 Hz input replay`;
      const line = this.shell.root.querySelector<HTMLElement>("[data-role=replay-telemetry-line]");
      if (line) line.textContent = `Speed ${telemetry.speedKmh.toFixed(1)} km/h · RPM ${Math.round(telemetry.rpm)} · Gear ${telemetry.gear}`;
      const throttleFill = this.shell.root.querySelector<HTMLElement>("[data-role=replay-throttle]");
      if (throttleFill) throttleFill.style.transform = `scaleX(${Math.max(0, Math.min(1, telemetry.throttle))})`;
      const brakeFill = this.shell.root.querySelector<HTMLElement>("[data-role=replay-brake]");
      if (brakeFill) brakeFill.style.transform = `scaleX(${Math.max(0, Math.min(1, telemetry.brake))})`;
      const playBtn = [...this.shell.root.querySelectorAll("button")].find((btn) => btn.textContent === "Pause" || btn.textContent === "Play");
      if (playBtn) playBtn.textContent = this.viewer.playing ? "Pause" : "Play";
    }
  }

  private withLoadedSetup(selection: SessionSelection): SessionSelection {
    const stored = this.setupBook.get(selection.carId);
    const setup = selection.carSetup && selection.carId === this.selection.carId
      ? clampCarSetup(getVehiclePreset(selection.carId), selection.carSetup)
      : stored;
    return {
      ...selection,
      carSetup: setup,
      compound: setup.compound,
      assists: { ...selection.assists },
    };
  }

  private tunedParams(selection: SessionSelection): VehicleParams {
    const base = getVehiclePreset(selection.carId);
    return applyCarSetup(base, selection.carSetup ?? defaultCarSetup(base, selection.compound));
  }

  private applySetup(setup: ReturnType<typeof clampCarSetup>): void {
    const saved = this.setupBook.set(this.selection.carId, setup);
    this.selection = { ...this.selection, carSetup: saved, compound: saved.compound };
    this.shell.selection = { ...this.selection, assists: { ...this.selection.assists } };
    if (this.screen === "garage" || this.screen === "setup") this.shell.setScreen(this.screen);
  }

  private toggleGhost(): void {
    this.selection = { ...this.selection, ghostEnabled: !this.selection.ghostEnabled };
    this.shell.selection = { ...this.selection, assists: { ...this.selection.assists } };
  }

  private beginLapReplay(): void {
    this.lapReplay.begin(
      makeReplayMetadata({
        trackId: this.track.id,
        carId: this.params.id,
        setup: this.selection.carSetup ?? defaultCarSetup(getVehiclePreset(this.selection.carId), this.selection.compound),
        weather: this.selection.weather,
        timeOfDay: this.selection.timeOfDay,
        compound: this.selection.compound,
        assists: this.assists(),
        startSeed: 1,
        recordedAtMs: Date.now(),
      }),
      {
        vehicle: JSON.parse(JSON.stringify(this.vehicle)),
        env: JSON.parse(JSON.stringify(this.env)),
        realroad: JSON.parse(JSON.stringify(this.realroad)),
      },
    );
  }

  private finishLapReplay(): void {
    const lapTimeS = this.race.lastLapTimeS ?? this.lapReplay.ticks.length / 120;
    const finished = this.lapReplay.finish(lapTimeS, this.vehicle);
    if (finished) {
      const verified = verifyInputReplay(finished);
      this.lastLapReplay = {
        ...finished,
        checksum: verified.simulated.checksum,
        parity: verified.simulated.parity,
        lapTimeS: verified.simulated.lapTimeS,
        distanceM: verified.simulated.distanceM,
      };
      if (this.selection.sessionMode === "time_trial" && this.race.lapValid) {
        this.ghostBook.saveIfBest(this.track.id, this.params.id, this.lastLapReplay.lapTimeS, this.lastLapReplay);
        this.activeGhost = this.ghostBook.get(this.track.id, this.params.id);
      }
    }
    this.beginLapReplay();
  }

  private ghostDrawState(): { visualId: string; state: VehicleState } | null {
    if (!this.selection.ghostEnabled || this.selection.sessionMode !== "time_trial" || !this.activeGhost) return null;
    const pose = sampleGhostPose(this.activeGhost.replay.keyframes, this.race.currentLapTimeS);
    if (!pose) return null;
    const state = createVehicleState(this.track, this.params, {
      compound: this.selection.compound,
      pose: { xM: pose.xM, yM: pose.yM, headingRad: pose.headingRad },
    });
    return {
      visualId: this.params.visualId,
      state: {
        ...state,
        xM: pose.xM,
        yM: pose.yM,
        zM: pose.zM,
        headingRad: pose.headingRad,
        uMs: pose.speedMs,
        steerRad: pose.steerRad,
        wheelOmegaRadS: pose.wheelOmegaRadS,
      },
    };
  }

  private ghostDeltaLabel(): string {
    if (!this.activeGhost) return "—";
    const sM = queryTrack(this.track, { x: this.vehicle.xM, y: this.vehicle.yM }).s;
    return formatGhostDeltaS(liveGhostDeltaS(this.race.currentLapTimeS, sM, this.activeGhost.replay.keyframes));
  }

  private bindOrbitPointer(canvas: HTMLCanvasElement): void {
    canvas.addEventListener("pointerdown", (event) => {
      if (this.screen !== "replay" || this.viewer.camera !== "orbit") return;
      this.orbitDrag = { x: event.clientX, y: event.clientY };
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!this.orbitDrag || this.screen !== "replay") return;
      const dx = event.clientX - this.orbitDrag.x;
      const dy = event.clientY - this.orbitDrag.y;
      this.orbitDrag = { x: event.clientX, y: event.clientY };
      this.renderer.cameras.nudgeOrbit(dx * 0.008, dy * 0.006);
    });
    canvas.addEventListener("pointerup", () => {
      this.orbitDrag = null;
    });
    canvas.addEventListener("wheel", (event) => {
      if (this.screen !== "replay" || this.viewer.camera !== "orbit") return;
      this.renderer.cameras.nudgeOrbit(0, 0, event.deltaY * 0.01);
    }, { passive: true });
  }
}

function bottoming01(state: VehicleState, travelM: number): number {
  const travel = Math.max(0.01, travelM);
  const peak = Math.max(
    state.wheels.fl.compressionM,
    state.wheels.fr.compressionM,
    state.wheels.rl.compressionM,
    state.wheels.rr.compressionM,
  );
  return Math.min(1, Math.max(0, peak / travel));
}

export type { CameraMode };
