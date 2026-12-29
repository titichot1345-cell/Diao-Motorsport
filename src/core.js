// SI units. +x east, +y south. Clockwise positive. Origin at vehicle CG.
const {sin,cos,atan2,abs,hypot,min,max,PI,sqrt}=Math;
const clamp=(v,a,b)=>max(a,min(b,v)), wrap=(v,n)=>(v%n+n)%n;
const dt=1/120, mass=1180, wheelbase=2.6, trackWidth=1.56, radius=.34;
const routes=[
 [[0,0],[140,0],[208,65],[170,142],[50,152],[-110,142],[-165,66],[-115,0]],
 [[0,0],[128,0],[189,58],[143,129],[49,96],[-34,174],[-142,164],[-184,68],[-126,0]]
];
function circuit(id){
 const pts=routes[id],raw=[],sample=i=>pts[wrap(i,pts.length)];
 let length=0;
 for(let j=0;j<=pts.length*160;j++){
  const i=Math.floor(j/160),t=j/160-i;
  function coord(k){
   const [a,b,c,d]=[-1,0,1,2].map(n=>sample(i+n)[k]);
   return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
  }
  const x=coord(0),y=coord(1),last=raw.at(-1);
  if(last)length+=hypot(x-last.x,y-last.y);
  raw.push({x,y,s:length});
 }
 const n=Math.round(length/3),ds=length/n,line=[],at=i=>line[wrap(i,n)];
 for(let i=0,j=0;i<n;i++){
  while(raw[j+1].s<i*ds)j++;
  const a=raw[j],b=raw[j+1],f=(i*ds-a.s)/(b.s-a.s);
  line.push({x:a.x+f*(b.x-a.x),y:a.y+f*(b.y-a.y)});
 }
 line.forEach((p,i)=>p.h=atan2(at(i+1).y-at(i-1).y,at(i+1).x-at(i-1).x));
 line.forEach((p,i)=>{
  const angle=at(i+2).h-at(i-2).h;
  p.curve=atan2(sin(angle),cos(angle))/(4*ds);
  p.limit=min(46,sqrt(5.55/(abs(p.curve)+.00005)));
 });
 for(let i=2*n;i>=0;i--)at(i).limit=min(at(i).limit,sqrt(at(i+1).limit**2+8.8*ds));
 return {at,n,line,ds,length,id};
}
function pose(t,i,side=0){
 const p=t.at(i);
 return {x:p.x-side*sin(p.h),y:p.y+side*cos(p.h),h:p.h};
}
// Small-angle sprung body: positive heave lifts the chassis, positive pitch
// raises the nose and positive roll lifts the right-hand side.
function suspension(){
 return {z:0,vz:0,pitch:0,pitchRate:0,roll:0,rollRate:0,
  wheels:Array.from({length:4},()=>({load:mass*9.81/4,travel:0,road:0,slip:0,spin:0,mu:1.12}))};
}
function vehicle(t,id){
 const index=[0,6,4,2][id];
 return {...pose(t,index,id?(id%2?2.4:-2.4):0),index,id,
  u:0,v:0,r:0,steer:0,gear:1,rpm:950,ax:0,ay:0,offset:0,progress:index*t.ds,
  ...suspension(),
  lap:0,gate:1,splits:[],times:[],last:0,finished:0,hit:0,shift:0,penalty:0};
}
function locate(t,c){
 let best=Infinity,index=c.index;
 for(let i=c.index-5;i<=c.index+5;i++){
  const p=t.at(i),d=(p.x-c.x)**2+(p.y-c.y)**2;
  if(d<best){best=d;index=i}
 }
 const p=t.at(index),dx=c.x-p.x,dy=c.y-p.y;
 c.index=index;
 c.progress=index*t.ds+dx*cos(p.h)+dy*sin(p.h);
 c.offset=-dx*sin(p.h)+dy*cos(p.h);
 if(abs(c.offset)>10){
  const push=Math.sign(c.offset)*(abs(c.offset)-9.9);
  c.x+=push*sin(p.h);c.y-=push*cos(p.h);
  if(!c.hit){c.u*=.48;c.v=0;c.r=0;c.hit=.6}
 }
}
function guide(t,c,side=0){
 const dist=7+.48*abs(c.u);
 const target=pose(t,c.index+Math.round(dist/t.ds),side);
 const a=atan2(target.y-c.y,target.x-c.x)-c.h;
 return clamp(Math.atan(2*wheelbase*sin(a)/dist),-.51,.51);
}
function bot(t,c,others){
 let side=c.id?(c.id%2?1.5:-1.5):0,limit=t.at(c.index+2).limit*(.987-.020*c.id);
 for(const a of others){
  if(a===c||a.finished)continue;
  const gap=wrap(a.progress-c.progress,t.length);
  if(gap>0&&gap<14&&abs(a.offset-c.offset)<3){
   side=c.id%2?2.8:-2.8;
   if(gap<7)limit=min(limit,max(4,a.u-2));
  }
 }
 if(abs(c.offset)>6)limit=min(limit,10);
 return {angle:guide(t,c,side),gas:clamp((limit-c.u)*.7,0,1),brake:clamp((c.u-limit)*.48,0,1)};
}
const ratios=[3.1,3.2,2.08,1.52,1.17,.94,.79];
function drive(c,cmd,mu,t=null){
 const {gas,brake}=cmd;
 c.steer+=clamp(cmd.angle-c.steer,-1.9*dt,1.9*dt);
 c.hit=max(0,c.hit-dt); c.shift=max(0,c.shift-dt);
 if(abs(c.u)<.28&&gas)c.gear=cmd.reverse?0:max(1,c.gear);
 const reverse=c.gear===0, speed=abs(c.u);
 const braking=brake||((!!cmd.reverse!==reverse&&gas)?1:0);
 const ratio=ratios[c.gear]*4.5;
 c.rpm=max(950,speed*ratio*30/(PI*radius));
 if(!reverse&&!c.shift){
  const change=c.rpm>6650&&c.gear<6?1:c.rpm<3250&&c.gear>1?-1:0;
  if(change){c.gear+=change;c.shift=.14}
 }
 const torque=245*(1-.34*((c.rpm-4500)/4000)**2);
 const power=braking||c.shift||c.rpm>7300||reverse&&speed>7?0:gas*torque*ratio*.92/radius*(reverse?-1:1);
 let fx=0,fy=0,yaw=0,vertical=-mass*9.81,rollTorque=0,pitchTorque=0;
 const heading=t?c.h-t.at(c.index).h:0;
 for(let i=0;i<4;i++){
  const w=c.wheels[i],front=i<2,arm=(front?1:-1)*wheelbase/2,side=(i%2?1:-1)*trackWidth/2;
  const lateralPos=abs(c.offset+arm*sin(heading)+side*cos(heading));
  const kerb=t&&lateralPos>7&&lateralPos<7.8;
  const road=kerb?.045*max(0,1-abs(lateralPos-7.4)/.4):0;
  const roadRate=clamp((road-w.road)/dt,-1.25,1.25);
  w.road=road;
  w.mu=t?(kerb?.86:lateralPos>=7.8?.50:1.12):mu;
  w.travel=road-c.z-arm*c.pitch-side*c.roll;
  const compressionSpeed=roadRate-c.vz-arm*c.pitchRate-side*c.rollRate;
  w.load=max(0,mass*9.81/4+40500*w.travel+3100*compressionSpeed);
  vertical+=w.load;
  pitchTorque+=arm*w.load;
  rollTorque+=side*w.load;
  const delta=front?c.steer:0, cs=cos(delta),sn=sin(delta);
  const vx=c.u-side*c.r,vy=c.v+arm*c.r;
  w.slip=atan2(vy*cs-vx*sn,max(3,abs(vx*cs+vy*sn)));
  const grip=w.load*w.mu;
  w.spin+=(vx*cs+vy*sn)*dt/radius;
  const bx=braking? -Math.sign(c.u)*braking*mass*11*(front?.29:.21):front?0:power*.5;
  const traction=grip*clamp(.97-abs(w.slip)*4,.26,.97);
  const x=clamp(bx,-traction,traction);
  const y=-Math.tanh(w.slip*(front?12:17))*sqrt(max(0,grip*grip-x*x));
  const forward=x*cs-y*sn,lateral=x*sn+y*cs;
  fx+=forward;fy+=lateral;yaw+=arm*lateral-side*forward;
 }
 fx-=.46*c.u*speed+Math.sign(c.u)*mass*(mu<.7?1.25:.29);
 c.ax=fx/mass;c.ay=fy/mass;
 c.vz+=vertical/mass*dt;
 c.pitchRate+=(pitchTorque+.49*fx)/1520*dt;
 c.rollRate+=(rollTorque+.49*fy)/630*dt;
 c.z+=c.vz*dt;c.pitch+=c.pitchRate*dt;c.roll+=c.rollRate*dt;
 const next=c.u+(c.ax+c.v*c.r)*dt;
 c.v+=(c.ay-c.u*c.r)*dt;
 c.u=(!power&&next*c.u<=0)?0:clamp(next,-8,65);
 c.r+=(yaw-2450*c.r)/1580*dt;
 if(abs(c.u)<.05&&!power){c.u=c.v=c.r=0}
 c.h+=c.r*dt;
 c.x+=(c.u*cos(c.h)-c.v*sin(c.h))*dt;
 c.y+=(c.u*sin(c.h)+c.v*cos(c.h))*dt;
}
function contact(a,b){
 const dx=b.x-a.x,dy=b.y-a.y,d=hypot(dx,dy);
 if(d>=3.25)return;
 const nx=d?dx/d:1,ny=d?dy/d:0,push=(3.25-d)*.51;
 a.x-=nx*push;a.y-=ny*push;b.x+=nx*push;b.y+=ny*push;
 const along=c=>c.u*(nx*cos(c.h)+ny*sin(c.h))+c.v*(ny*cos(c.h)-nx*sin(c.h));
 const impulse=max(0,along(a)-along(b))*.54;
 for(const c of [a,b]){
  const k=c===a?-impulse:impulse;
  c.u+=k*(nx*cos(c.h)+ny*sin(c.h));c.v+=k*(-nx*sin(c.h)+ny*cos(c.h));
  if(impulse>1)c.hit=.35;
 }
}
function session(id,mode){
 const t=circuit(id),cars=Array.from({length:mode==='race'?4:1},(_,i)=>vehicle(t,i));
 return {t,cars,mode,time:0,count:mode==='free'?0:3,goal:mode==='race'?3:mode==='time'?2:Infinity};
}
function simulate(g,command){
 const {cars,t}=g;
 if(g.count>0){g.count=max(0,g.count-dt);return}
 g.time+=dt;
 for(const c of cars){
  if(c.finished)continue;
  const cmd=c.id?bot(t,c,cars):command;
  drive(c,cmd,abs(c.offset)>7.8?.5:1.12,t);
 }
 for(let i=0;i<cars.length;i++){
  const c=cars[i];
  if(c.finished)continue;
  for(const b of cars.slice(i+1))if(!b.finished)contact(c,b);
  locate(t,c);
  if(g.mode==='free')continue;
  if(c.progress>=(c.lap+c.gate/3)*t.length){
   c.splits.push(g.time-c.last);
   if(++c.gate===4){
    c.times.push(g.time-c.last);c.last=g.time;c.lap++;c.gate=1;
    if(c.lap===g.goal)c.finished=g.time;
   }
  }
 }
}
function rank(g){
 const p=g.cars[0];
 return 1+g.cars.slice(1).filter(a=>a.finished?(!p.finished||a.finished<p.finished):!p.finished&&a.progress>p.progress).length;
}
function command(g,turn,gas,brake,reverse,help){
 const p=g.cars[0],speed=abs(p.u),angle=turn*.49/(1+.018*speed*speed);
 if(help&&!reverse&&p.u>=0){
  const limit=abs(p.offset)>6?11:g.t.at(p.index+2).limit*(.943+.057*abs(turn));
  return {angle:guide(g.t,p,turn*3.1),gas:gas?clamp((limit-p.u)*.75,0,1):0,
   brake:brake?1:clamp((p.u-limit)*.48,0,1)};
 }
 return {angle,gas:gas||reverse?1:0,brake:brake?1:0,reverse};
}
