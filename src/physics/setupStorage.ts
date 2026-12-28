/**
 * Per-car garage setup persistence.
 */

import { readJson, writeJson, type KeyValueStore } from "../race/storage";
import { getVehiclePreset } from "./params";
import { clampCarSetup, defaultCarSetup, type CarSetup } from "./setup";

export const SETUP_STORAGE_KEY = "diao.setup.v1";

interface SetupPayload {
  version: 1;
  cars: Record<string, CarSetup>;
}

function emptyPayload(): SetupPayload {
  return { version: 1, cars: {} };
}

function parsePayload(raw: unknown): SetupPayload {
  if (!raw || typeof raw !== "object") return emptyPayload();
  const value = raw as Partial<SetupPayload>;
  if (value.version !== 1 || !value.cars || typeof value.cars !== "object") return emptyPayload();
  return { version: 1, cars: value.cars };
}

export class SetupBook {
  private payload: SetupPayload;

  constructor(private readonly store: KeyValueStore) {
    this.payload = parsePayload(readJson(store, SETUP_STORAGE_KEY));
  }

  get(carId: string): CarSetup {
    const params = getVehiclePreset(carId);
    return clampCarSetup(params, this.payload.cars[carId] ?? defaultCarSetup(params));
  }

  set(carId: string, setup: CarSetup): CarSetup {
    const clamped = clampCarSetup(getVehiclePreset(carId), setup);
    this.payload.cars[carId] = clamped;
    writeJson(this.store, SETUP_STORAGE_KEY, this.payload);
    return clamped;
  }

  reset(carId: string): CarSetup {
    delete this.payload.cars[carId];
    writeJson(this.store, SETUP_STORAGE_KEY, this.payload);
    return defaultCarSetup(getVehiclePreset(carId));
  }
}
