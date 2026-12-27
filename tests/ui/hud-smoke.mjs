import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium: playwright } = require('../../.ci/node_modules/playwright');
const { default: chromium } = await import('../../.ci/node_modules/@sparticuz/chromium/build/index.js');

export const ROOT = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const ARTIFACTS = process.env.UI_ARTIFACT_DIR || '/opt/cursor/artifacts';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

const INCOMPLETE_STUB = 'export const marker = "stub-for-ui-test";\n';

const PR3_STUB = `
export function createState(options = {}) {
  const position = options.position_m || {};
  return {
    time_s: 0,
    tick: 0,
    speed_m_s: Number.isFinite(options.speed_m_s) ? options.speed_m_s : 0,
    heading_rad: Number.isFinite(options.heading_rad) ? options.heading_rad : 0,
    mass_kg: Number.isFinite(options.mass_kg) ? options.mass_kg : 1,
    position_m: {
      x: Number.isFinite(position.x) ? position.x : 0,
      y: Number.isFinite(position.y) ? position.y : 0,
    },
  };
}
export function step(state, input, dt) {
  if (!Number.isFinite(dt) || dt < 0) throw new RangeError('dt must be finite and >= 0');
  const throttle = Math.min(1, Math.max(0, Number(input && input.throttle) || 0));
  const brake = Math.min(1, Math.max(0, Number(input && input.brake) || 0));
  const speed = Math.max(0, state.speed_m_s + (throttle - brake) * dt);
  return {
    time_s: state.time_s + dt,
    tick: state.tick + 1,
    speed_m_s: speed,
    heading_rad: state.heading_rad,
    mass_kg: state.mass_kg,
    position_m: { x: state.position_m.x + speed * dt, y: state.position_m.y },
  };
}
export function getSpeed(state) { return state.speed_m_s; }
export function getReadout(state) {
  return {
    time_s: state.time_s,
    tick: state.tick,
    speed_m_s: state.speed_m_s,
    heading_rad: state.heading_rad,
    mass_kg: state.mass_kg,
    position_m: { x: state.position_m.x, y: state.position_m.y },
  };
}
`;

export function physicsModulePresent() {
  return fs.existsSync(path.join(ROOT, 'src/physics/index.js'));
}

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const file = path.normalize(path.join(ROOT, rel));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('not found');
      return;
    }
    const body = fs.readFileSync(file);
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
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

async function waitForSettledStatus(page) {
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-testid="physics-status"]');
    const text = el?.textContent || '';
    return Boolean(el?.dataset.state) && text.includes('โมดูลจำลอง') && !text.includes('กำลังตรวจ');
  });
}

export async function runHudSmoke() {
  const physicsPresent = physicsModulePresent();
  const server = await startServer();
  const origin = `http://127.0.0.1:${server.address().port}`;
  fs.mkdirSync(ARTIFACTS, { recursive: true });

  const browser = await playwright.launch({
    executablePath: await chromium.executablePath(),
    args: chromium.args,
    headless: true,
  });

  try {
    await withPage(browser, 1280, 800, async (page, uncaught) => {
      await page.goto(origin + '/', { waitUntil: 'load' });
      await waitForSettledStatus(page);
      const status = page.getByTestId('physics-status');
      await assert.notEqual(await page.getByTestId('control-legend').innerText(), '');
      await assert.equal(await page.getByRole('button', { name: 'คันเร่ง' }).isVisible(), true);
      await page.locator('body').click({ position: { x: 12, y: 12 } });
      await page.keyboard.down('w');
      await page.waitForFunction(() => document.querySelector('[data-readout="throttle"]')?.textContent === '100%');

      if (physicsPresent) {
        assert.equal(await status.getAttribute('data-state'), 'loaded');
        assert.match(await status.innerText(), /getSpeed/);
        await page.waitForFunction(() => {
          const text = document.querySelector('[data-testid="sim-speed"]')?.textContent || '';
          const speed = Number.parseFloat(text);
          return Number.isFinite(speed) && speed > 0 && text.includes('m/s');
        });
        assert.equal(await page.getByTestId('sim-source').innerText(), 'getSpeed / getReadout');
        await page.screenshot({ path: path.join(ARTIFACTS, 'hud_present_desktop_throttle.png'), fullPage: true });
      } else {
        assert.match(await status.innerText(), /โมดูลจำลองยังไม่อยู่บนสาขานี้/);
        assert.equal(await status.getAttribute('data-state'), 'missing');
        assert.equal(await page.getByTestId('sim-speed').innerText(), '—');
        assert.equal(await page.getByTestId('sim-time').innerText(), '—');
        assert.equal(await page.getByTestId('sim-source').innerText(), 'ยังไม่ใช่ผลจำลอง');
        await page.screenshot({ path: path.join(ARTIFACTS, 'hud_absent_desktop_throttle.png'), fullPage: true });
      }

      await page.keyboard.up('w');
      await page.waitForFunction(() => document.querySelector('[data-readout="throttle"]')?.textContent === '0%');
      assert.equal(await page.getByTestId('runtime-errors').isHidden(), true);
      assert.deepEqual(uncaught, []);
    });

    await withPage(browser, 390, 844, async (page, uncaught) => {
      await page.goto(origin + '/', { waitUntil: 'load' });
      await waitForSettledStatus(page);
      const throttle = page.getByTestId('touch-throttle');
      await throttle.scrollIntoViewIfNeeded();
      await assert.equal(await throttle.isVisible(), true);
      const box = await throttle.boundingBox();
      assert.ok(box && box.height >= 44, 'touch target too small');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForFunction(() => document.querySelector('[data-readout="throttle"]')?.textContent === '100%');
      await page.mouse.up();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 8, `unexpected horizontal overflow ${overflow}`);
      if (physicsPresent) {
        assert.equal(await page.getByTestId('physics-status').getAttribute('data-state'), 'loaded');
        assert.match(await page.getByTestId('sim-speed').innerText(), /m\/s/);
      } else {
        assert.match(await page.getByTestId('physics-status').innerText(), /โมดูลจำลองยังไม่อยู่บนสาขานี้/);
        assert.equal(await page.getByTestId('sim-speed').innerText(), '—');
      }
      assert.deepEqual(uncaught, []);
      await page.screenshot({
        path: path.join(ARTIFACTS, physicsPresent ? 'hud_present_mobile_390.png' : 'hud_absent_mobile_390.png'),
        fullPage: true,
      });
    });

    await withPage(browser, 1280, 800, async (page, uncaught) => {
      await page.route('**/src/physics/index.js', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'text/javascript; charset=utf-8',
          body: INCOMPLETE_STUB,
        });
      });
      await page.goto(origin + '/', { waitUntil: 'load' });
      await page.waitForFunction(() => {
        const el = document.querySelector('[data-testid="physics-status"]');
        return el && el.dataset.state === 'missing' && el.textContent.includes('createState');
      });
      assert.equal(await page.getByTestId('sim-speed').innerText(), '—');
      assert.equal(await page.getByTestId('sim-source').innerText(), 'ยังไม่ใช่ผลจำลอง');
      assert.deepEqual(uncaught, []);
    });

    if (!physicsPresent) {
      await withPage(browser, 1280, 800, async (page, uncaught) => {
        await page.route('**/src/physics/index.js', async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'text/javascript; charset=utf-8',
            body: PR3_STUB,
          });
        });
        await page.goto(origin + '/', { waitUntil: 'load' });
        await page.waitForFunction(() => document.querySelector('[data-testid="physics-status"]')?.dataset.state === 'loaded');
        assert.match(await page.getByTestId('physics-status').innerText(), /getSpeed/);
        assert.match(await page.getByTestId('sim-speed').innerText(), /0\.00 m\/s/);
        assert.equal(await page.getByTestId('sim-source').innerText(), 'getSpeed / getReadout');
        await page.locator('body').click({ position: { x: 12, y: 12 } });
        await page.keyboard.down('w');
        await page.waitForFunction(() => {
          const text = document.querySelector('[data-testid="sim-speed"]')?.textContent || '';
          const speed = Number.parseFloat(text);
          return Number.isFinite(speed) && speed > 0;
        });
        await page.keyboard.up('w');
        assert.deepEqual(uncaught, []);
      });
    }

    const mode = physicsPresent ? 'physics present' : 'physics absent';
    console.log(`PASS: HUD smoke (${mode}), Chromium ${browser.version()}`);
    return { physicsPresent };
  } finally {
    await browser.close();
    server.close();
  }
}
