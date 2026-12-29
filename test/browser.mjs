import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
function check(){
 const key=(code)=>window.dispatchEvent(new KeyboardEvent('keydown',{code}));
 key('KeyW');key('KeyD');advance(.1);draw();
 if(car.x<=0||car.y<=0||document.querySelector('#gear').textContent!=='D')throw Error('keyboard');
 window.dispatchEvent(new Event('blur'));
 if(input.size)throw Error('input not cleared');
 const gas=document.querySelector('[data-control=gas]');
 const left=document.querySelector('[data-control=left]');
 document.querySelector('#reset').click();
 for(const [i,b] of [gas,left].entries()){
   b.setPointerCapture=()=>{};
   b.dispatchEvent(new PointerEvent('pointerdown',{pointerId:i+1}));
 }
 advance(.1);draw();
 if(car.x>=0||car.y<=0)throw Error('multi input');
 left.dispatchEvent(new PointerEvent('pointercancel',{pointerId:2}));
 if(input.size!==1||!input.has('gas'))throw Error('cancel');
 document.querySelector('#reset').click();
 if(car.distance||input.size)throw Error('reset');
 const buttons=[...document.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
 if(buttons.some((a,i)=>a.left<0||a.right>innerWidth||a.bottom>innerHeight||
   buttons.slice(i+1).some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)))throw Error('layout');
 document.body.dataset.test='pass';
}
const dir=mkdtempSync(tmpdir()+'/drive-');
try{
 const file=dir+'/check.html';
 writeFileSync(file,readFileSync('index.html','utf8')+'<script>('+check.toString()+')()</script>');
 for(const size of ['360,740','820,390','1280,720']){
  const run=spawnSync('google-chrome',['--headless','--window-size='+size,'--user-data-dir='+dir+'/profile','--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:30000});
  if(!run.stdout?.includes('data-test="pass"'))throw Error(size+': '+(run.error||run.stderr));
  console.log('PASS',size);
 }
}finally{rmSync(dir,{recursive:true,force:true})}
