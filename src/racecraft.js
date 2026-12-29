// Per-event configuration and personal best laps. Ghost paths are local only.
const tyreName={street:'ถนน',slick:'สลิก',rain:'ฝน'};
function setupKey(){
 return [$('rubber').value,mode==='enduro'?$('boxTyre').value:'-', $('pace').value].join('-');
}
for(const id of ['rubber','boxTyre','pace'])$(id).onchange=menu;
$('service').onchange=()=>{
 if(state==='pause'&&mode==='enduro'){
  game.cars[0].nextTyre=$('service').value;
  game.strategyChanged=true;
 }
};
const ghostFields=['x','y','h','steer','z','pitch','roll','progress'];
function prepareRace(){
 const p=game.cars[0];
 game.topSpeed=0;game.fastest=Infinity;
 if(mode==='online')return;
 p.compound=$('rubber').value;p.nextTyre=$('boxTyre').value;
 game.t.pace=Number($('pace').value);
 if(mode!=='time')return;
 try{
  const best=JSON.parse(localStorage.getItem(key()+'-ghost'));
  if(!best||!Number.isFinite(best.time)||best.time<5||best.time>600||
   !Array.isArray(best.path)||abs(best.path.length-best.time*10)>2)return;
  game.ghost=best.path.map(a=>{
   if(!Array.isArray(a)||a.length!==8||!a.every(n=>Number.isFinite(n)&&abs(n)<100000))throw Error();
   const point={id:1};ghostFields.forEach((k,i)=>point[k]=a[i]);return point;
  });
  game.fastest=best.time;
 }catch{game.ghost=null}
}
function saveFastLap(p){
 const time=p.times.at(-1);
 if(time>=game.fastest)return;
 game.fastest=time;game.ghost=game.path;
 try{
  const path=game.path.map(a=>ghostFields.map(k=>Math.round(a[k]*10000)/10000));
  localStorage.setItem(key()+'-ghost',JSON.stringify({time,path}));
 }catch{}
}
function raceDisplay(p){
 const t=game.t,info=[];
 $('progress').style.width=(p.finished?100:100*wrap(p.progress,t.length)/t.length)+'%';
 if(mode==='online')info.push(pingMs===null?'P2P':pingMs+' ms');
 if(mode==='time'&&game.ghost&&!game.invalid){
  const i=Math.floor((game.time-p.last)*10),point=game.ghost[i];
  if(point){
   const gap=p.progress-p.lap*t.length-point.progress;
   info.push('GHOST '+(gap>=0?'+':'')+gap.toFixed(1)+' m');
  }
 }
 if(p.draft>.12)info.push('DRAFT '+Math.round(p.draft*20)+'%');
 const adjacent=game.cars.filter(a=>a!==p&&!a.finished&&!a.pit&&abs(wrap(a.progress-p.progress+t.length/2,t.length)-t.length/2)<5);
 if(mode!=='qual'&&adjacent.length)info.push((adjacent.some(a=>a.offset<p.offset)?'◀ ':'')+'CAR'+(adjacent.some(a=>a.offset>p.offset)?' ▶':''));
 $('delta').hidden=!info.length;$('delta').textContent=info.join(' · ');
 if(mode!=='online')$('conditions').textContent+=' · '+tyreName[p.compound]+(mode==='enduro'&&!p.stops?' → '+tyreName[p.nextTyre]:'');
}
let replayRate=1;
$('rate').onclick=()=>{
 replayRate=replayRate===1?.5:replayRate===.5?2:1;
 $('rate').textContent=replayRate+'×';
};
function drawTrace(samples,cursor){
 const el=$('plot'),g=el.getContext('2d'),w=el.width,h=el.height;
 const start=max(0,Math.floor(cursor)-90),end=min(samples.length-1,start+120);
 g.clearRect(0,0,w,h);
 for(const [index,scale,color] of [[-2,235,'#6fd6ff'],[-5,1,'#73eda2'],[-4,1,'#ff775c']]){
  g.beginPath();g.strokeStyle=color;g.lineWidth=3;
  for(let j=start;j<=end;j++)g.lineTo((j-start)*w/120,h-4-clamp(samples[j].row.at(index)/scale,0,1)*(h-8));
  g.stroke();
 }
 g.fillStyle='#fff';g.fillRect((cursor-start)*w/120,0,2,h);
}
let practiceBrake=1;
$('fitStop').onclick=()=>{
 try{
  const factor=fitStop(Number($('distance').value));
  practiceBrake=factor;mode='free';weather='dry';sequential=false;$('rubber').value='street';menu();
  $('stopping').textContent='ระยะจำลอง '+stopDistance(factor).toFixed(2)+' ม. · แรงเบรก ×'+factor.toFixed(3)+' · ใช้ในฝึกขับ';
 }catch(e){$('stopping').textContent=e.message}
};
