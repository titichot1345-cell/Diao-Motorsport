import { describe, expect, it } from "vitest";
import { MFD_PAGES, createMfdState, cycleMfdPage, mfdPageLabel } from "../src/ui/mfd";
import { DEFAULT_ASSISTS } from "../src/physics/assists";
import { defaultAssists } from "../src/ui/session";

describe("UI and MFD state", () => {
  it("cycles six MFD pages and labels them", () => {
    expect(MFD_PAGES).toHaveLength(6);
    let state = createMfdState();
    expect(state.page).toBe(0);
    for (let i = 0; i < 6; i += 1) state = cycleMfdPage(state);
    expect(state.page).toBe(0);
    state = cycleMfdPage(createMfdState(), -1);
    expect(state.page).toBe(5);
    expect(mfdPageLabel(2)).toMatch(/3\/6/);
  });

  it("exposes default assists for settings and race setup", () => {
    expect(defaultAssists()).toEqual(DEFAULT_ASSISTS);
    expect(DEFAULT_ASSISTS.abs).toBe("low");
    expect(DEFAULT_ASSISTS.tc).toBe(2);
  });
});
