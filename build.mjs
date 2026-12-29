import fs from 'node:fs';
const read=p=>fs.readFileSync('src/'+p,'utf8');
const html=read('shell.html').replace('/* GAME */',()=>['core.js','app.js','render.js'].map(read).join('\n'));
if(process.argv.includes('--check')){
 if(html!==fs.readFileSync('index.html','utf8'))throw Error('Rebuild index.html');
}else fs.writeFileSync('index.html',html);
