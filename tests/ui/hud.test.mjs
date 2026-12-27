import { test } from 'node:test';
import { runHudSmoke } from './hud-smoke.mjs';

test('HUD smoke adapts when physics is absent or present', { timeout: 120_000 }, async () => {
  await runHudSmoke();
});
