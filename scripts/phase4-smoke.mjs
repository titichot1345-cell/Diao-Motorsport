// Headless Chromium smoke for Phase 4 screens, cameras, MFD, and mobile viewport.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium: playwright } = require("../.ci/node_modules/playwright");
const { default: chromium } = await import("../.ci/node_modules/@sparticuz/chromium/build/index.js");

const ARTIFACT_DIR = "/opt/cursor/artifacts";
mkdirSync(ARTIFACT_DIR, { recursive: true });

const browser = await playwright.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args,
  headless: true,
});

const errors = [];
function attach(page) {
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
}

async function shot(page, name) {
  await page.screenshot({ path: `${ARTIFACT_DIR}/${name}.png`, fullPage: true });
}

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  attach(page);
  await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  await page.waitForSelector("[data-screen=menu]");
  await shot(page, "phase4-main-menu");

  await page.getByRole("button", { name: /GARAGE/i }).click();
  await page.waitForSelector("[data-screen=garage]");
  const carCount = await page.locator("[data-role=car-grid]").getAttribute("data-count");
  assert.equal(carCount, "12");
  const cards = await page.locator("[data-car-id]").count();
  assert.equal(cards, 12);
  await shot(page, "phase4-garage-12-cars");

  await page.getByRole("button", { name: /ตั้งค่าการแข่ง/ }).click();
  await page.waitForSelector("[data-screen=setup]");
  await shot(page, "phase4-race-setup");

  await page.getByRole("button", { name: /เริ่มการแข่ง/ }).click();
  await page.waitForSelector("[data-role=hud]:not([hidden])");
  await page.waitForTimeout(400);
  await shot(page, "phase4-race-chase");

  await page.locator("[data-act=camera]").click();
  await page.waitForFunction(() => document.querySelector("[data-role=hud]")?.getAttribute("data-camera") === "tv");
  await shot(page, "phase4-race-broadcast");

  await page.locator("[data-act=camera]").click();
  await page.waitForFunction(() => document.querySelector("[data-role=hud]")?.getAttribute("data-camera") === "cockpit");
  await shot(page, "phase4-race-cockpit");

  const mfdBefore = await page.locator("[data-role=hud]").getAttribute("data-mfd");
  await page.locator("[data-act=mfd]").click();
  await page.waitForFunction(
    (before) => document.querySelector("[data-role=hud]")?.getAttribute("data-mfd") !== before,
    mfdBefore,
  );
  await shot(page, "phase4-mfd-cycled");
  await page.close();

  const mobile = await browser.newPage({ viewport: { width: 844, height: 390 } });
  attach(mobile);
  await mobile.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  await mobile.waitForSelector("[data-screen=menu]", { timeout: 15000 });
  await shot(mobile, "phase4-mobile-menu");
  await mobile.getByRole("button", { name: /QUICK RACE/i }).click();
  await mobile.waitForSelector("[data-role=hud]:not([hidden])");
  await mobile.waitForTimeout(400);
  await shot(mobile, "phase4-mobile-race");

  assert.equal(errors.length, 0, `console/page errors: ${errors.join(" | ")}`);
  console.log("PASS: Phase 4 Chromium smoke, 12-car garage, cameras, MFD, mobile viewport, zero console/page errors");
} finally {
  await browser.close();
}
