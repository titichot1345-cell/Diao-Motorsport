// Run Node's built-in test runner for an optional vertical-slice directory.
// Missing directories or empty slices SKIP with exit 0 — not a pass of unimplemented code.
import { readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const slice = process.argv[2];
if (!slice) {
  console.error('usage: node scripts/run-node-slice-tests.mjs <dir-relative-to-repo>');
  process.exit(2);
}

const abs = path.join(ROOT, slice);
const rel = slice.replace(/\\/g, '/');
const TEST_FILE = /\.(test|spec)\.(mjs|cjs|js)$/;
const UI_SLICE = 'tests/ui';
const UI_SMOKE = 'page-smoke.mjs';

function collect(dir) {
  const out = [];
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...collect(p));
    else if (TEST_FILE.test(ent.name)) out.push(p);
  }
  return out;
}

function uiSmokeScript() {
  if (rel !== UI_SLICE) return null;
  const smoke = path.join(abs, UI_SMOKE);
  return existsSync(smoke) ? smoke : null;
}

if (!existsSync(abs)) {
  console.log(`SKIP: ${slice} absent — no slice tests executed (not a pass of unimplemented code)`);
  process.exit(0);
}

const smoke = uiSmokeScript();
const files = collect(abs);
if (!files.length && !smoke) {
  const uiHint = rel === UI_SLICE ? ` or ${UI_SMOKE}` : '';
  console.log(
    `SKIP: ${slice} has no runnable Node slice files (*.test|spec.mjs|cjs|js${uiHint}) — no slice tests executed`,
  );
  process.exit(0);
}

if (smoke) {
  const relSmoke = path.relative(ROOT, smoke).replace(/\\/g, '/');
  console.log(`RUN: node ${relSmoke}`);
  const smokeRun = spawnSync(process.execPath, [smoke], { stdio: 'inherit', cwd: ROOT });
  const smokeCode = smokeRun.status ?? 1;
  if (smokeCode) process.exit(smokeCode);
}

if (files.length) {
  console.log(`RUN: node --test ${files.length} file(s) under ${slice}`);
  const result = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit', cwd: ROOT });
  process.exit(result.status ?? 1);
}

process.exit(0);