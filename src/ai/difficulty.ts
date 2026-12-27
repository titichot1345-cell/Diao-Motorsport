/**
 * AI difficulty and class pace scales. All values are **estimated**.
 */

import type { UiClassGroup } from "../physics/params";

export type AiDifficulty = "easy" | "club" | "medium" | "hard" | "pro";
export const AI_DIFFICULTIES: readonly AiDifficulty[] = ["easy", "club", "medium", "hard", "pro"];

export const AI_PROVENANCE = {
  kind: "estimated" as const,
  source: "Original Diao-Motorsport 6DOF-aware AI",
  note: "Class pace, cornering grip, and difficulty scales are estimated.",
};

export interface DifficultyProfile {
  id: AiDifficulty;
  skillPct: number;
  paceScale: number;
  brakeLookaheadM: number;
  mistake01: number;
}

export const DIFFICULTY_PROFILES: Record<AiDifficulty, DifficultyProfile> = {
  easy: { id: "easy", skillPct: 60, paceScale: 0.72, brakeLookaheadM: 86, mistake01: 0.14 },
  club: { id: "club", skillPct: 75, paceScale: 0.82, brakeLookaheadM: 76, mistake01: 0.09 },
  medium: { id: "medium", skillPct: 90, paceScale: 0.92, brakeLookaheadM: 66, mistake01: 0.05 },
  hard: { id: "hard", skillPct: 105, paceScale: 1.02, brakeLookaheadM: 58, mistake01: 0.025 },
  pro: { id: "pro", skillPct: 120, paceScale: 1.12, brakeLookaheadM: 50, mistake01: 0.01 },
};

export const CLASS_RANK: Record<UiClassGroup, number> = {
  hypercar: 14,
  lmp2: 13,
  formula: 12,
  gt500: 11,
  lmgt3: 10,
  gt300: 9,
  rally1: 8,
  stockcup: 7,
  rally2: 6,
  truck: 5,
  stock2: 4,
  rally3: 3,
  rally4: 2,
  rally5: 1,
};

export const CLASS_TOP_SPEED_M_S: Record<UiClassGroup, number> = {
  hypercar: 90,
  lmp2: 86,
  formula: 92,
  gt500: 82,
  lmgt3: 76,
  gt300: 74,
  rally1: 54,
  stockcup: 80,
  rally2: 50,
  truck: 70,
  stock2: 72,
  rally3: 46,
  rally4: 44,
  rally5: 40,
};

export const CLASS_LAT_ACCEL_M_S2: Record<UiClassGroup, number> = {
  hypercar: 28,
  lmp2: 26,
  formula: 32,
  gt500: 24,
  lmgt3: 21,
  gt300: 20,
  rally1: 16,
  stockcup: 17,
  rally2: 15,
  truck: 14,
  stock2: 15,
  rally3: 14,
  rally4: 13,
  rally5: 12,
};

export function isAiDifficulty(value: string): value is AiDifficulty {
  return (AI_DIFFICULTIES as readonly string[]).includes(value);
}
