import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium: playwright } = require('../../.ci/node_modules/playwright');
const { default: chromium } = await import('../../.ci/node_modules/@sparticuz/chromium/build/index.js');

const ROOT = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
    server.on('error', reject);
  });
}

async function waitForHttp(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      /* vite is still starting */
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function startVite(base = '/') {
  const port = await freePort();
  const child = spawn(
    process.execPath,
    [
      path.join(ROOT, 'node_modules/vite/bin/vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
      '--strictPort',
      '--base',
      base,
    ],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let output = '';
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  child.stderr.on('data', (chunk) => {
    output += chunk;
  });
  const origin = `http://127.0.0.1:${port}`;
  const url = base === '/' ? `${origin}/` : `${origin}${base}`;
  try {
    await waitForHttp(url);
  } catch (error) {
    child.kill('SIGTERM');
    throw new Error(`${error.message}\n${output}`);
  }
  return { child, url };
}

async function withPage(browser, width, height, fn) {
  const page = await browser.newPage({ viewport: { width, height } });
  const uncaught = [];
  page.on('pageerror', (err) => uncaught.push(String(err)));
  try {
    await fn(page, uncaught);
  } finally {
    await page.close();
  }
}

async function waitForHud(page) {
  await page.waitForSelector('[data-role="speed"]', { timeout: 15000 });
  await page.waitForSelector('#view');
}

async function speedKmh(page) {
  return Number.parseInt(await page.locator('[data-role="speed"]').innerText(), 10);
}

async function holdKey(page, key) {
  await page.locator('body').click({ position: { x: 8, y: 8 } });
  await page.keyboard.down(key);
}

const rootServer = await startVite('/');
const browser = await playwright.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args,
  headless: true,
});

try {
  await withPage(browser, 1280, 800, async (page, uncaught) => {
    await page.goto(rootServer.url, { waitUntil: 'load' });
    await waitForHud(page);
    assert.equal(await speedKmh(page), 0);
    await holdKey(page, 'w');
    await page.waitForFunction(() => Number.parseInt(document.querySelector('[data-role="speed"]')?.textContent || '0', 10) > 0);
    await page.keyboard.up('w');
    await page.keyboard.press('r');
    await page.waitForFunction(() => document.querySelector('[data-role="speed"]')?.textContent === '0');
    assert.deepEqual(uncaught, []);
  });

  await withPage(browser, 390, 844, async (page, uncaught) => {
    await page.goto(rootServer.url, { waitUntil: 'load' });
    await waitForHud(page);
    const throttle = page.locator('[data-act="throttle"]');
    await throttle.waitFor({ state: 'visible' });
    const box = await throttle.boundingBox();
    assert.ok(box && box.height >= 44, 'touch throttle target too small');

    await holdKey(page, 'w');
    await page.waitForFunction(() => Number.parseInt(document.querySelector('[data-role="speed"]')?.textContent || '0', 10) > 0);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.up();
    const speedAfterTouchRelease = await speedKmh(page);
    assert.ok(speedAfterTouchRelease > 0, 'releasing touch throttle must not clear a held keyboard throttle');
    await page.keyboard.up('w');

    await page.keyboard.press('r');
    await page.waitForFunction(() => document.querySelector('[data-role="speed"]')?.textContent === '0');

    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForFunction(() => Number.parseInt(document.querySelector('[data-role="speed"]')?.textContent || '0', 10) > 0);
    await page.keyboard.down('w');
    await page.keyboard.up('w');
    const speedAfterKeyRelease = await speedKmh(page);
    assert.ok(speedAfterKeyRelease > 0, 'releasing keyboard throttle must not clear a held touch throttle');
    await page.mouse.up();
    assert.deepEqual(uncaught, []);
  });

  await withPage(browser, 390, 844, async (page, uncaught) => {
    await page.addInitScript(() => {
      HTMLElement.prototype.setPointerCapture = () => {
        throw new Error('forced capture failure');
      };
    });
    await page.goto(rootServer.url, { waitUntil: 'load' });
    await waitForHud(page);
    const throttle = page.locator('[data-act="throttle"]');
    await throttle.waitFor({ state: 'visible' });
    const box = await throttle.boundingBox();
    assert.ok(box);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForFunction(() => Number.parseInt(document.querySelector('[data-role="speed"]')?.textContent || '0', 10) > 0);
    await page.mouse.move(box.x + box.width / 2, Math.max(0, box.y - 48));
    await page.mouse.up();
    await page.waitForTimeout(400);
    const coasting = await speedKmh(page);
    await page.waitForTimeout(700);
    const later = await speedKmh(page);
    assert.ok(later <= coasting, 'touch throttle must release after pointer leave when capture fails');
    assert.deepEqual(uncaught, []);
  });

  rootServer.child.kill('SIGTERM');
  const subpathServer = await startVite('/slice/');
  try {
    await withPage(browser, 1280, 800, async (page, uncaught) => {
      await page.goto(subpathServer.url, { waitUntil: 'load' });
      await waitForHud(page);
      assert.equal(await page.locator('canvas#view').count(), 1);
      assert.deepEqual(uncaught, []);
    });
  } finally {
    subpathServer.child.kill('SIGTERM');
  }

  console.log('PASS: Phase 1 HUD loads, keyboard and touch throttle stay independent, capture failure releases, subpath hosting works');
} finally {
  await browser.close();
  if (!rootServer.child.killed) rootServer.child.kill('SIGTERM');
}
