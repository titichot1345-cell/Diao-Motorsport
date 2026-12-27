export const MFD_PAGES = [
  "Tires",
  "Fuel / VE / ERS",
  "Electronics / Assists",
  "Pit Strategy",
  "Weather / RealRoad",
  "Timing / Session",
] as const;

export type MfdPageIndex = 0 | 1 | 2 | 3 | 4 | 5;

export interface MfdState {
  page: MfdPageIndex;
  visible: boolean;
}

export function createMfdState(): MfdState {
  return { page: 0, visible: true };
}

export function cycleMfdPage(state: MfdState, delta = 1): MfdState {
  const next = ((state.page + delta) % MFD_PAGES.length + MFD_PAGES.length) % MFD_PAGES.length;
  return { ...state, page: next as MfdPageIndex };
}

export function mfdPageLabel(page: MfdPageIndex): string {
  return `${page + 1}/6 · ${MFD_PAGES[page]}`;
}
