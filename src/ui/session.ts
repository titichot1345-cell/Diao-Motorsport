import type { TrackId } from "../track/catalog";
import type { SelectableCarId } from "../physics/params";
import type { TimeOfDayPreset, WeatherPreset } from "../physics/environment";
import type { TireCompound } from "../physics/tires";
import { DEFAULT_ASSISTS, type AssistConfig } from "../physics/assists";
import type { CarSetup } from "../physics/setup";
import { assistsForDifficulty, type PlayerDifficultyLevel } from "../physics/playerDifficulty";
import type { AiDifficulty } from "../ai/difficulty";
import type { SessionMode, StartType } from "../race/sessionControl";

export type ScreenId = "menu" | "garage" | "setup" | "race" | "pit" | "settings" | "results" | "replay" | "championship";

export interface SessionSelection {
  trackId: TrackId;
  carId: SelectableCarId;
  weather: WeatherPreset;
  timeOfDay: TimeOfDayPreset;
  timeScale: number;
  compound: TireCompound;
  dynamicWeather: boolean;
  assists: AssistConfig;
  raceLaps: number;
  sessionMode: SessionMode;
  startType: StartType;
  aiCount: number;
  aiDifficulty: AiDifficulty;
  aiClassMix: boolean;
  autoPitLimiter: boolean;
  playerDifficulty: PlayerDifficultyLevel;
  racingLine: boolean;
  ghostEnabled: boolean;
  carSetup: CarSetup | null;
}

export interface SettingsState {
  language: "th" | "en";
  quality: "auto" | "low" | "medium" | "high";
  gamepadDeadzone: number;
  gamepadSensitivity: number;
  hudScale: number;
  masterVolume: number;
  engineVolume: number;
  sfxVolume: number;
  muted: boolean;
}

export const DEFAULT_SETTINGS: SettingsState = {
  language: "th",
  quality: "high",
  gamepadDeadzone: 0.05,
  gamepadSensitivity: 1.3,
  hudScale: 1,
  masterVolume: 0.8,
  engineVolume: 0.75,
  sfxVolume: 0.7,
  muted: false,
};

export function defaultAssists(): AssistConfig {
  return { ...DEFAULT_ASSISTS };
}

export function defaultSessionSelection(trackId: TrackId, carId: SelectableCarId): SessionSelection {
  return {
    trackId,
    carId,
    weather: "clear",
    timeOfDay: "day",
    timeScale: 30,
    compound: "slick",
    dynamicWeather: false,
    raceLaps: 3,
    sessionMode: "race",
    startType: "standing",
    aiCount: 5,
    aiDifficulty: "medium",
    aiClassMix: true,
    autoPitLimiter: true,
    playerDifficulty: 3,
    racingLine: true,
    ghostEnabled: true,
    carSetup: null,
    assists: assistsForDifficulty(3),
  };
}
