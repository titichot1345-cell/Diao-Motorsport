import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const run=vm.runInNewContext(fs.readFileSync('src/core.js','utf8')+`
({vehicle,circuit,drive,command,session,simulate,rank,dt,contact,straight,fitTrace,tyreGrip,wake,stopDistance,fitStop,pitStep})`,{});
const {drive,command,session,simulate,rank,dt,contact}=run;
function sample(turn,seconds,reverse=false){
 const g=session(0,'free'),p=g.cars[0];p.h=0;
 for(let i=0;i<seconds/dt;i++)drive(p,command(g,turn,!reverse,false,reverse,false),1.12);
 return p;
}
const a=sample(-1,1),b=sample(1,1);
assert.ok(a.y<0&&b.y>0&&Math.abs(a.y+b.y)<1e-6);
assert.ok(sample(1,1,true).h<0);
const c=sample(0,5);
assert.ok(c.gear>1&&c.u>20);
for(let i=0;i<1200;i++)drive(c,{brake:1,gas:0,angle:0},1.12);
assert.equal(c.u,0);
const d=sample(0,0),e=sample(0,0);e.x=3.95;d.u=10;contact(d,e);
assert.ok(e.u>0&&d.u<10);
for(const id of [0,1]){
 for(const mode of ['race','time']){
  const g=session(id,mode),p=g.cars[0];
  assert.equal(rank(g),g.cars.length);
  simulate(g,command(g,0,true,false,false,true));assert.equal(p.u,0);
  for(let i=0;i<120*210&&!p.finished;i++){
   simulate(g,command(g,0,true,false,false,true));
  }
  assert.equal(p.lap,g.goal);
  assert.equal(p.splits.length,g.goal*3);
  assert.ok(g.cars.every(a=>Number.isFinite(a.x)&&a.lap>=g.goal-1));
  console.log('Finish',id,mode,g.time,rank(g));
 }
 const g=session(id,'race');
 for(let i=0;i<120*190&&!g.cars[0].finished;i++)simulate(g,command(g,1,true,false,false,true));
 assert.ok(g.cars[0].finished&&rank(g)<4);
}

const rig=session(0,'free'),body=rig.cars[0];
const rest={angle:0,brake:0,gas:0};
for(let j=0;j<120;j++)drive(body,rest,1.12,rig.t);
assert.ok(Math.abs(body.z)<1e-9&&Math.abs(body.roll)<1e-9);
body.offset=6.62;
for(let j=0;j<60;j++)drive(body,rest,1.12,rig.t);
assert.equal(body.wheels[0].road,0);
assert.ok(body.wheels[1].road>.044&&body.z>.018&&body.roll>.02);
assert.ok(body.wheels[1].mu<body.wheels[0].mu);
body.offset=0;
for(let j=0;j<360;j++)drive(body,rest,1.12,rig.t);
assert.ok(Math.abs(body.roll)<.0001&&Math.abs(body.z)<.0001);
for(let j=0;j<120;j++)drive(body,{...rest,gas:1},1.12);
assert.ok(body.pitch>0&&body.wheels[2].load>body.wheels[0].load);
for(let j=0;j<40;j++)drive(body,{...rest,brake:1},1.12);
assert.ok(body.pitch<0&&body.wheels[2].load<body.wheels[0].load);
console.log('PASS: independent kerb contacts, body settling, braking and acceleration load transfer');

for(const id of [0,1]){
 for(const weather of ['dry','wet','change']){
  for(const mode of ['qual','race','enduro']){
   const g=session(id,mode,weather),p=g.cars[0];
   p.requested=mode==='enduro';
   let service=0,wetPeak=0,peakWear=0;
   for(let i=0;i<120*375&&!p.finished;i++){
    simulate(g,command(g,0,true,false,false,true));
    wetPeak=Math.max(wetPeak,p.wet);
    if(p.pit?.wait)service+=dt;
    peakWear=Math.max(peakWear,p.wheels[0].wear);
   }
   assert.equal(p.lap,g.goal,id+' '+weather+' '+mode);
   assert.equal(wetPeak,weather==='dry'?0:weather==='wet'?1:Math.min(1,(g.time-25)/20));
   if(mode==='enduro'){
    assert.ok(!p.dq&&p.stops===1&&service>=4.99&&service<5.03);
    assert.ok(peakWear>0&&p.fuel<100);
   }
   console.log(id,weather,mode,Math.round(g.time),rank(g));
  }
 }
}
const noPit=session(0,'enduro');
for(let j=0;j<120*390&&!noPit.cars[0].finished;j++){
 simulate(noPit,command(noPit,0,true,false,false,true));
 assert.equal(noPit.cars[0].pit,null);
}
assert.ok(noPit.cars[0].dq);
console.log('PASS: no unrequested pit entry, mandatory stop enforced');
const change=vm.runInNewContext(fs.readFileSync('src/core.js','utf8')+';shiftGear',{});
const stick=session(0,'free').cars[0];stick.manual=true;
assert.ok(change(stick,1));assert.equal(stick.gear,2);
assert.ok(!change(stick,1));stick.shift=0;stick.u=31;
assert.ok(!change(stick,-1));stick.u=5;assert.ok(change(stick,-1));
console.log('PASS: gear shift delay and downshift over-rev protection');

{
 const drop=session(0,'free').cars[0],cmd={gas:0,brake:0,angle:0};
 Object.assign(drop,{z:3,u:4,v:1,r:.4,pitchRate:.25,rollRate:.6});
 for(let i=0;i<24;i++)drive(drop,cmd,1.12);
 assert.ok(drop.wheels.every(w=>w.load===0)&&Math.abs(drop.vz+9.81*.2)<.001);
 assert.ok(drop.x>.5&&drop.y>.1&&drop.pitch>.01&&drop.roll>.05&&drop.h>.05);
 for(let i=0;i<600;i++)drive(drop,cmd,1.12);
 assert.ok(Math.abs(Math.hypot(...drop.q)-1)<1e-9&&drop.z>.25&&drop.z<.45&&Math.abs(drop.roll)>1.45);
 const level=session(0,'free').cars[0];level.z=1;
 for(let i=0;i<500;i++)drive(level,cmd,1.12);
 assert.ok(Math.abs(level.z)<.005);
 const a=session(0,'free').cars[0],b=session(0,'free').cars[0];
 a.h=b.h=0;b.x=3.95;b.y=.6;b.z=2;a.u=12;contact(a,b);assert.equal(b.u,0);
 b.z=.2;contact(a,b);assert.ok(b.u>0&&Math.abs(b.r)>.1&&Math.abs(a.pitchRate)>.1);
 const roof=session(0,'free').cars[0];roof.z=1;roof.q=[0,1,0,0];
 for(let i=0;i<500;i++)drive(roof,cmd,1.12);
 assert.ok(roof.z>.1&&roof.z<.35&&roof.wheels.every(w=>w.load===0));
 console.log('PASS 6DOF free flight, landing and roof');
}
{
 const ref=run.straight(62*1.609344,.762,140);
 console.log('GR86 targets vs model',ref.crossing,ref.speed.at(-1)/1.609344);
 assert.ok(Math.abs(ref.crossing-6.9)<.05&&Math.abs(ref.speed.at(-1)/1.609344-134)<.25);
 const artificial=run.straight(100,.71);
 const csv=['time_s,speed_kmh'];
 for(let i=0;i<1200;i+=12)csv.push([i/120,artificial.speed[i]].join(','));
 const fit=run.fitTrace(csv.join('\n'));
 assert.ok(Math.abs(fit.launch-.71)<.002&&fit.after<fit.before);
 assert.throws(()=>run.fitTrace('time_s,speed_kmh\n0,0\n1,200'));
 console.log('PASS synthetic CSV',fit);
}
{
 const match=session(1,'online','change');
 for(let i=0;i<180/dt&&!match.cars.some(c=>c.finished);i++){
  match.remoteCmd=command(match,0,true,false,false,true,match.cars[1]);
  simulate(match,command(match,0,true,false,false,true));
 }
 assert.ok(match.cars.some(c=>c.finished)&&match.cars.every(c=>c.lap>=1));
 console.log('PASS two-driver physics');
}
{
 const {tyreGrip,wake,stopDistance,fitStop,pitStep}=run;
 assert.ok(tyreGrip('rain',1)>tyreGrip('slick',1)&&tyreGrip('rain',0)<tyreGrip('slick',0));
 const g=session(0,'enduro'),[a,b]=g.cars;
 a.u=b.u=30;a.offset=b.offset=0;b.progress=9;
 assert.ok(wake(g.t,a,g.cars)>.7);b.offset=4;assert.equal(wake(g.t,a,g.cars),0);
 a.pit={s:75,wait:1,done:false};b.pit={s:69,wait:0,done:false};
 pitStep(g,b);assert.equal(b.pit.s,69);assert.equal(b.u,0);
 a.nextTyre='rain';a.pit.wait=dt;pitStep(g,a);assert.equal(a.compound,'rain');
 const distance=stopDistance(.8);assert.ok(distance>stopDistance(1));
 assert.ok(Math.abs(stopDistance(fitStop(distance))-distance)<.01);
 assert.throws(()=>fitStop(10));
 console.log('PASS wake, tyres, pit queue, synthetic braking distance',distance);
}
