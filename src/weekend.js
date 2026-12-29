// Session rules and recordings. Runs offline without a backend.
let sequential=false,weather='dry',grid=null,duel=null,season=[],limited=false,lastPaint=0;
const points=[12,8,5,3],driver=id=>id?'AI '+id:'คุณ';
const isOrder=row=>Array.isArray(row)&&row.length===4&&[0,1,2,3].every(i=>row.includes(i));
try{
 const data=JSON.parse(localStorage.getItem('diao07-cup'));
 if(Array.isArray(data)&&data.length<=routes.length&&data.every(isOrder))season=data;
}catch{}
function saveCup(){
 try{localStorage.setItem('diao07-cup',JSON.stringify(season));return true}catch{return false}
}
function scores(){
 const rows=points.map((_,id)=>({id,total:season.reduce((sum,r)=>sum+points[r.indexOf(id)],0)}));
 return rows.sort((a,b)=>b.total-a.total||season.at(-1).indexOf(a.id)-season.at(-1).indexOf(b.id))
  .map((v,i)=>(i+1)+'. '+driver(v.id)+'   '+v.total+' คะแนน').join('\n');
}
function weekendMenu(){
 const cup=mode==='cup',complete=season.length===routes.length;
 for(const b of document.querySelectorAll('[data-track]'))b.disabled=cup;
 $('cupTable').hidden=!cup;
 $('cupTable').textContent=season.length?'ผลสะสม '+season.length+'/'+routes.length+'\n'+scores():'เก็บคะแนน 12 / 8 / 5 / 3 ตามอันดับ';
 $('start').textContent=cup?(complete?'เริ่มฤดูกาลใหม่':'สนามที่ '+(season.length+1)+' · เริ่มแข่ง'):mode==='duel'?'ผู้เล่น 1 · เริ่มขับ':'เริ่มขับ　↗';
 $('record').hidden=cup||mode==='duel';
 $('auto').classList.toggle('on',!sequential);
 $('sequential').classList.toggle('on',sequential);
 $('weather').value=weather;
 $('limit').textContent=limited?'30 FPS':'ตามจอ';
}
function configureRun(){
 game.cars[0].manual=sequential;
 $('shifts').hidden=!sequential;
 $('pit').hidden=mode!=='enduro';
 $('pit').disabled=false;
 $('pit').textContent='PIT';
 $('pit').classList.remove('on');
 $('next').hidden=true;
 $('retry').hidden=false;
 $('replay').hidden=true;
 game.samples=[];game.steps=0;
}
function requestPit(){
 if(state!=='play'||mode!=='enduro')return;
 const c=game.cars[0];
 if(c.pit||c.stops)return;
 if(c.lap===game.goal-1&&c.progress-c.lap*game.t.length>24)return;
 c.requested=!c.requested;
}
function sessionStatus(p){
 let note='';
 if(mode==='enduro'){
  const missed=p.lap===game.goal-1&&p.progress-p.lap*game.t.length>24;
  $('pit').disabled=!!(p.stops||p.pit||missed);
  $('pit').textContent=p.stops?'PIT ✓':p.requested?'PIT ●':'PIT';
  $('pit').classList.toggle('on',p.requested);
  if(p.pit)note=p.pit.wait?'บริการ '+p.pit.wait.toFixed(1)+' s':'พิต · จำกัด 50';
  else if(!p.stops&&missed)note='พลาดพิต · DQ';
  else if(!p.stops&&p.lap>=3&&!p.requested)note='กด PIT ก่อนจบรอบ 4';
  else if(p.requested)note='จองพิตแล้ว';
 }
 if(game.vsc)note='VSC · 60 km/h · '+Math.ceil(game.vsc);
 const tyre=100*(1-p.wheels.reduce((s,w)=>s+w.wear,0)/4);
 $('conditions').textContent=(p.wet>.1?'เปียก '+Math.round(100*p.wet)+'%':'แห้ง')+
  (mode==='enduro'?' · น้ำมัน '+Math.round(p.fuel)+'% · ยาง '+Math.round(tyre)+'%':'')+
  (p.damage>1?' · เสียหาย '+Math.round(p.damage)+'%':'');
 return note;
}
function finishWeekend(p,rows,done){
 $('retry').hidden=false;$('next').hidden=true;
 $('watch').hidden=$('csv').hidden=game.samples.length<2;
 if(!done)return;
 const places=order(game);
 function next(label,action){
  $('next').hidden=false;$('next').textContent=label;
  $('next').onclick=action;
 }
 if(mode==='qual'){
  const result=game.invalid?[1,2,3,0]:places;
  $('title').textContent='ออกตัว P'+(result.indexOf(0)+1);
  rows.push('กริด · '+result.map(driver).join(' / '));
  next('เข้าแข่ง 3 รอบ',()=>{grid=result;mode='race';start()});
 }
 if(mode==='duel'){
  if(game.invalid){$('title').textContent='ต้องขับใหม่โดยไม่ตั้งรถ';return}
  if(!duel){
   $('title').textContent='ผู้เล่น 1 จบรอบ';
   next('ส่งเครื่องให้ผู้เล่น 2',()=>{duel={time:p.finished,path:game.path};start()});
  }else{
   const diff=p.finished-duel.time;
   $('title').textContent=abs(diff)<.005?'เสมอ':'ผู้เล่น '+(diff<0?2:1)+' ชนะ';
   rows.push('ผู้เล่น 1  '+fmt(duel.time),'ผู้เล่น 2  '+fmt(p.finished),'ห่างกัน '+abs(diff).toFixed(2)+' วินาที');
   $('retry').hidden=true;next('แข่งใหม่ทั้งคู่',()=>{duel=null;start()});
  }
 }
 if(mode==='enduro'){
  rows.push('พิต '+p.stops+' ครั้ง · ความเสียหาย '+Math.round(p.damage)+'%');
  if(p.dq){$('title').textContent='DQ · ไม่ได้เข้าพิต';return}
 }
 if(mode==='cup'){
  if(game.invalid){$('title').textContent='ตั้งรถแล้ว · กรุณาแข่งใหม่';return}
  if(season.length===course)season.push(places);
  if(!saveCup())rows.push('เก็บผลได้เฉพาะขณะเปิดเกม');
  rows.push('คะแนนสะสม',scores());
  $('retry').hidden=true;
  if(season.length<routes.length)next('เตรียมสนามถัดไป',menu);
  else $('title').textContent='จบฤดูกาล · P'+rank(game)+' สนามสุดท้าย';
 }
}
function capture(){
 if(game.count>0||game.steps++%12)return;
 const p=game.cars[0];
 const cars=game.cars.map(c=>[c.x,c.y,c.h,c.steer,c.progress,c.pitch,c.roll,c.z,c.u,c.v,c.finished]);
 const row=[game.time,p.lap+1,p.x,p.y,p.u,p.v,p.rpm,p.gear,p.steer,p.ax,p.ay,p.fuel,p.damage,p.wet,...p.wheels.flatMap(w=>[w.load,w.temp,w.wear]),p.z,p.vz,p.h,p.pitch,p.roll,p.r,p.pitchRate,p.rollRate,...p.wheels.map(w=>w.travel),p.throttle||0,p.pedal||0,p.draft||0,hypot(p.u,p.v)*3.6,p.compound==="slick"?1:p.compound==="rain"?2:0];
 if(game.samples.length>=6000)game.samples.splice(0,100);
 game.samples.push({cars,row});
}
function csvExport(){
 const cols='s,lap,x_m,y_m,u_ms,v_ms,rpm,gear,steer_rad,ax_ms2,ay_ms2,fuel_pct,damage_pct,wet_fraction,'+
  ['FL','FR','RL','RR'].map(w=>w+'_N,'+w+'_C,'+w+'_wear').join(',')+',z_m,vz_ms,yaw_rad,pitch_rad,roll_rad,body_r_rad_s,pitch_rate_body_rad_s,roll_rate_body_rad_s,FL_travel_m,FR_travel_m,RL_travel_m,RR_travel_m,throttle,brake,wake,speed_kmh,tyre_0street_1slick_2rain';
 const content=cols+'\n'+game.samples.map(s=>s.row.map(n=>n.toFixed(5)).join(',')).join('\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type:'text/csv'}));
 a.download='DIAO-'+course+'-'+mode+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
let previousState,playing=false,cursor=0,playTime=0;
function replayFrame(now){
 if(playing)cursor+=replayRate*min(200,now-playTime)/100;
 playTime=now;
 const samples=game.samples;
 if(cursor>=samples.length-1){cursor=samples.length-1;playing=false}
 const i=Math.floor(cursor),a=samples[i],b=samples[i+1]||a;
 const old=game.cars,ghost=game.ghost;
 game.ghost=null;
 game.cars=a.cars.map((v,id)=>{
  const values=v.map((n,k)=>n+(b.cars[id][k]-n)*(cursor-i));
  const [x,y,h,steer,progress,pitch,roll,z,u,lateral,finished]=values;
  return {id,x,y,h,steer,progress,pitch,roll,z,u,v:lateral,wet:a.row[13],finished,index:Math.round(progress/game.t.ds)};
 });
 render(game);
 game.cars=old;game.ghost=ghost;
 drawTrace(game.samples,cursor);$('seek').value=cursor;$('play').textContent=playing?'Ⅱ':'▶';
 $('stamp').textContent=fmt(a.row[0])+' · '+Math.round(abs(a.row[4])*3.6)+' km/h';
}
function closeReplay(){
 state=previousState;playing=false;$('replay').hidden=true;$('cover').hidden=false;$('hud').hidden=false;
 render(game);hud();
}
function padInput(){
 try{
  const pad=navigator.getGamepads?.()?.[0];
  if(!pad||pad.mapping!=='standard')return null;
  const x=pad.axes[0]||0;
  return {turn:abs(x)>.12?x:0,gas:pad.buttons[7]?.pressed,brake:pad.buttons[6]?.pressed,reverse:pad.buttons[1]?.pressed};
 }catch{return null}
}
