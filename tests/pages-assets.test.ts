import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { engineAssetUrl } from "../src/audio/samples";
import rosterFile from "../src/data/cars/glb-roster.json";
import expansionPack from "../src/data/tracks/expansion-02-catalog.json";
import formulaPack from "../src/data/tracks/formula-pack-catalog.json";

const ROOT = resolve(".");
const ROOT_ABSOLUTE_ASSET = /(["'`])\/(?:models|audio|assets)\//;

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = resolve(dir, name);
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
    else if (/\.(ts|js|mjs|css|json|html)$/.test(name)) out.push(path);
  }
  return out;
}

describe("GitHub Pages subpath asset URLs", () => {
  it("keeps engine loops relative for root, a project subpath, and a downloaded build", () => {
    const configured = readFileSync(resolve(ROOT, "vite.config.ts"), "utf8");
    expect(configured).toMatch(/base:\s*"\.\/"/);
    expect(engineAssetUrl("formula_loop.ogg", "./")).toBe("./audio/engines/formula_loop.ogg");
    expect(engineAssetUrl("formula_loop.ogg", "/Diao-Motorsport/")).toBe(
      "/Diao-Motorsport/audio/engines/formula_loop.ogg",
    );
    const injected = import.meta.env.BASE_URL || "./";
    const prefix = injected.endsWith("/") ? injected : `${injected}/`;
    expect(engineAssetUrl("formula_loop.ogg")).toBe(`${prefix}audio/engines/formula_loop.ogg`);
  });

  it("stores car and track loader paths without a root-absolute leading slash", () => {
    for (const car of rosterFile.cars) {
      expect(car.url.startsWith("/"), car.url).toBe(false);
      expect(car.url.startsWith("models/cars/")).toBe(true);
    }
    for (const track of [...formulaPack.tracks, ...expansionPack.tracks]) {
      expect(track.visualGlb.startsWith("/"), track.visualGlb).toBe(false);
      expect(track.collisionGlb.startsWith("/"), track.collisionGlb).toBe(false);
    }
  });

  it("does not hardcode root-absolute public asset fetches in src", () => {
    const offenders: string[] = [];
    for (const path of sourceFiles(resolve(ROOT, "src"))) {
      const text = readFileSync(path, "utf8");
      if (ROOT_ABSOLUTE_ASSET.test(text) || /fetch\(\s*["'`]\/(?:models|audio|assets)/.test(text)) {
        offenders.push(path);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("pins the Pages workflow to full action SHAs", () => {
    const workflow = readFileSync(resolve(ROOT, ".github/workflows/build-game.yml"), "utf8");
    const uses = [...workflow.matchAll(/uses:\s*(\S+)/g)].map((match) => match[1]);
    expect(uses.length).toBeGreaterThanOrEqual(6);
    for (const action of uses) expect(action).toMatch(/^[\w./-]+@[0-9a-f]{40}$/);
    expect(workflow).toContain("diao-motorsport-web-build");
    expect(workflow).toContain("dist/models/cars/WEC/E09_Eldrynn_G92.glb");
    expect(workflow).toContain("dist/audio/engines/formula_loop.ogg");
    expect(workflow).toContain("persist-credentials: false");
    expect(workflow).toContain('cancel-in-progress: false');
  });
});
