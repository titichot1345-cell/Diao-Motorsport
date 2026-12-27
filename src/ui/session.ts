import type { TrackId } from "../track/catalog";
import type { SelectableCarId } from "../physics/params";
import type { TimeOfDayPreset, WeatherPreset } from "../physics/environment";
import type { TireCompound } from "../physics/tires";
import { DEFAULT_ASSISTS, type AssistConfig } from "../physics/assists";

export type ScreenId = "menu" | "garage" | "setup" | "race" | "pit" | "settings" | "results";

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
}

export interface SettingsState {
  language: "th" | "en";
  quality: "low" | "auto" | "high";
  gamepadDeadzone: number;
  gamepadSensitivity: number;
  hudScale: number;
}

export const DEFAULT_SETTINGS: SettingsState = {
  language: "th",
  quality: "high",
  gamepadDeadzone: 0.05,
  gamepadSensitivity: 1.3,
  hudScale: 1,
};

export function defaultAssists(): AssistConfig {
  return { ...DEFAULT_ASSISTS };
}
