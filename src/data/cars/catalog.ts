import rosterFile from "./glb-roster.json";

export type CarCategory = "formula" | "wec" | "supergt" | "rally" | "stock";

export type CarSubclass =
  | "Formula"
  | "Hypercar"
  | "LMP2"
  | "LMGT3"
  | "GT500"
  | "GT300"
  | "Rally1"
  | "Rally2"
  | "Rally3"
  | "Rally4"
  | "Rally5"
  | "Stock Cup"
  | "Stock 2"
  | "Truck";

export type GlbUiClass =
  | "formula"
  | "hypercar"
  | "lmp2"
  | "lmgt3"
  | "gt500"
  | "gt300"
  | "rally1"
  | "rally2"
  | "rally3"
  | "rally4"
  | "rally5"
  | "stockcup"
  | "stock2"
  | "truck";

export interface GlbCarRecord {
  id: string;
  name: string;
  family: string;
  folder: string;
  category: CarCategory;
  subclass: CarSubclass;
  uiClass: GlbUiClass;
  file: string;
  url: string;
  sha256: string;
  bytes: number;
  nodes: number;
  triangles: number;
  lengthM: number;
  widthM: number;
  heightM: number;
  wheelbaseM: number;
  wheelCentersM: {
    FL: [number, number, number];
    FR: [number, number, number];
    RL: [number, number, number];
    RR: [number, number, number];
  };
  upAxis: string;
  forward: string;
  scale: string;
  estimatedDimensions: boolean;
  status: string;
}

export interface GlbRosterFile {
  collection: string;
  count: number;
  units: string;
  upAxis: string;
  forward: string;
  origin: string;
  provenance: string;
  cars: GlbCarRecord[];
}

const roster = rosterFile as GlbRosterFile;

export const GLB_CAR_ROSTER: readonly GlbCarRecord[] = roster.cars;
export const GLB_CAR_COUNT = roster.count;
export const GLB_CAR_IDS = GLB_CAR_ROSTER.map((car) => car.id);

const BY_ID = new Map(GLB_CAR_ROSTER.map((car) => [car.id, car]));

export function isGlbCarId(id: string): boolean {
  return BY_ID.has(id);
}

export function getGlbCar(id: string): GlbCarRecord {
  const car = BY_ID.get(id);
  if (!car) throw new Error(`Unknown GLB car id: ${id}`);
  return car;
}

export function listGlbCars(): readonly GlbCarRecord[] {
  return GLB_CAR_ROSTER;
}

export function subclassCounts(): Record<CarSubclass, number> {
  const counts = {
    Formula: 0,
    Hypercar: 0,
    LMP2: 0,
    LMGT3: 0,
    GT500: 0,
    GT300: 0,
    Rally1: 0,
    Rally2: 0,
    Rally3: 0,
    Rally4: 0,
    Rally5: 0,
    "Stock Cup": 0,
    "Stock 2": 0,
    Truck: 0,
  } satisfies Record<CarSubclass, number>;
  for (const car of GLB_CAR_ROSTER) counts[car.subclass] += 1;
  return counts;
}

export const EXPECTED_SUBCLASS_COUNTS: Record<CarSubclass, number> = {
  Formula: 11,
  Hypercar: 8,
  LMP2: 1,
  LMGT3: 9,
  GT500: 3,
  GT300: 16,
  Rally1: 3,
  Rally2: 7,
  Rally3: 2,
  Rally4: 5,
  Rally5: 2,
  "Stock Cup": 3,
  "Stock 2": 3,
  Truck: 4,
};
