/**
 * Original garage / race-setup tuning panel. Values stay in SI units.
 */

import { getVehiclePreset } from "../physics/params";
import {
  SETUP_PRESET_IDS,
  SETUP_PRESET_LABELS,
  clampCarSetup,
  defaultCarSetup,
  setupBoundsFor,
  setupForPreset,
  type CarSetup,
  type SetupPresetId,
} from "../physics/setup";
import { PLAYER_TIRE_COMPOUNDS, TIRE_COMPOUND_LABELS, type TireCompound } from "../physics/tires";
import { button, el } from "./dom";

export interface SetupPanelHandlers {
  onChange: (setup: CarSetup) => void;
}

function slider(
  label: string,
  value: number,
  min: number,
  max: number,
  step: number,
  format: (value: number) => string,
  onInput: (value: number) => void,
): HTMLElement {
  const wrap = el("label", "field setup-slider");
  const caption = el("span", "", `${label} · ${format(value)}`);
  const input = el("input");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  input.dataset.field = label;
  input.setAttribute("aria-label", label);
  input.addEventListener("input", () => {
    const next = Number(input.value);
    caption.textContent = `${label} · ${format(next)}`;
    onInput(next);
  });
  wrap.append(caption, input);
  return wrap;
}

export function buildSetupPanel(carId: string, setup: CarSetup, handlers: SetupPanelHandlers): HTMLElement {
  const params = getVehiclePreset(carId);
  const current = clampCarSetup(params, setup);
  const bounds = setupBoundsFor(params);
  const panel = el("section", "setup-panel");
  panel.dataset.role = "car-setup";
  panel.append(el("h2", "", "Car Setup / Tuning"));
  panel.append(el("p", "note", "SI garage setup. Ranges and presets are estimated, not homologation values."));

  const presets = el("div", "assist-row");
  presets.dataset.role = "setup-presets";
  for (const id of SETUP_PRESET_IDS) {
    presets.append(
      button(SETUP_PRESET_LABELS[id], `dm-btn ${current.presetId === id ? "primary" : ""}`, () => {
        handlers.onChange(setupForPreset(params, id as SetupPresetId));
      }),
    );
  }
  presets.append(
    button("Reset to Default", "dm-btn", () => {
      handlers.onChange(defaultCarSetup(params));
    }),
  );
  panel.append(presets);

  const emit = (patch: Partial<CarSetup>) => {
    handlers.onChange(clampCarSetup(params, { ...current, ...patch, presetId: "custom" }));
  };

  panel.append(
    slider("Spring rate", current.springRateNpm, bounds.springRateNpm.min, bounds.springRateNpm.max, bounds.springRateNpm.step, (v) => `${Math.round(v)} N/m`, (v) => emit({ springRateNpm: v })),
    slider("Ride height", current.rideHeightM, bounds.rideHeightM.min, bounds.rideHeightM.max, bounds.rideHeightM.step, (v) => `${(v * 1000).toFixed(0)} mm`, (v) => emit({ rideHeightM: v })),
    slider("Front anti-roll", current.arbFrontNpm, bounds.arbFrontNpm.min, bounds.arbFrontNpm.max, bounds.arbFrontNpm.step, (v) => `${Math.round(v)} N/m`, (v) => emit({ arbFrontNpm: v })),
    slider("Rear anti-roll", current.arbRearNpm, bounds.arbRearNpm.min, bounds.arbRearNpm.max, bounds.arbRearNpm.step, (v) => `${Math.round(v)} N/m`, (v) => emit({ arbRearNpm: v })),
    slider("Front downforce", current.downforceFrontScale, bounds.downforceFrontScale.min, bounds.downforceFrontScale.max, bounds.downforceFrontScale.step, (v) => `${v.toFixed(2)}×`, (v) => emit({ downforceFrontScale: v })),
    slider("Rear downforce", current.downforceRearScale, bounds.downforceRearScale.min, bounds.downforceRearScale.max, bounds.downforceRearScale.step, (v) => `${v.toFixed(2)}×`, (v) => emit({ downforceRearScale: v })),
    slider("Brake bias front", current.brakeBiasFront01, bounds.brakeBiasFront01.min, bounds.brakeBiasFront01.max, bounds.brakeBiasFront01.step, (v) => `${(v * 100).toFixed(1)}%`, (v) => emit({ brakeBiasFront01: v })),
    slider("Brake pressure", current.brakePressureScale, bounds.brakePressureScale.min, bounds.brakePressureScale.max, bounds.brakePressureScale.step, (v) => `${v.toFixed(2)}×`, (v) => emit({ brakePressureScale: v })),
    slider("Final drive", current.finalDrive, bounds.finalDrive.min, bounds.finalDrive.max, bounds.finalDrive.step, (v) => v.toFixed(2), (v) => emit({ finalDrive: v })),
    slider("Tire pressure", current.tirePressureKpa, bounds.tirePressureKpa.min, bounds.tirePressureKpa.max, bounds.tirePressureKpa.step, (v) => `${Math.round(v)} kPa`, (v) => emit({ tirePressureKpa: v })),
  );

  const compound = el("label", "field");
  compound.append(document.createTextNode("Tire compound"));
  const select = el("select");
  select.dataset.field = "Tire compound";
  for (const id of PLAYER_TIRE_COMPOUNDS) {
    const option = el("option", "", TIRE_COMPOUND_LABELS[id]);
    option.value = id;
    select.appendChild(option);
  }
  select.value = current.compound;
  select.addEventListener("change", () => emit({ compound: select.value as TireCompound }));
  compound.appendChild(select);
  panel.append(compound);
  return panel;
}
