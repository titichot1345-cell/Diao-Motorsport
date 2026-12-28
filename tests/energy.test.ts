import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createEnergyState,
  nextErsMode,
  stepEnergy,
  type EnergySpec,
} from "../src/physics/energy.ts";

const hybrid: EnergySpec = {
  fuelCapacityL: 72,
  fuelBurnKgPerJ: 6.4e-8,
  hybridEnabled: true,
  ersCapacityJ: 4_000_000,
  ersMaxDeployW: 200_000,
  ersMaxRegenW: 220_000,
  ersMinDeploySpeedMs: 20,
  virtualEnergyEnabled: true,
  virtualEnergyStintJ: 8_000_000,
};

const iceOnly: EnergySpec = {
  ...hybrid,
  hybridEnabled: false,
  virtualEnergyEnabled: false,
  virtualEnergyStintJ: 0,
};

describe("phase 3 fuel, virtual energy, and ERS", () => {
  it("depletes fuel and Virtual Energy while driving on throttle", () => {
    let state = createEnergyState(hybrid, "attack");
    const startFuel = state.fuelKg;
    const startVe = state.virtualEnergyJ ?? 0;
    for (let i = 0; i < 240; i += 1) {
      state = stepEnergy(state, hybrid, {
        throttle: 1,
        brake: 0,
        rpm: 7800,
        engineTorqueNm: 520,
        speedMs: 55,
        massKg: 1100,
        dtS: 1 / 120,
      });
    }
    assert.ok((state.fuelKg) < (startFuel));
    assert.ok((state.virtualEnergyJ ?? 0) < (startVe));
    assert.ok((state.fuelKg) >= (0));
  });

  it("enters limp mode when fuel or Virtual Energy is exhausted", () => {
    let fuel = createEnergyState(iceOnly);
    fuel = { ...fuel, fuelKg: 0.00001, fuelL: 0.00001 };
    fuel = stepEnergy(fuel, iceOnly, {
      throttle: 1,
      brake: 0,
      rpm: 5000,
      engineTorqueNm: 300,
      speedMs: 30,
      massKg: 900,
      dtS: 0.2,
    });
    assert.equal(fuel.limp, true);
    assert.ok((fuel.icePowerScale) < (0.2));

    let ve = createEnergyState(hybrid);
    ve = { ...ve, virtualEnergyJ: 10 };
    ve = stepEnergy(ve, hybrid, {
      throttle: 1,
      brake: 0,
      rpm: 8000,
      engineTorqueNm: 540,
      speedMs: 60,
      massKg: 1080,
      dtS: 0.25,
    });
    assert.equal(ve.virtualEnergyJ, 0);
    assert.equal(ve.limp, true);
  });

  it("conserves ERS deploy and regen within battery bounds", () => {
    let state = createEnergyState(hybrid, "attack");
    state = { ...state, ersSoc01: 0.5 };
    const capacity = hybrid.ersCapacityJ;
    let deployedJ = 0;
    for (let i = 0; i < 60; i += 1) {
      const before = state.ersSoc01;
      state = stepEnergy(state, hybrid, {
        throttle: 1,
        brake: 0,
        rpm: 7600,
        engineTorqueNm: 500,
        speedMs: 58,
        massKg: 1080,
        dtS: 1 / 120,
      });
      deployedJ += Math.max(0, before - state.ersSoc01) * capacity;
      assert.ok((state.ersSoc01) >= (0));
      assert.ok((state.ersSoc01) <= (1));
    }
    assert.ok((deployedJ) > (0));
    assert.ok((state.ersDeployW) > (0));

    const afterDeploy = state.ersSoc01;
    let regenJ = 0;
    for (let i = 0; i < 60; i += 1) {
      const before = state.ersSoc01;
      state = stepEnergy(state, { ...hybrid }, {
        throttle: 0,
        brake: 1,
        rpm: 6200,
        engineTorqueNm: 200,
        speedMs: 48,
        massKg: 1080,
        dtS: 1 / 120,
      });
      regenJ += Math.max(0, state.ersSoc01 - before) * capacity;
      assert.ok((state.ersSoc01) >= (0));
      assert.ok((state.ersSoc01) <= (1));
    }
    assert.ok((regenJ) > (0));
    assert.ok((state.ersSoc01) > (afterDeploy));
    assert.ok((state.ersRegenW) > (0));
  });

  it("cycles ERS maps in the requested order", () => {
    assert.equal(nextErsMode("off"), "build");
    assert.equal(nextErsMode("build"), "balanced");
    assert.equal(nextErsMode("balanced"), "attack");
    assert.equal(nextErsMode("attack"), "off");
  });
});
