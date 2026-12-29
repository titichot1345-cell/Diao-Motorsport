const $=id=>document.getElementById(id);
let course=0,mode='race',assist=true,audioOn=false,details=false,state='menu',game,acc=0;
let analog=false,axis=0,finger=null;
const names=['North Loop','Switchback'],keys=new Set(),touch=new Map();
const active=k=>keys.has(k)||[...touch.values()].includes(k);
const fmt=t=>{const n=Math.round(t*100);return Math.floor(n/6000)+':'+(n%6000/100).toFixed(2).padStart(5,'0')};
const key=()=>'diao07-'+setupKey()+'-'+Number(sequential)+'-'+weather+'-'+(grid?.join('')||'default')+'-'+course+'-'+mode+'-'+Number(assist);
function record(){
 try{const n=Number(localStorage.getItem(key()));if(n>0&&Number.isFinite(n))return n}catch{}
 return Infinity;
}
function menu(){
 if(mode==='online')leaveNetwork();
 clear();disposeWorld();state='menu';mute();$('home').hidden=false;$('hud').hidden=$('cover').hidden=true;
 grid=null;duel=null;
 if(mode==='cup')course=min(season.length,routes.length-1);
 const t=circuit(course);
 $('track').textContent=names[course];$('length').textContent=Math.round(t.length)+' m';
 $('route').setAttribute('d','M'+t.line.map(a=>a.x+','+a.y).join('L')+'Z');
 for(const b of document.querySelectorAll('[data-track]'))b.classList.toggle('on',+b.dataset.track===course);
 for(const b of document.querySelectorAll('[data-mode]'))b.classList.toggle('on',b.dataset.mode===mode);
 for(const [id,on] of Object.entries({manual:!assist,assist,sound:audioOn,info:details,drag:analog,arrows:!analog}))$(id).classList.toggle('on',on);
 $('sound').textContent='เสียง '+(audioOn?'เปิด':'ปิด');
 $('info').textContent='ข้อมูลรถ '+(details?'เปิด':'ปิด');
 $('desc').textContent={qual:'จับเวลา 1 รอบเทียบ AI แยกวิ่ง แล้วใช้ผลจัดกริดแข่งจริง',cup:'แข่ง 2 สนาม สนามละ 3 รอบ · ตั้งรถแล้วต้องแข่งใหม่',enduro:'5 รอบ ต้องกด PIT ก่อนจบรอบ 4 เพื่อเข้าพิตหนึ่งครั้งช่วงต้นรอบถัดไป มิฉะนั้นถูกตัดสิทธิ์',duel:'คนละ 1 รอบ ผลัดกันเล่น ผู้เล่นสองเห็นรถเงาของผู้เล่นแรก',race:'แข่ง 3 รอบกับ AI 3 คัน · เริ่มจากอันดับ 4',time:'จับเวลา 3 รอบ · ไล่รถเงารอบเร็วที่สุดและดูส่วนต่างเวลา',free:'ซ้อมได้ไม่จำกัด · เปิดข้อมูลรถเพื่อดูแรงกดล้อ'}[mode];
 $('hint').textContent=assist?'กดเร่งค้างให้รถตามแนวโค้งและช่วยเบรก กดซ้ายหรือขวาเพื่อเลือกไลน์แซง':'ควบคุมเองทั้งหมด แตะเลี้ยวสั้น ๆ และเบรกก่อนเข้าโค้ง';
 weekendMenu();
 if(analog)$('hint').textContent='ลากแถบซ้ายเพื่อปรับมุม ปล่อยนิ้วเพื่อคืนกลาง'+(assist?' · ระบบช่วยเข้าโค้ง':'');
 $('record').textContent=mode==='free'?'ทดสอบอิสระ':(mode==='time'?'รอบเร็วสุด ':'เวลารวมดีสุด ')+(isFinite(record())?fmt(record()):'—');
}
for(const b of document.querySelectorAll('[data-track]'))b.onclick=()=>{course=+b.dataset.track;menu()};
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;menu()};
$('assist').onclick=()=>{assist=true;menu()};$('manual').onclick=()=>{assist=false;menu()};
$('sound').onclick=()=>{audioOn=!audioOn;menu()};$('info').onclick=()=>{details=!details;menu()};
let audio,motor,gain;
function mute(){if(gain)gain.gain.value=0}
function engine(){
 if(!audioOn)return;
 try{
  if(!audio){
   audio=new AudioContext();motor=audio.createOscillator();gain=audio.createGain();
   motor.type='triangle';gain.gain.value=0;motor.connect(gain).connect(audio.destination);motor.start();
  }
  audio.resume().catch(()=>{});
 }catch{audioOn=false}
}
$('arrows').onclick=()=>{analog=false;menu()};
$('drag').onclick=()=>{analog=true;menu()};
function setAxis(value){
 axis=abs(value)<.05?0:clamp(value,-1,1);
 $('thumb').style.left=(50+axis*37)+'%';
}
const slider=$('slider');
slider.onpointermove=e=>{
 if(e.pointerId!==finger)return;
 const box=slider.getBoundingClientRect();
 setAxis((e.clientX-box.left-box.width/2)/(.37*box.width));
};
slider.onpointerdown=e=>{
 if(!analog||state!=='play'||finger!==null)return;
 e.preventDefault();slider.setPointerCapture(e.pointerId);finger=e.pointerId;
 slider.onpointermove(e);
};
slider.onpointercancel=slider.onlostpointercapture=slider.onpointerup=e=>{
 if(e.pointerId===finger){finger=null;setAxis(0)}
};
function clear(){
 finger=null;setAxis(0);
 keys.clear();touch.clear();
 for(const b of document.querySelectorAll('[data-key]'))b.classList.remove('pressed');
}
function start(){
 calibration.brakeScale=mode==='free'?practiceBrake:1;
 calibration.launch=mode==='free'?practiceLaunch:.762;
 if(mode!=='online')disconnect();
 $('reset').hidden=mode==='online';
 $('pause').textContent=mode==='online'?'ออก':'Ⅱ พัก';
 clear();disposeWorld();if(mode==='cup'&&season.length===routes.length){season=[];course=0;saveCup()}
 game=session(course,mode,weather,grid);configureRun();prepareRace();if(mode==='duel'&&duel)game.ghost=duel.path;
 game.path=[];game.frame=0;state='play';acc=0;last=null;engine();
 slider.hidden=!analog;$('arrowsPad').hidden=analog;
 $('home').hidden=$('cover').hidden=true;$('hud').hidden=false;$('stats').hidden=!details;
 render(game);hud();
}
function finish(done){
 if(state!=='play')return;
 clear();mute();state=done?'done':'pause';
 const p=game.cars[0],position=rank(game);
 $('cover').hidden=false;$('resume').hidden=done;
 $('status').textContent=names[course]+' / '+mode.toUpperCase();
 $('title').textContent=done?(mode==='time'||mode==='duel'||mode==='qual'?'จบการจับเวลา':'เข้าเส้นชัยอันดับ '+position+' / 4'):'พักการขับ';
 $('service').hidden=done||mode!=='enduro'||!!p.stops||!!p.pit;
 $('service').value=p.nextTyre||'street';
 const rows=['เวลารวม '+fmt(game.time),...p.times.map((v,i)=>'รอบ '+(i+1)+'   '+fmt(v))];
 if(mode==='time'){
  p.times.forEach((time,i)=>{
   const a=p.splits.slice(i*3,i*3+3);
   rows.push('L'+(i+1)+' · '+a.map((s,j)=>'S'+(j+1)+' '+(s-(a[j-1]||0)).toFixed(2)).join(' / '));
  });
 }
 if(mode==='online'){
  $('title').textContent=done?(p.finished&&game.cars[1].finished?'เสมอ':p.finished?'ชนะ · P1':'แพ้ · P2'):'ยุติการแข่งขัน';
  $('resume').hidden=$('retry').hidden=$('watch').hidden=$('csv').hidden=true;
  $('result').textContent=rows.join('\n');
  if(!done){sendNet(['exit']);disconnect()}
  return;
 }
 if(done&&p.times.length)rows.push('เร็วสุด '+fmt(min(...p.times))+' · ความเร็วสูงสุด '+Math.round(game.topSpeed)+' กม./ชม.');
 finishWeekend(p,rows,done);
 if(done&&!p.dq&&mode!=='duel'&&mode!=='cup'){
  const value=mode==='time'?min(...p.times):game.time;
  if(game.invalid||game.strategyChanged)rows.push('ตั้งรถหรือเปลี่ยนแผนระหว่างแข่ง จึงไม่บันทึกสถิติ');
  else if(value<record()){
   try{localStorage.setItem(key(),String(value));rows.push('สถิติใหม่ '+fmt(value))}
   catch{rows.push('เบราว์เซอร์ไม่อนุญาตให้เก็บสถิติ')}
  }else rows.push('สถิติเดิม '+fmt(record()));
 }
 $('result').textContent=rows.join('\n');
}
function reset(){
 if(mode==='online'||state!=='play'||game.count>0)return;
 const c=game.cars[0],i=c.index;
 if(c.pit)return;
 const tyres=c.wheels.map(w=>({temp:w.temp,wear:w.wear}));
 Object.assign(c,pose(game.t,i),suspension(),{z:elevation(game.t,i*game.t.ds),shift:0,rpm:950,progress:i*game.t.ds,u:0,v:0,r:0,steer:0,gear:1,offset:0,hit:0,ax:0,ay:0});
 c.wheels.forEach((w,i)=>Object.assign(w,tyres[i],{road:c.z}));game.invalid=true;clear();
}
$('start').onclick=$('retry').onclick=start;$('back').onclick=menu;
$('cam').onclick=()=>changeView();$('pause').onclick=()=>finish(false);
$('reset').onclick=reset;$('resume').onclick=()=>{if(state==='pause'){state='play';last=null;engine();$('cover').hidden=true}};
const mapping={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',KeyX:'reverse'};
window.addEventListener('keydown',e=>{
 if(e.repeat)return;
 if(e.code==='KeyP'||e.code==='Escape'){if(state==='pause'&&mode!=='online')$('resume').click();else finish(false);return}
 if(state!=='play')return;
 if(e.code==='KeyR')reset();
 if(e.code==='KeyI')requestPit();
 if(e.code==='KeyQ'||e.code==='KeyE')shiftGear(game.cars[0],e.code==='KeyE'?1:-1);
 if(mapping[e.code]){e.preventDefault();keys.add(mapping[e.code])}
});
window.addEventListener('keyup',e=>keys.delete(mapping[e.code]));
for(const b of document.querySelectorAll('[data-key]')){
 b.onpointerdown=e=>{
  if(state!=='play')return;
  e.preventDefault();b.setPointerCapture(e.pointerId);touch.set(e.pointerId,b.dataset.key);b.classList.add('pressed');
 };
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
  touch.delete(e.pointerId);if(!active(b.dataset.key))b.classList.remove('pressed');
 };
}
window.addEventListener('blur',()=>finish(false));
document.addEventListener('visibilitychange',()=>{if(document.hidden)finish(false)});
function tick(){
 const pad=padInput();
 const controls=[axis||pad?.turn||(Number(active('right'))-Number(active('left'))),active('gas')||pad?.gas,active('brake')||pad?.brake,active('reverse')||pad?.reverse].map(v=>Number(v)||0);
 if(mode==='online')return onlineTick(controls);
 const cmd=command(game,...controls,assist);
 const p=game.cars[0],lap=p.lap;
 capture();
 if((mode==='time'||mode==='duel')&&game.count<=0&&game.frame++%12===0&&game.path.length<6000){
  game.path.push({x:p.x,y:p.y,h:p.h,steer:p.steer,z:p.z,pitch:p.pitch,roll:p.roll,progress:p.progress-p.lap*game.t.length,id:1});
 }
 simulate(game,cmd);game.topSpeed=max(game.topSpeed,hypot(p.u,p.v)*3.6);
 if(mode==='time'&&p.lap!==lap){
  if(!game.invalid&&game.path.length<6000)saveFastLap(p);
  game.path=[];game.frame=0;
 }
 if(game.cars[0].finished)finish(true);
}
function hud(){
 const p=game.cars[0],t=game.t;
 $('timing').innerHTML=(game.cars.length>1&&mode!=='qual'?'P'+rank(game)+'/'+game.cars.length+' · ':'')+(mode==='free'?'FREE':'LAP '+min(p.lap+1,game.goal)+'/'+game.goal)+'<br>'+fmt(p.finished?p.times.at(-1):game.time-p.last)+(mode==='free'?'':' · S'+p.gate);
 $('dash').innerHTML='<strong>'+Math.round(hypot(p.u,p.v)*3.6)+'</strong> km/h<br>'+(p.gear||'R')+' · '+Math.round(p.rpm)+' rpm<i style="width:'+clamp(p.rpm/73,0,100)+'%;background:'+(p.rpm>6700?'#ff3653':'#ff743e')+'"></i>';
 const raceNote=sessionStatus(p);raceDisplay(p);
 const note=game.count>0?Math.ceil(game.count):game.time<.8?'GO!':raceNote|| (p.hit?'ชน':abs(p.offset)>7?'หลุดทาง':cos(p.h-t.at(p.index).h)<0?'ย้อนทาง':!assist&&p.u>t.at(p.index+4).limit?'เบรก':'');
 $('note').hidden=!note;$('note').textContent=note;
 if(details)$('stats').textContent='STEER '+(p.steer*180/PI).toFixed(1)+'°\nAX '+(p.ax/9.81).toFixed(2)+' g\nAY '+(p.ay/9.81).toFixed(2)+' g\nPITCH '+(p.pitch*180/PI).toFixed(1)+'°\nROLL '+(p.roll*180/PI).toFixed(1)+'°\nZ '+Math.round((p.z-elevation(t,p.progress))*1000)+' mm\n'+p.wheels.map((w,i)=>['FL','FR','RL','RR'][i]+' '+Math.round(w.load)+' N '+Math.round(w.travel*1000)+' mm '+Math.round(w.temp)+'°').join('\n');
 if(gain&&audioOn&&state==='play'){
  motor.frequency.setTargetAtTime(40+p.rpm/35,audio.currentTime,.04);
  gain.gain.value=active('gas')?.045:.018;
 }
}
let last=null;
function frame(now){
 if(state==='play'){
  if(last!==null)acc+=min(.1,(now-last)/1000);
  last=now;
  while(acc+1e-12>=dt&&state==='play'){tick();acc-=dt}
  if(!limited||now-lastPaint>=32||state!=='play'){lastPaint=now;render(game);hud()}
 }else if(state==='replay')replayFrame(now);
 requestAnimationFrame(frame);
}


$('weather').onchange=e=>{weather=e.target.value;menu()};
$('limit').onclick=()=>{limited=!limited;menu()};
$('pit').onclick=requestPit;
$('watch').onclick=()=>{
 previousState=state;state='replay';$('cover').hidden=$('hud').hidden=true;$('replay').hidden=false;
 $('seek').max=game.samples.length-1;cursor=0;playing=true;playTime=performance.now();
};
$('exitReplay').onclick=closeReplay;
$('replayCam').onclick=changeView;
$('play').onclick=()=>{if(cursor>=game.samples.length-1)cursor=0;playing=!playing};
$('seek').oninput=e=>{cursor=+e.target.value;playing=false};
$('csv').onclick=csvExport;

$('auto').onclick=()=>{sequential=false;menu()};
$('sequential').onclick=()=>{sequential=true;menu()};
$('higher').onclick=()=>shiftGear(game.cars[0],1);
$('lower').onclick=()=>shiftGear(game.cars[0],-1);
