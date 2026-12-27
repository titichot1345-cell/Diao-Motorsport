// Test a synthetic local page only; does not measure real GPU performance.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium: playwright } = require('../.ci/node_modules/playwright');
const { default: chromium } = await import('../.ci/node_modules/@sparticuz/chromium/build/index.js');
const browser = await playwright.launch({executablePath: await chromium.executablePath(), args: chromium.args, headless: true});
try {
  const page=await browser.newPage();
  await page.setContent('<button onclick="this.textContent=\'OK\'">Test</button><canvas width="1" height="1"></canvas>');
  await page.getByRole('button').click();
  assert.equal(await page.getByRole('button').innerText(),'OK');
  const pixel=await page.evaluate(()=>{const gl=document.querySelector('canvas').getContext('webgl2');if(!gl)return null;gl.clearColor(1,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);const p=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);return Array.from(p);});
  assert.deepEqual(pixel,[255,0,0,255]);
  console.log(`PASS: Chromium ${browser.version()}, click, WebGL2 readPixels ${pixel}; not a GPU benchmark`);
} finally { await browser.close(); }
