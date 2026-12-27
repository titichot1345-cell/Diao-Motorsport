/**
 * AI difficulty and class pace scales. All values are **estimated**.
 */

import type { UiClassGroup } from "../physics/params";

export type AiDifficulty = "easy" | "medium" | "hard" | "pro";
export const AI_DIFFICULTIES: readonly AiDifficulty[] = ["easy", "medium", "hard", "pro"];

export const AI_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport Phase 5 kinematic-hybrid AI",
  note: "Class pace, cornering grip, and difficulty scales are estimated.",
};

export interface DifficultyProfile {
  id: AiDifficulty;
  paceScale: number;
  brakeLookaheadM: number;
  mistake01: number;
}

export const DIFFICULTY_PROFILES: Record<AiDifficulty, DifficultyProfile> = {
  easy: { id: "easy", paceScale: 0.8, brakeLookaheadM: 78, mistake01: 0.12 },
  medium: { id: "medium", paceScale: 0.9, brakeLookaheadM: 68, mistake01: 0.06 },
  hard: { id: "hard", paceScale: 0.97, brakeLookaheadM: 60, mistake01: 0.03 },
  pro: { id: "pro", paceScale: 1.03, brakeLookaheadM: 54, mistake01: 0.01 },
};

export const CLASS_RANK: Record<UiClassGroup, number> = {
  hypercar: 5,
  lmp2: 4,
  lmgt3: 3,
  formula: 2,
  heritage: 1,
};

export const CLASS_TOP_SPEED_M_S: Record<UiClassGroup, number> = {
  hypercar: 86,
  lmp2: 78,
  lmgt3: 70,
  formula: 64,
  heritage: 56,
};

export const CLASS_LAT_ACCEL_M_S2: Record<UiClassGroup, number> = {
  hypercar: 28,
  lmp2: 25,
  lmgt3: 21,
  formula: 23,
  heritage: 17,
};

export function isAiDifficulty(value: string): value is AiDifficulty {
  return (AI_DIFFICULTIES as readonly string[]).includes(value);
}
