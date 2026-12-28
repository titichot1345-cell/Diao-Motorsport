import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { degToRad, kmhToMs, msToKmh, radSToRpm, radToDeg, rpmToRadS, wrapAngle, wrapPi } from "../src/core/units.ts";

describe("SI unit conversions", () => {
  it("converts km/h and m/s both ways", () => {
    assert.ok(Math.abs((kmhToMs(36)) - (10)) < 0.5 * 10 ** -10);
    assert.ok(Math.abs((msToKmh(10)) - (36)) < 0.5 * 10 ** -10);
    assert.ok(Math.abs((msToKmh(kmhToMs(123.4))) - (123.4)) < 0.5 * 10 ** -10);
  });

  it("converts degrees and radians", () => {
    assert.ok(Math.abs((degToRad(180)) - (Math.PI)) < 0.5 * 10 ** -12);
    assert.ok(Math.abs((radToDeg(Math.PI / 2)) - (90)) < 0.5 * 10 ** -12);
  });

  it("converts rpm and rad/s", () => {
    assert.ok(Math.abs((rpmToRadS(60)) - (Math.PI * 2)) < 0.5 * 10 ** -12);
    assert.ok(Math.abs((radSToRpm(Math.PI * 2)) - (60)) < 0.5 * 10 ** -12);
  });

  it("wraps heading into (-pi, pi]", () => {
    assert.ok(Math.abs((wrapAngle(Math.PI * 3)) - (Math.PI)) < 0.5 * 10 ** -12);
    assert.ok(Math.abs((wrapAngle(-Math.PI * 3)) - (Math.PI)) < 0.5 * 10 ** -12);
    assert.ok(Math.abs((wrapPi(-Math.PI * 3)) - (Math.PI)) < 0.5 * 10 ** -12);
  });
});
