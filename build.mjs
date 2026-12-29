import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
const output=read('template.html')
 .replace('/*THREE_LIBRARY*/',()=> '/*\n'+read('vendor/LICENSE')+'*/\n'+read('vendor/three.min.js'))
 .replace('/*RACE_SCENE*/',()=>read('scene.js'));
if(process.argv.includes('--check')){
 if(output!==read('index.html'))throw Error('Run node build.mjs');
}else writeFileSync('index.html',output);
