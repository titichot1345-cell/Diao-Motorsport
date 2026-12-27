/**
 * Five player difficulty levels. Defaults only — every assist remains overridable.
 */

import type { AssistConfig } from "./assists";

export type PlayerDifficultyLevel = 1 | 2 | 3 | 4 | 5;

export const PLAYER_DIFFICULTY_LEVELS: readonly PlayerDifficultyLevel[] = [1, 2, 3, 4, 5];

export const PLAYER_DIFFICULTY_LABELS: Record<PlayerDifficultyLevel, string> = {
  1: "1 · Novice",
  2: "2 · Amateur",
  3: "3 · Club",
  4: "4 · Expert",
  5: "5 · Master / Simulation",
};

export interface PlayerDifficultyProfile {
  level: PlayerDifficultyLevel;
  assists: AssistConfig;
  handlingForgiveness01: number;
  steerAssist01: number;
  brakeAssist01: number;
}

export const PLAYER_DIFFICULTY_PROFILES: Record<PlayerDifficultyLevel, PlayerDifficultyProfile> = {
  1: {
    level: 1,
    assists: {
      abs: "high",
      tc: 5,
      gearbox: "auto",
      stability01: 0.7,
      steeringAssist: true,
      brakingAssist: true,
      esp: true,
    },
    handlingForgiveness01: 0.35,
    steerAssist01: 0.55,
    brakeAssist01: 0.5,
  },
  2: {
    level: 2,
    assists: {
      abs: "high",
      tc: 4,
      gearbox: "auto",
      stability01: 0.5,
      steeringAssist: true,
      brakingAssist: true,
      esp: true,
    },
    handlingForgiveness01: 0.22,
    steerAssist01: 0.35,
    brakeAssist01: 0.32,
  },
  3: {
    level: 3,
    assists: {
      abs: "low",
      tc: 2,
      gearbox: "auto",
      stability01: 0.25,
      steeringAssist: false,
      brakingAssist: false,
      esp: true,
    },
    handlingForgiveness01: 0.1,
    steerAssist01: 0.12,
    brakeAssist01: 0.1,
  },
  4: {
    level: 4,
    assists: {
      abs: "low",
      tc: 1,
      gearbox: "manual",
      stability01: 0.08,
      steeringAssist: false,
      brakingAssist: false,
      esp: false,
    },
    handlingForgiveness01: 0.04,
    steerAssist01: 0,
    brakeAssist01: 0,
  },
  5: {
    level: 5,
    assists: {
      abs: "off",
      tc: 0,
      gearbox: "manual",
      stability01: 0,
      steeringAssist: false,
      brakingAssist: false,
      esp: false,
    },
    handlingForgiveness01: 0,
    steerAssist01: 0,
    brakeAssist01: 0,
  },
};

export function isPlayerDifficultyLevel(value: number): value is PlayerDifficultyLevel {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

export function assistsForDifficulty(level: PlayerDifficultyLevel): AssistConfig {
  return { ...PLAYER_DIFFICULTY_PROFILES[level].assists };
}
