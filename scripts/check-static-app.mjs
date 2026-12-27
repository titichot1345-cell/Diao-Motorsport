import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const required = [
  'index.html',
  'assets/favicon.svg',
  'assets/clay-token.svg',
  'src/ui/main.js',
  'src/ui/hud.js',
  'src/ui/input.js',
  'src/ui/physics-loader.js',
  'src/ui/styles.css',
  'src/physics/index.js',
  'src/physics/params.js',
  'src/physics/forces.js',
];

const missing = required.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
if (missing.length) {
  console.error(`Missing static app files:\n${missing.join('\n')}`);
  process.exit(1);
}

if (fs.existsSync(path.join(ROOT, 'public'))) {
  console.error('A top-level public/ folder would hide the rest of this static app on hosts that serve only public/.');
  process.exit(1);
}

const loader = fs.readFileSync(path.join(ROOT, 'src/ui/physics-loader.js'), 'utf8');
if (loader.includes("'/src/physics/index.js'") || loader.includes('"/src/physics/index.js"')) {
  console.error('physics-loader.js must resolve the physics module relative to import.meta.url, not from the domain root.');
  process.exit(1);
}
if (!loader.includes("new URL('../physics/index.js', import.meta.url)")) {
  console.error('physics-loader.js must load ../physics/index.js relative to import.meta.url.');
  process.exit(1);
}

console.log('PASS: static HUD and physics files are present');
