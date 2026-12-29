import {readFileSync,writeFileSync} from 'node:fs';
const read=file=>readFileSync(file,'utf8');
const code=['motion','input','view'].map(name=>read('src/'+name+'.js')).join('\n');
const html=read('src/shell.html').replace('/* SOURCE */',()=>code);
if(process.argv.includes('--check')){
 if(html!==read('index.html'))throw Error('Rebuild with node build.mjs');
}else writeFileSync('index.html',html);
