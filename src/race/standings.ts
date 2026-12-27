/**
 * Overall and per-class standings from lap count and track progress.
 */

export interface StandingCar {
  id: string;
  name: string;
  classId: string;
  isPlayer: boolean;
  finishedLaps: number;
  sM: number;
  totalTimeS: number;
  bestLapTimeS: number | null;
  lastLapTimeS: number | null;
  finished: boolean;
  penaltyTimeS: number;
}

export interface StandingRow extends StandingCar {
  position: number;
  classPosition: number;
  gapS: number;
  intervalS: number;
  progressM: number;
}

export function raceProgressM(car: StandingCar, trackLengthM: number): number {
  return car.finishedLaps * trackLengthM + car.sM;
}

export function computeStandings(cars: StandingCar[], trackLengthM: number): StandingRow[] {
  const ranked = [...cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) {
      return a.totalTimeS + a.penaltyTimeS - (b.totalTimeS + b.penaltyTimeS);
    }
    const progress = raceProgressM(b, trackLengthM) - raceProgressM(a, trackLengthM);
    if (Math.abs(progress) > 0.05) return progress;
    return a.totalTimeS - b.totalTimeS;
  });

  const classCount = new Map<string, number>();
  const leader = ranked[0];
  const rows: StandingRow[] = [];
  for (let i = 0; i < ranked.length; i += 1) {
    const car = ranked[i];
    const classPosition = (classCount.get(car.classId) ?? 0) + 1;
    classCount.set(car.classId, classPosition);
    const progressM = raceProgressM(car, trackLengthM);
    const ahead = i === 0 ? car : ranked[i - 1];
    const gapM = leader ? raceProgressM(leader, trackLengthM) - progressM : 0;
    const intervalM = raceProgressM(ahead, trackLengthM) - progressM;
    const pace = 42;
    rows.push({
      ...car,
      position: i + 1,
      classPosition,
      progressM,
      gapS: i === 0 ? 0 : gapM / pace,
      intervalS: i === 0 ? 0 : intervalM / pace,
    });
  }
  return rows;
}

export function classWinners(rows: StandingRow[]): StandingRow[] {
  const seen = new Set<string>();
  const winners: StandingRow[] = [];
  for (const row of rows) {
    if (seen.has(row.classId)) continue;
    seen.add(row.classId);
    winners.push(row);
  }
  return winners;
}
