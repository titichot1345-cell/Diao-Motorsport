// Run the bundled document in Chrome and sample the actual WebGL framebuffer.
import {readFileSync,writeFileSync,rmSync,mkdtempSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
function exercise(){
 const report=document.createElement('pre');
 document.body.prepend(report);
 try{
  for(let i=0;i<5;i++){
   $('events').children[i].click();
   $('start').click();
   if(!stage||$('track3d').hidden||eventId!==i)throw Error('3D unavailable on course '+i);
   const gl=renderer.getContext();
   count=0;
   window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));
   for(let t=0;t<180;t++)step(1/120);
   window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));
   if(!(player.s>5))throw Error('No acceleration');
   scene();
   const pixels=new Uint8Array(4*gl.drawingBufferWidth*gl.drawingBufferHeight);
   gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   const colors=new Set(new Uint32Array(pixels.buffer));
   if(colors.size<12||gl.getError()!==0)throw Error('Render failed '+i+' colors '+colors.size);
   $('camera').click();scene();
   if(look!==1)throw Error('Camera control');
   $('pause').click();$('back').click();
   if(mode!=='menu')throw Error('Menu not restored');
   report.textContent+=' '+i+'='+colors.size;
  }
  $('solo').click();$('start').click();
  if(!stage||rivals.length)throw Error('Solo grid');
  count=0;player.s=tracks[eventId][2]/3+1;step(1/120);scene();
  if(!$('pos').textContent.includes('S1 ')||!$('time').textContent.includes('PB '))throw Error('Trial HUD');
  reference=[1,2,3];trace=Array.from({length:31},(_,i)=>[i*600,0]).flat();
  elapsed=2;player.s=0;scene();
  if(!stage.world.getObjectByName('PB Ghost').visible||!$('time').textContent.includes('ตาม 120'))throw Error('Ghost playback');
  $('pause').click();$('back').click();$('cup').click();
  if($('table').hidden||$('table').querySelectorAll('.scores div').length!==8)throw Error('Cup menu');
  $('start').click();count=0;laps=1;player.s=2*tracks[0][2]-.1;player.v=40;
  step(1/120);scene();
  if(mode!=='done'||$('next').hidden||$('results').hidden||season.length!==1)throw Error('Cup results');
  $('next').click();
  if(mode!=='menu'||eventId!==1||car!=='F1')throw Error('Cup progression');
  report.dataset.status='passed';
 }catch(error){report.textContent+=' '+error.stack;report.dataset.status='failed'}
}
const tmp=mkdtempSync(join(tmpdir(),'diao-'));
try{
 const path=join(tmp,'race.html');
 writeFileSync(path,readFileSync('index.html','utf8')+'<script>('+exercise.toString()+')()</script>');
 for(const size of ['860,480','390,844']){
  const r=spawnSync(process.env.CHROME||'google-chrome',['--headless','--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size='+size,'--user-data-dir='+join(tmp,'profile-'+size),'--dump-dom',pathToFileURL(path).href],{encoding:'utf8',timeout:90000,maxBuffer:6000000});
  const result=r.stdout?.match(/<pre data-status="(.*?)">([\s\S]*?)<\/pre>/);
  console.log(size,result?.[2]);
  if(result?.[1]!=='passed')throw Error(String(r.error||r.stderr?.slice(-1200)||'Missing WebGL result'));
 }
}finally{rmSync(tmp,{recursive:true,force:true})}
