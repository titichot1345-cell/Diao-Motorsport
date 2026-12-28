import {readFile,writeFile} from 'node:fs/promises';
const template=await readFile('scripts/viewer.html','utf8');
const glb=await readFile('assets/S15.glb');
await writeFile('index.html',template.replace('MODEL_DATA',glb.toString('base64')));
