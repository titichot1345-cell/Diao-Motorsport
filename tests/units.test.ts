import { describe, expect, it } from "vitest";
import { degToRad, kmhToMs, msToKmh, radSToRpm, radToDeg, rpmToRadS, wrapAngle, wrapPi } from "../src/core/units";

describe("SI unit conversions", () => {
  it("converts km/h and m/s both ways", () => {
    expect(kmhToMs(36)).toBeCloseTo(10, 10);
    expect(msToKmh(10)).toBeCloseTo(36, 10);
    expect(msToKmh(kmhToMs(123.4))).toBeCloseTo(123.4, 10);
  });

  it("converts degrees and radians", () => {
    expect(degToRad(180)).toBeCloseTo(Math.PI, 12);
    expect(radToDeg(Math.PI / 2)).toBeCloseTo(90, 12);
  });

  it("converts rpm and rad/s", () => {
    expect(rpmToRadS(60)).toBeCloseTo(Math.PI * 2, 12);
    expect(radSToRpm(Math.PI * 2)).toBeCloseTo(60, 12);
  });

  it("wraps heading into (-pi, pi]", () => {
    expect(wrapAngle(Math.PI * 3)).toBeCloseTo(Math.PI, 12);
    expect(wrapAngle(-Math.PI * 3)).toBeCloseTo(Math.PI, 12);
    expect(wrapPi(-Math.PI * 3)).toBeCloseTo(Math.PI, 12);
  });
});
