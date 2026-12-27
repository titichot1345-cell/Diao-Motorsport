/**
 * Structured telemetry CSV. Column units are SI or explicit km/h as labelled.
 */

export interface TelemetrySample {
  timestampS: number;
  lap: number;
  trackProgressM: number;
  speedKmh: number;
  throttle: number;
  brake: number;
  steer: number;
  gear: number;
  rpm: number;
  tireTempFlC: number;
  tireTempFrC: number;
  tireTempRlC: number;
  tireTempRrC: number;
  tireWearFlPct: number;
  tireWearFrPct: number;
  tireWearRlPct: number;
  tireWearRrPct: number;
  fuelL: number;
  virtualEnergyPct: number | null;
  ersMode: string;
  wetness01: number;
  lapValid: boolean;
}

export const TELEMETRY_CSV_HEADER = [
  "timestamp_s",
  "lap",
  "track_progress_m",
  "speed_kmh",
  "throttle",
  "brake",
  "steer",
  "gear",
  "rpm",
  "tire_temp_fl_c",
  "tire_temp_fr_c",
  "tire_temp_rl_c",
  "tire_temp_rr_c",
  "tire_wear_fl_pct",
  "tire_wear_fr_pct",
  "tire_wear_rl_pct",
  "tire_wear_rr_pct",
  "fuel_l",
  "virtual_energy_pct",
  "ers_mode",
  "wetness_01",
  "lap_valid",
].join(",");

function csvCell(value: string | number | boolean | null): string {
  if (value == null) return "";
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

export function telemetrySampleToCsvRow(sample: TelemetrySample): string {
  return [
    sample.timestampS.toFixed(3),
    sample.lap,
    sample.trackProgressM.toFixed(2),
    sample.speedKmh.toFixed(2),
    sample.throttle.toFixed(3),
    sample.brake.toFixed(3),
    sample.steer.toFixed(3),
    sample.gear,
    sample.rpm.toFixed(1),
    sample.tireTempFlC.toFixed(1),
    sample.tireTempFrC.toFixed(1),
    sample.tireTempRlC.toFixed(1),
    sample.tireTempRrC.toFixed(1),
    sample.tireWearFlPct.toFixed(2),
    sample.tireWearFrPct.toFixed(2),
    sample.tireWearRlPct.toFixed(2),
    sample.tireWearRrPct.toFixed(2),
    sample.fuelL.toFixed(2),
    sample.virtualEnergyPct == null ? "" : sample.virtualEnergyPct.toFixed(1),
    sample.ersMode,
    sample.wetness01.toFixed(3),
    sample.lapValid ? "1" : "0",
  ]
    .map(csvCell)
    .join(",");
}

export function formatTelemetryCsv(samples: TelemetrySample[]): string {
  return [TELEMETRY_CSV_HEADER, ...samples.map(telemetrySampleToCsvRow)].join("\n");
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
