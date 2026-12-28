// Capture Round B stills from the real renderer. Not a performance benchmark.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium: playwright } = require("../.ci/node_modules/playwright");
const { default: chromium } = await import("../.ci/node_modules/@sparticuz/chromium/build/index.js");

const port = 4179;
const origin = `http://127.0.0.1:${port}`;
const shots = [
  {
    file: "/opt/cursor/artifacts/round-b-nordschleife-day.png",
    url: `${origin}/?shot=nordschleife&camera=chase&s=0.03&tod=day&weather=clear`,
  },
  {
    file: "/opt/cursor/artifacts/round-b-spa-chase.png",
    url: `${origin}/?shot=spa-2026&camera=chase&s=steep&tod=day&weather=clear`,
  },
  {
    file: "/opt/cursor/artifacts/round-b-nordschleife-sunset.png",
    url: `${origin}/?shot=nordschleife&camera=chase&s=0.38&tod=sunset&weather=clear`,
  },
];

async function waitForServer() {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(origin);
      if (response.ok) return;
    } catch {
      // Vite is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("vite did not start");
}

await mkdir("/opt/cursor/artifacts", { recursive: true });
let server = null;
try {
  const probe = await fetch(origin);
  if (!probe.ok) throw new Error("not ready");
} catch {
  server = spawn("npx", ["vite", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: new URL("..", import.meta.url).pathname,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

try {
  await waitForServer();
  const browser = await playwright.launch({
    executablePath: await chromium.executablePath(),
    args: chromium.args,
    headless: true,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    page.on("pageerror", (error) => console.error("pageerror", error));
    page.on("console", (msg) => {
      if (msg.type() === "error") console.error("console", msg.text());
    });
    for (const shot of shots) {
      await page.goto(shot.url, { waitUntil: "domcontentloaded", timeout: 180000 });
      await page.waitForFunction(() => document.querySelector("#view")?.dataset.shot === "ready", null, { timeout: 180000 });
      await page.waitForTimeout(400);
      const canvas = page.locator("#view");
      await canvas.screenshot({ path: shot.file });
      const stats = await page.evaluate(() => {
        const canvasEl = document.querySelector("#view");
        return {
          shot: canvasEl.dataset.shot,
          lod: canvasEl.dataset.lod,
          shadows: canvasEl.dataset.shadows,
          width: canvasEl.width,
          height: canvasEl.height,
        };
      });
      assert.equal(stats.shot, "ready");
      assert.equal(stats.shadows, "1");
      const [near, mid, far] = String(stats.lod ?? "0/0/0").split("/").map(Number);
      assert.ok(near + mid + far > 20, `expected visible LOD instances, got ${stats.lod}`);
      console.log(`saved ${shot.file} ${stats.width}x${stats.height} lod ${stats.lod} shadows ${stats.shadows}`);
    }
  } finally {
    await browser.close();
  }
} catch (error) {
  server?.kill("SIGTERM");
  console.error(error);
  process.exit(1);
}
server?.kill("SIGTERM");
process.exit(0);
