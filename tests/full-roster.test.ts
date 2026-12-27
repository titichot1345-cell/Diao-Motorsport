import { describe, expect, it } from "vitest";
import { GLB_CAR_COUNT, GLB_CAR_ROSTER, EXPECTED_SUBCLASS_COUNTS, subclassCounts } from "../src/data/cars/catalog";
import { SELECTABLE_CAR_IDS } from "../src/physics/params";

describe("77 GLB car catalog", () => {
  it("lists 77 cars mapped to physics ids and class counts", () => {
    expect(GLB_CAR_COUNT).toBe(77);
    expect(GLB_CAR_ROSTER).toHaveLength(77);
    expect(SELECTABLE_CAR_IDS).toEqual(GLB_CAR_ROSTER.map((car) => car.id));
    expect(subclassCounts()).toEqual(EXPECTED_SUBCLASS_COUNTS);
  });

  it("keeps every GLB URL in metres, Y-up, and -Z forward metadata", () => {
    for (const car of GLB_CAR_ROSTER) {
      expect(car.upAxis).toBe("Y");
      expect(car.forward).toBe("-Z");
      expect(car.scale).toBe("meters");
      expect(car.url).toMatch(/^models\/cars\/.+\.glb$/);
      expect(car.sha256).toHaveLength(64);
    }
  });
});
