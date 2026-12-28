import { readdir, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { dirname } from 'node:path';

await rm('dist', {recursive:true, force:true});
const outputs = [];
for (const path of await readdir('src', {recursive:true})) {
  if (!/\.[jt]s$/.test(path)) continue;
  const dest = 'dist/' + path.replace(/\.ts$/, '.js');
  const source = await readFile('src/' + path, 'utf8');
  const code = path.endsWith('.ts') ? stripTypeScriptTypes(source).replace(/\.ts(["'])/g, '.js$1') : source;
  await mkdir(dirname(dest), {recursive:true});
  await writeFile(dest, code);
  outputs.push(dest);
}
for (const dest of outputs) {
  await import('../' + dest);
}
