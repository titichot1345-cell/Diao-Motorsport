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
  verify(world&&renderer&&!surface.hidden&&THREE.REVISION==='160','WebGL unavailable');
  const gl=renderer.getContext(),pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
  for(let i=0;i<4;i++){
   render(game);
   if(i<3){
    gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    verify(new Set(new Uint32Array(pixels.buffer)).size>10&&gl.getError()===0,'blank '+i);
    if(i<2){
     const focus=new THREE.Vector3(0,.55,0).project(world.camera);
     verify(Math.abs(focus.x)<.01&&Math.abs(focus.y)<.98&&Math.abs(focus.z)<1,'vehicle projection');
    }
   }else verify(surface.hidden,'overhead');
   $('cam').click();
  }
  render(game);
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
  $('drag').click();$('start').click();
  const pad=$('slider'),box=pad.getBoundingClientRect();
  verify(box.width>0&&box.right<button('reverse').getBoundingClientRect().left,'slider fit');
  pad.setPointerCapture=()=>{};
  press('gas',4);
  const slide=(type,x)=>pad.dispatchEvent(new PointerEvent(type,{pointerId:3,clientX:box.left+box.width*x}));
  slide('pointerdown',.68);verify(axis>.4&&axis<.6&&active('gas'),'analog steering');
  for(let j=0;j<50;j++)tick();
  verify(game.cars[0].steer>0,'steer right');
  slide('pointermove',.1);verify(axis<-.9,'steer left');
  slide('pointercancel',.1);verify(axis===0&&active('gas'),'cancel steering');
  $('reset').click();verify(game.cars[0].pitch===0&&game.cars[0].roll===0,'reset suspension');
  $('pause').click();$('back').click();
  for(const m of ['time','race']){
   document.querySelector('[data-track="1"]').click();choose(m);$('assist').click();$('start').click();press('gas',1);
   let seen=false;
   for(let j=0;j<24000&&state==='play';j++){
    tick();if(j%1800===0){render(game);hud();verify(!failed&&world,"renderer");if(game.ghost&&world.scene.children.at(-1).visible)seen=true}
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
  const r=spawnSync('google-chrome',['--headless','--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size='+size,'--user-data-dir='+dir+'/profile','--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:90000,maxBuffer:4000000});
  if(!r.stdout?.includes('data-pass="ok"'))throw Error(size+' '+(r.stdout?.match(/data-failure="[^"]*/)?.[0]||r.error||r.stderr));
  console.log('PASS',size);
 }
}finally{rmSync(dir,{recursive:true,force:true})}
