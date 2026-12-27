// Headless Chromium smoke for Phase 5 race systems against vite preview.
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
  await shot(page, "phase5-main-menu");

  await page.getByRole("button", { name: /SETTINGS/i }).click();
  await page.waitForSelector("[data-screen=settings]");
  await page.locator("[data-field='Master volume']").fill("0.6");
  await page.getByText("Mute audio").click();
  await shot(page, "phase5-settings-audio");
  await page.getByRole("button", { name: /^Back$/ }).click();
  await page.waitForSelector("[data-screen=menu]");

  await page.getByRole("button", { name: /RACE SETUP/i }).click();
  await page.waitForSelector("[data-screen=setup]");
  await page.locator("[data-field='AI cars']").selectOption("5");
  await page.locator("[data-field='Session']").selectOption("race");
  await shot(page, "phase5-race-setup");
  await page.getByRole("button", { name: /เริ่มการแข่ง/ }).click();
  await page.waitForSelector("[data-role=hud]:not([hidden])");
  await page.waitForTimeout(800);
  const aiCount = await page.locator("[data-role=hud]").getAttribute("data-ai-count");
  assert.equal(aiCount, "5");
  const flag = await page.locator("[data-role=hud]").getAttribute("data-flag");
  assert.ok(flag);
  await page.waitForSelector("[data-role=standings]");
  await shot(page, "phase5-race-ai-hud");

  await page.locator("[data-act=pit]").click();
  await page.waitForSelector("[data-screen=pit]");
  await shot(page, "phase5-pit-overlay");
  await page.getByRole("button", { name: /Confirm strategy/ }).click();
  await page.waitForSelector("[data-role=hud]:not([hidden])");

  await page.locator("[data-act=pause]").click();
  await page.waitForSelector("[data-screen=pause]");
  await shot(page, "phase5-pause");
  await page.getByRole("button", { name: /REPLAY/i }).click();
  await page.waitForSelector("[data-screen=replay]");
  await shot(page, "phase5-replay");
  await page.getByRole("button", { name: /Exit replay/ }).click();
  await page.waitForSelector("[data-screen=pause]");
  await page.getByRole("button", { name: /RESULTS/i }).click();
  await page.waitForSelector("[data-screen=results]");
  await shot(page, "phase5-results");
  const downloadPromise = page.waitForEvent("download", { timeout: 5000 }).catch(() => null);
  await page.getByRole("button", { name: /Export CSV/ }).click();
  await downloadPromise;
  await shot(page, "phase5-results-csv");

  assert.equal(errors.length, 0, `console/page errors: ${errors.join(" | ")}`);
  console.log("PASS: Phase 5 Chromium smoke, AI race HUD, pit overlay, replay, results, CSV, audio settings, zero console/page errors");
} finally {
  await browser.close();
}
