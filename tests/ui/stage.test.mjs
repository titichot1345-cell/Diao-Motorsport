import assert from 'node:assert/strict';
import test from 'node:test';
import { MARK_SPACING_M, PX_PER_M, laneScrollPx } from '../../src/ui/stage.js';

test('lane scroll stays at rest for a missing position', () => {
  assert.equal(laneScrollPx(Number.NaN), 0);
  assert.equal(laneScrollPx(undefined), 0);
});

test('lane scroll follows position and wraps on the mark spacing', () => {
  assert.equal(laneScrollPx(0), 0);
  assert.equal(laneScrollPx(1), PX_PER_M);
  assert.equal(laneScrollPx(MARK_SPACING_M), 0);
  assert.equal(laneScrollPx(MARK_SPACING_M + 2), 2 * PX_PER_M);
  assert.equal(laneScrollPx(-1), (MARK_SPACING_M - 1) * PX_PER_M);
});
