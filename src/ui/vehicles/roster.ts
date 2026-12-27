import rosterJson from "./car-roster.json";
import type { CarId, CarModelSpec, CarRosterFile } from "./types";

const rosterFile = rosterJson as CarRosterFile;

/** รถทั้ง 4 รุ่นของ Phase 1 (ลำดับ: dm_f4_open, dm_gt_coupe, dm_proto, dm_touring) */
export const CAR_ROSTER: readonly CarModelSpec[] = rosterFile.cars;

export const CAR_ROSTER_MAP: Readonly<Record<CarId, CarModelSpec>> = Object.freeze(
  CAR_ROSTER.reduce(
    (acc, spec) => {
      acc[spec.id] = spec;
      return acc;
    },
    {} as Record<CarId, CarModelSpec>,
  ),
);

export const DEFAULT_CAR_ID: CarId = "dm_f4_open";

export function isCarId(id: string): id is CarId {
  return Object.prototype.hasOwnProperty.call(CAR_ROSTER_MAP, id);
}

/** คืนสเปกของรถ ถ้าไม่รู้จัก id จะคืนคัน default (dm_f4_open) */
export function getCarSpec(id: string = DEFAULT_CAR_ID): CarModelSpec {
  return isCarId(id) ? CAR_ROSTER_MAP[id] : CAR_ROSTER_MAP[DEFAULT_CAR_ID];
}

/** อ่านค่าขนาด (เมตร) แบบปลอดภัย ถ้าเป็น null คืน fallback */
export function dim(value: { value_m: number | null }, fallback: number): number {
  return value.value_m ?? fallback;
}
