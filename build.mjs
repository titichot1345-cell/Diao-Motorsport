import fs from 'node:fs';
const read=p=>fs.readFileSync('src/'+p,'utf8');
const html=read('shell.html').replace('/* GAME */',()=>[fs.readFileSync('vendor/three.min.js','utf8'),'\n;/*'+fs.readFileSync('vendor/LICENSE','utf8')+'*/',['core.js','weekend.js','app.js','flat.js','online.js','racecraft.js','render.js'].map(read).join('\n')].join('\n'));
if(process.argv.includes('--check')){
 if(html!==fs.readFileSync('index.html','utf8'))throw Error('Rebuild index.html');
}else fs.writeFileSync('index.html',html);
