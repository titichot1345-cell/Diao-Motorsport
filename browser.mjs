import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
function check(){
 function verify(ok,msg){if(!ok)throw Error(msg)}
 try{
  const choose=(k)=>document.querySelector('[data-mode="'+k+'"]').click();
  const button=k=>document.querySelector('[data-key="'+k+'"]');
  function press(k,i){
   const b=button(k);b.setPointerCapture=()=>{};
   b.dispatchEvent(new PointerEvent('pointerdown',{pointerId:i}));
  }
  choose('free');$('manual').click();$('info').click();$('start').click();
  const controls=[...document.querySelectorAll('#hud button,#dash')].map(el=>el.getBoundingClientRect());
  verify(!controls.some((a,i)=>a.left<0||a.right>innerWidth||a.bottom>innerHeight||
   controls.slice(i+1).some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)),'controls overlap');
  press('gas',1);press('left',2);
  for(let j=0;j<90;j++)tick();
  verify(game.cars[0].h<0&&game.cars[0].u>0,'drive');
  button('left').dispatchEvent(new PointerEvent('pointercancel',{pointerId:2}));
  verify(active('gas')&&!active('left'),'cancel');
  window.dispatchEvent(new Event('blur'));verify(state==='pause'&&!active('gas'),'pause');
  $('resume').click();$('reset').click();verify(game.cars[0].u===0,'reset');
  $('pause').click();$('back').click();
  for(const m of ['time','race']){
   choose(m);$('assist').click();$('start').click();press('gas',1);
   let seen=false;
   for(let j=0;j<24000&&state==='play';j++){
    tick();if(j%360===0){render(game);hud();if(game.ghost)seen=true}
   }
   verify(state==='done'&&Number.isFinite(record()),'finish '+m);
   if(m==='time')verify(seen,'ghost');
   $('back').click();
  }
  document.body.dataset.pass='ok';
 }catch(error){document.body.dataset.failure=error.stack}
}
const dir=mkdtempSync(tmpdir()+'/diao-');
try{
 const file=dir+'/test.html';
 writeFileSync(file,readFileSync('index.html','utf8').replace('</script>', ';</script><script>('+check.toString()+')()</script>'));
 for(const size of ['360,740','820,390','1280,720']){
  const r=spawnSync('google-chrome',['--headless','--window-size='+size,'--user-data-dir='+dir+'/profile','--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:45000});
  if(!r.stdout?.includes('data-pass="ok"'))throw Error(size+' '+(r.stdout?.match(/data-failure="[^"]*/)?.[0]||r.error||r.stderr));
  console.log('PASS',size);
 }
}finally{rmSync(dir,{recursive:true,force:true})}
