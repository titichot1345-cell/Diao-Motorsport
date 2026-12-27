/**
 * Race-control penalties. Time values are **estimated**.
 */

export type PenaltyKind = "warning" | "time_s" | "drive_through";
export type PenaltyReason = "track_limits" | "pit_speeding";

export interface PenaltyRecord {
  id: string;
  kind: PenaltyKind;
  valueS: number;
  reason: PenaltyReason;
  served: boolean;
}

export const TIME_PENALTY_S = 5;

export function createPenalty(
  kind: PenaltyKind,
  reason: PenaltyReason,
  seq: number,
): PenaltyRecord {
  return {
    id: `${reason}-${kind}-${seq}`,
    kind,
    valueS: kind === "time_s" ? TIME_PENALTY_S : 0,
    reason,
    served: kind === "warning",
  };
}

export function unservedDriveThrough(penalties: PenaltyRecord[]): boolean {
  return penalties.some((penalty) => penalty.kind === "drive_through" && !penalty.served);
}

export function totalTimePenaltyS(penalties: PenaltyRecord[]): number {
  return penalties.reduce((sum, penalty) => sum + (penalty.kind === "time_s" ? penalty.valueS : 0), 0);
}

export function serveDriveThrough(penalties: PenaltyRecord[]): PenaltyRecord[] {
  let servedOne = false;
  return penalties.map((penalty) => {
    if (!servedOne && penalty.kind === "drive_through" && !penalty.served) {
      servedOne = true;
      return { ...penalty, served: true };
    }
    return penalty;
  });
}
