// SI units. +x east, +y south. Clockwise positive. Origin at vehicle CG.
const {sin,cos,atan2,abs,hypot,min,max,PI,sqrt}=Math;
const clamp=(v,a,b)=>max(a,min(b,v)), wrap=(v,n)=>(v%n+n)%n;
const dt=1/120, mass=1296, wheelbase=2.575, trackWidth=1.535, radius=.3146;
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
// Body axes: forward, right, down. Quaternion [w,x,y,z] maps body into world NED.
// A smooth hill on circuit 2, flat from pit entry through pit exit.
function elevation(t,s){
 if(!t?.id)return 0;
 const d=wrap(s,t.length);
 if(d<155||d>t.length-70)return 0;
 return 4*(1-cos(2*PI*(d-155)/(t.length-225)));
}
function yawQ(h){return [cos(h/2),0,0,sin(h/2)]}
function basis(q){
 const [w,x,y,z]=q;
 return [1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),
  2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),
  2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)];
}
function rotateBody(c,M,tx,ty,tz){
 const I=630,J=1520,K=1580;
 let a=-c.rollRate,b=c.pitchRate,d=c.r;
 const da=(M[0]*tx+M[3]*ty+M[6]*tz+(J-K)*b*d)/I;
 const db=(M[1]*tx+M[4]*ty+M[7]*tz+(K-I)*a*d)/J;
 const dd=(M[2]*tx+M[5]*ty+M[8]*tz+(I-J)*a*b)/K;
 a+=da*dt;b+=db*dt;d+=dd*dt;
 c.rollRate=-a;c.pitchRate=b;c.r=d;
 const [w,x,y,z]=c.q,k=dt/2;
 const q=[w-k*(x*a+y*b+z*d),x+k*(w*a+y*d-z*b),y+k*(w*b+z*a-x*d),z+k*(w*d+x*b-y*a)];
 const norm=hypot(...q);
 c.q=q.map(e=>e/norm);
 const R=basis(c.q),yaw=atan2(R[3],R[0]);
 c.h+=atan2(sin(yaw-c.h),cos(yaw-c.h));
 c.pitch=Math.asin(clamp(-R[6],-1,1));c.roll=-atan2(R[7],R[8]);
}
let calibration={efficiency:.9,drag:.492,launch:.762,brakeScale:1};

function suspension(){
 return {q:null,z:0,vz:0,pitch:0,pitchRate:0,roll:0,rollRate:0,
  wheels:Array.from({length:4},()=>({load:mass*9.81/4,travel:0,road:0,temp:70,wear:0,slip:0,spin:0,mu:1.12}))};
}
function vehicle(t,id){
 const index=[0,6,4,2][id];
 return {...pose(t,index,id?(id%2?2.4:-2.4):0),index,id,
  u:0,v:0,r:0,steer:0,gear:1,rpm:950,ax:0,ay:0,offset:0,progress:index*t.ds,
  ...suspension(),
  compound:"street",draft:0,fuel:100,damage:0,stops:0,pit:null,requested:false,wet:0,lap:0,gate:1,splits:[],times:[],last:0,finished:0,hit:0,shift:0,penalty:0};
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
  if(!c.hit){c.damage=min(100,c.damage+abs(c.u)*.65);c.u*=.48;c.v=0;c.r=0;c.hit=.6}
 }
}
function guide(t,c,side=0){
 const dist=7+.48*abs(c.u);
 const target=pose(t,c.index+Math.round(dist/t.ds),side);
 const a=atan2(target.y-c.y,target.x-c.x)-c.h;
 return clamp(Math.atan(2*wheelbase*sin(a)/dist),-.51,.51);
}
// Draft depends on track distance, lateral overlap and relative heading.
function wake(t,c,cars){
 let k=0;
 if(c.u<12||c.pit)return 0;
 for(const a of cars){
  if(a===c||a.finished||a.pit||a.u<12||cos(a.h-c.h)<.88)continue;
  const d=wrap(a.progress-c.progress,t.length);
  if(d<4||d>=32)continue;
  k=max(k,(32-d)/28*max(0,1-abs(a.offset-c.offset)/2.5));
 }
 return k;
}
function bot(t,c,others){
 let side=c.id%2?1.5:-1.5,limit=t.at(c.index+2).limit*(.987-.020*c.id)*(t.pace||1);
 c.passTime=max(0,(c.passTime||0)-dt);
 let ahead=null,distance=20;
 for(const a of others){
  if(a===c||a.finished||a.pit)continue;
  const gap=wrap(a.progress-c.progress,t.length);
  if(gap>0&&gap<distance&&abs(a.offset-c.offset)<2.5){ahead=a;distance=gap}
 }
 if(ahead){
  if(!c.passTime&&distance<16){
   const lanes=[-3.6,3.6].filter(x=>abs(x-ahead.offset)>2.6&&others.every(o=>{
    if(o===c||o.finished||o.pit)return true;
    const gap=wrap(o.progress-c.progress+t.length/2,t.length)-t.length/2;
    return gap< -8||gap>22||abs(o.offset-x)>2.4;
   }));
   if(lanes.length){
    c.passLane=lanes.sort((a,b)=>abs(a-c.offset)-abs(b-c.offset))[0];c.passTime=1.65;
   }
  }
  if(distance<7+max(0,c.u-ahead.u)*.55)limit=min(limit,max(4,ahead.u-2));
 }
 if(c.passTime)side=c.passLane;
 if(abs(c.offset)>6)limit=min(limit,10);
 return {angle:guide(t,c,side),gas:clamp((limit-c.u)*.7,0,1),brake:clamp((c.u-limit)*.48,0,1)};
}
function tyreGrip(compound,wet){
 if(compound==='slick')return 1.055-.46*wet;
 if(compound==='rain')return .91-.055*wet;
 return 1-.23*wet;
}
const ratios=[3.168,3.538,2.06,1.405,1,.713,.582],finalDrive=3.909;
function drive(c,cmd,mu,t=null){
 const {gas,brake}=cmd;c.throttle=+gas;c.pedal=+brake;
 c.steer+=clamp(cmd.angle-c.steer,-1.9*dt,1.9*dt);
 c.hit=max(0,c.hit-dt); c.shift=max(0,c.shift-dt);
 if(abs(c.u)<.28&&gas)c.gear=cmd.reverse?0:max(1,c.gear);
 const reverse=c.gear===0, speed=abs(c.u);
 const braking=brake||((!!cmd.reverse!==reverse&&gas)?1:0);
 const ratio=ratios[c.gear]*finalDrive;
 c.rpm=max(950,speed*ratio*30/(PI*radius));
 if(!reverse&&!c.shift&&!c.manual){
  const change=c.rpm>7030&&c.gear<6?1:c.rpm<3000&&c.gear>1?-1:0;
  if(change){c.gear+=change;c.shift=.14}
 }
 const rev=max(c.rpm,gas?2700:950);
 const torque=(c.fuel>0?250:75)*(1-c.damage*.0025)*(1-(rev<3700?.24:.061)*((rev-3700)/3300)**2);
 const power=braking||c.shift||c.rpm>7300||reverse&&speed>7?0:gas*(1-(1-calibration.launch)*clamp((36-speed)/8,0,1))*torque*ratio*calibration.efficiency/radius*(reverse?-1:1);
 if(!c.q)c.q=yawQ(c.h);
 const R=basis(c.q),C=cos(c.h),S=sin(c.h),cg=.49;
 let vx0=c.u*C-c.v*S,vy0=c.u*S+c.v*C;
 let fx=0,fy=0,fz=mass*9.81,tx=0,ty=0,tz=0;
 const roadHeading=t?t.at(c.index).h:c.h,ct=cos(roadHeading),st=sin(roadHeading);
 const wx=-c.rollRate,wy=c.pitchRate,wz=c.r;
 const ox=R[0]*wx+R[1]*wy+R[2]*wz,oy=R[3]*wx+R[4]*wy+R[5]*wz,oz=R[6]*wx+R[7]*wy+R[8]*wz;
 const drag=calibration.drag*c.u*speed*(1-.20*c.draft);
 const rolling=Math.sign(c.u)*mass*(mu<.7?1.25:.16);
 for(let i=0;i<4;i++){
  const w=c.wheels[i],front=i<2,arm=(front?1:-1)*wheelbase/2,side=(i%2?1:-1)*(front?.76:.775);
  const rx=R[0]*arm+R[1]*side+R[2]*cg,ry=R[3]*arm+R[4]*side+R[5]*cg,rz=R[6]*arm+R[7]*side+R[8]*cg;
  const s=c.progress+rx*ct+ry*st;
  const lateralPos=abs(c.offset-rx*st+ry*ct);
  const kerb=t&&lateralPos>7&&lateralPos<7.8;
  const road=elevation(t,s)+(kerb?.045*max(0,1-abs(lateralPos-7.4)/.4):0);
  const grade=elevation(t,s+.5)-elevation(t,s-.5);
  const roadRate=clamp((road-w.road)/dt,-4,4);
  w.road=road;w.mu=t?(kerb?.86:lateralPos>=7.8?.50:1.12):mu;
  w.travel=road-c.z+rz-cg;
  const compressionSpeed=roadRate-c.vz+ox*ry-oy*rx;
  const spring=mass*9.81/4+40500*w.travel+3100*compressionSpeed+max(0,w.travel-.085)*145000;
  w.load=R[8]>.12&&w.travel>-.105?max(0,spring):0;
  const delta=front?c.steer:0,cs=cos(delta),sn=sin(delta);
  const dx=vx0+oy*rz-oz*ry,dy=vy0+oz*rx-ox*rz;
  const vx=dx*C+dy*S,vy=-dx*S+dy*C;
  w.slip=atan2(vy*cs-vx*sn,max(3,abs(vx*cs+vy*sn)));
  const heat=abs(w.slip)*speed*5+braking*speed*.45+gas*speed*.06;
  w.temp=clamp(w.temp+dt*(heat-(w.temp-43+12*c.wet)*.094),20,145);
  if(t?.enduro)w.wear=min(1,w.wear+dt*speed*(1+abs(w.slip)*5)/6200*(c.compound==="rain"&&c.wet<.3?2:c.compound==="slick"?1.35:1));
  const heatLoss=max(0,abs(w.temp-78)-27)*.001;
  const grip=w.load*w.mu*(tyreGrip(c.compound,c.wet)-w.wear*.125-heatLoss);
  w.spin+=(vx*cs+vy*sn)*dt/radius;
  const bx=braking? -Math.sign(c.u)*braking*mass*11*calibration.brakeScale*(front?.29:.21):front?0:power*.5;
  const traction=grip*clamp(.97-abs(w.slip)*4,.26,.97);
  const x=clamp(bx,-traction,traction);
  w.limited=abs(bx)>traction+.1;
  const y=-Math.tanh(w.slip*(front?12:17))*sqrt(max(0,grip*grip-x*x));
  const forward=x*cs-y*sn-rolling*w.load/(mass*9.81),lateral=x*sn+y*cs;
  const normal=w.load/sqrt(1+grade*grade);
  const X=forward*C-lateral*S-normal*grade*ct,Y=forward*S+lateral*C-normal*grade*st;
  const Z=-normal-grade*((forward*C-lateral*S)*ct+(forward*S+lateral*C)*st);
  fx+=X;fy+=Y;fz+=Z;
  tx+=ry*Z-rz*Y;ty+=rz*X-rx*Z;tz+=rx*Y-ry*X;
 }
 // Chassis contact at the roof and floor when the suspension cannot support it.
 if(R[8]<.82||c.z<elevation(t,c.progress)-.12){
  for(const a of [-1.85,1.85])for(const b of [-.86,.86])for(const d of [-.73,.3]){
   const x=R[0]*a+R[1]*b+R[2]*d,y=R[3]*a+R[4]*b+R[5]*d,z=R[6]*a+R[7]*b+R[8]*d;
   const depth=elevation(t,c.progress+x*ct+y*st)-c.z-cg+z;
   if(depth<=0)continue;
   const F=max(0,depth*110000+5200*(-c.vz+ox*y-oy*x));
   const X=-F*.45*Math.tanh(vx0+oy*z-oz*y),Y=-F*.45*Math.tanh(vy0+oz*x-ox*z);
   fx+=X;fy+=Y;fz-=F;tx-=y*F+z*Y;ty+=x*F+z*X;tz+=x*Y-y*X;
  }
 }
 if(t?.enduro)c.fuel=max(0,c.fuel-dt*speed*(.016+.013*gas));
 fx-=drag*C;fy-=drag*S;
 c.ax=(fx*C+fy*S)/mass;c.ay=(-fx*S+fy*C)/mass;
 c.vz-=fz/mass*dt;c.z+=c.vz*dt;
 vx0+=fx/mass*dt;vy0+=fy/mass*dt;
 const loaded=c.wheels.some(w=>w.load>0);
 rotateBody(c,R,tx,ty,tz-(loaded?2350:0)*oz);
 const co=cos(c.h),si=sin(c.h);
 const next=vx0*co+vy0*si;
 c.v=-vx0*si+vy0*co;
 c.u=loaded&&!power&&braking&&next*c.u<=0?0:next;
 if(loaded&&abs(c.u)<.04&&abs(c.v)<.05&&!power&&abs(c.r)<.07&&(braking||abs(c.ax)<.3))c.u=c.v=c.r=0;
 c.x+=(c.u*co-c.v*si)*dt;
 c.y+=(c.u*si+c.v*co)*dt;
}
// Oriented boxes. Resolve the shallowest separating axis with one normal impulse.
function contact(a,b){
 const gap=[b.x-a.x,b.y-a.y,a.z-b.z];
 if(hypot(...gap)>4.8)return;
 const dot=(v,w)=>v[0]*w[0]+v[1]*w[1]+v[2]*w[2];
 const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
 const axes=c=>{
  const m=basis(c.q||yawQ(c.h));
  return [0,1,2].map(i=>[m[i],m[i+3],m[i+6]]);
 };
 const A=axes(a),B=axes(b),half=[2.05,.91,.55],invI=[1/630,1/1520,1/1580];
 const extent=(frame,n)=>frame.reduce((s,v,i)=>s+abs(dot(v,n))*half[i],0);
 let depth=Infinity,normal;
 for(const axis of [...A,...B,...A.flatMap(x=>B.map(y=>cross(x,y)))]){
  const length=hypot(...axis);
  if(length<1e-6)continue;
  const n=axis.map(x=>x/length),d=dot(n,gap),overlap=extent(A,n)+extent(B,n)-abs(d);
  if(overlap<=0)return;
  if(overlap<depth){depth=overlap;normal=d<0?n.map(v=>-v):n}
 }
 const [x,y,z]=normal;
 function prepare(c,frame,side){
  const C=cos(c.h),S=sin(c.h),forward=x*C+y*S,right=y*C-x*S;
  const lever=cross(gap.map(v=>-side*v*.5),normal);
  const local=frame.map(v=>dot(v,lever));
  const speed=c.u*forward+c.v*right-c.vz*z+dot(local,[-c.rollRate,c.pitchRate,c.r]);
  const denom=1/mass+local.reduce((s,v,i)=>s+v*v*invI[i],0);
  return {speed,denom,resolve(J){
   const k=side*J/mass;
   c.x+=side*x*depth*.501;c.y+=side*y*depth*.501;c.z-=side*z*depth*.501;
   c.u+=k*forward;c.v+=k*right;c.vz-=k*z;
   c.rollRate-=side*J*local[0]*invI[0];c.pitchRate+=side*J*local[1]*invI[1];c.r+=side*J*local[2]*invI[2];
   if(abs(k)>1){c.hit=.35;c.damage=min(100,c.damage+abs(k)*1.7)}
  }};
 }
 const left=prepare(a,A,-1),right=prepare(b,B,1);
 const impulse=1.08*max(0,left.speed-right.speed)/(left.denom+right.denom);
 left.resolve(impulse);right.resolve(impulse);
}
function session(id,mode,weather='dry',grid=null){
 const t=circuit(id),multi=['race','enduro','cup','qual'].includes(mode);
 const cars=Array.from({length:mode==="online"?2:multi?4:1},(_,i)=>vehicle(t,i));
 if(mode==='online')for(const c of cars){
  const offset=c.id?2.25:-2.25;
  Object.assign(c,pose(t,0,offset),{index:0,offset,progress:0});
 }
 t.enduro=mode==='enduro';
 if(grid||mode==='qual')for(const c of cars){
  const slot=mode==='qual'?0:grid.indexOf(c.id);
  const index=-slot*2;
  Object.assign(c,pose(t,index,slot?(slot%2?2.1:-2.1):0),{index,progress:index*t.ds,offset:slot?(slot%2?2.1:-2.1):0});
 }
 for(const c of cars)c.wet=weather==='wet'?1:0;
 return {t,cars,mode,weather,time:0,count:mode==='free'?0:3,vsc:0,cooldown:0,
  goal:({online:2,race:3,time:3,free:Infinity,cup:3,enduro:5,qual:1,duel:1})[mode]};
}
// A pit request is consumed only at the forward entry gate on the following lap.
function pitStep(g,c){
 const t=g.t,L=t.length;
 if(!c.pit){
  if(c.id&&!c.stops&&c.lap>=1+(c.id%3))c.requested=true;
  const local=c.progress-c.lap*L;
  if(!c.requested||c.stops||c.lap<1||local<23||local>24||c.u<=0||cos(c.h-t.at(c.index).h)<.5)return false;
  c.requested=false;c.pit={s:local,start:c.offset,wait:0,done:false};
 }
 const pit=c.pit;
 // Queue behind a car already using the service lane. Merge only into a clear gap.
 if(g.cars.some(a=>{
  if(a===c||a.finished)return false;
  if(a.pit){
   const gap=a.pit.s-pit.s;
   return gap>=0&&gap<7&&(gap>0||a.id<c.id);
  }
  const delta=wrap(a.progress-(c.lap*L+119)+L/2,L)-L/2;
  return pit.s>=88&&pit.s<89&&delta> -max(14,a.u*2.6)&&delta<8;
 })){c.u=0;return true}

 if(pit.wait>0){
  pit.wait=max(0,pit.wait-dt);
  if(!pit.wait){
   pit.done=true;c.stops++;c.compound=c.nextTyre||c.compound;c.fuel=100;c.damage=0;
   for(const w of c.wheels){w.wear=0;w.temp=70}
  }
  return true;
 }
 const speed=pit.done?min(13.89,c.u+4*dt):min(13.89,sqrt(max(0,14*(75-pit.s))));
 pit.s+=speed*dt;
 if(!pit.done&&pit.s>=74.999){pit.s=75;pit.wait=5;}
 const smooth=x=>{const k=clamp(x,0,1);return k*k*(3-2*k)};
 const side=pit.start+(8.8-pit.start)*smooth((pit.s-23)/33)-8.8*smooth((pit.s-88)/31);
 const s=c.lap*L+pit.s,i=Math.floor(s/t.ds),f=s/t.ds-i;
 const a=pose(t,i,side),b=pose(t,i+1,side);
 c.x=a.x+(b.x-a.x)*f;c.y=a.y+(b.y-a.y)*f;c.h=atan2(b.y-a.y,b.x-a.x);
 c.progress=s;c.index=Math.round(s/t.ds);c.offset=side;
 c.u=pit.wait?0:speed;c.v=c.r=c.steer=c.ax=c.ay=c.roll=c.pitch=c.vz=c.z=c.rollRate=c.pitchRate=0;
 c.q=yawQ(c.h);c.gear=1;c.rpm=max(950,c.u*400);
 for(const w of c.wheels){w.spin+=c.u*dt/radius;w.road=w.travel=0;w.load=mass*9.81/4}
 if(pit.s>=119)c.pit=null;
 return true;
}
function controlSpeed(c,cmd,limit){
 if(c.u>limit){cmd.gas=0;cmd.brake=max(cmd.brake,clamp((c.u-limit)*.4,0,.65))}
}
function simulate(g,command){
 const {cars,t}=g;
 if(g.count>0){g.count=max(0,g.count-dt);return}
 g.time+=dt;
 g.vsc=max(0,g.vsc-dt);g.cooldown=max(0,g.cooldown-dt);
 const wet=g.weather==='wet'?1:g.weather==='change'?clamp((g.time-25)/20,0,1)*clamp((120-g.time)/20,0,1):0;
 for(const c of cars){
  if(c.finished)continue;
  c.wet=wet;
  c.draft=g.mode==='qual'?0:wake(t,c,cars);
  if(c.id&&t.enduro&&!c.pit)c.nextTyre=wet>.55?'rain':'slick';
  if(t.enduro&&pitStep(g,c))continue;
  const cmd=c.id&&g.mode==="online"?{...g.remoteCmd}:c.id?bot(t,c,g.mode==='qual'?[c]:cars):{...command};
  if(c.id||cmd.assisted){
   const limit=t.at(c.index+2).limit*(1-.21*wet-.06*c.wheels[0].wear);
   if(wet||t.enduro)controlSpeed(c,cmd,limit*.95);
  }
  if((cmd.assisted||c.id)&&c.compound==='slick'&&wet>.25)
   controlSpeed(c,cmd,t.at(c.index+2).limit*(1-.37*wet));
  if(g.vsc)controlSpeed(c,cmd,16.67);
  drive(c,cmd,abs(c.offset)>7.8?.5:1.12,t);
 }
 for(let i=0;i<cars.length;i++){
  const c=cars[i];
  if(c.finished||c.pit)continue;
  if(g.mode!=='qual')for(const b of cars.slice(i+1))if(!b.finished&&!b.pit)contact(c,b);
  locate(t,c);
  if(c.hit>.55&&!g.cooldown&&cars.length>1&&g.mode!=='qual'){
   g.vsc=6;g.cooldown=24;
  }
  if(g.mode==='free')continue;
  if(c.progress>=(c.lap+c.gate/3)*t.length){
   c.splits.push(g.time-c.last);
   if(++c.gate===4){
    c.times.push(g.time-c.last);c.last=g.time;c.lap++;c.gate=1;
    if(c.lap===g.goal){c.finished=g.time;c.dq=t.enduro&&!c.stops}
   }
  }
 }
}
function order(g){
 return [...g.cars].sort((a,b)=>Number(!!a.dq)-Number(!!b.dq)||
   (a.finished||Infinity)-(b.finished||Infinity)||b.progress-a.progress||a.id-b.id).map(c=>c.id);
}
function rank(g){
 const p=g.cars[0];
 return 1+g.cars.slice(1).filter(a=>a.finished?(!p.finished||a.finished<p.finished):!p.finished&&a.progress>p.progress).length;
}
function command(g,turn,gas,brake,reverse,help,p=g.cars[0]){
 const speed=abs(p.u),angle=turn*.49/(1+.018*speed*speed);
 if(help&&!reverse&&p.u>=0){
  const limit=abs(p.offset)>6?11:g.t.at(p.index+2).limit*(.943+.057*abs(turn));
  return {assisted:true,angle:guide(g.t,p,turn*3.1),gas:gas?clamp((limit-p.u)*.75,0,1):0,
   brake:brake?1:clamp((p.u-limit)*.48,0,1)};
 }
 return {angle,gas:gas||reverse?1:0,brake:brake?1:0,reverse};
}

function shiftGear(c,step){
 if(!c.manual||c.pit||c.shift||c.gear===0)return false;
 const next=c.gear+step;
 if(next<1||next>6||abs(c.u)*ratios[next]*finalDrive*30/(PI*radius)>7200)return false;
 c.gear=next;c.shift=.14;return true;
}

// Flat-road dynamometer. Reuse the driving solver and interpolate the first crossing.
function straight(target,launch,seconds=16){
 const old=calibration.launch,c=vehicle(circuit(0),0),speed=[0];
 let crossing=null;
 try{
  calibration.launch=launch;
  for(let i=1;i<=seconds/dt;i++){
   drive(c,{gas:1,brake:0,angle:0},1.12);
   speed.push(c.u*3.6);
   if(!crossing&&speed[i]>=target)crossing=dt*(i-1+(target-speed[i-1])/(speed[i]-speed[i-1]));
  }
  return {speed,crossing};
 }finally{calibration.launch=old}
}
function fitTrace(csv){
 const lines=csv.trim().split(/\r?\n/);
 if(lines.shift().trim().toLowerCase()!=='time_s,speed_kmh'||lines.length>10000)throw Error('ตรวจหัวตารางและจำนวนแถว (ไม่เกิน 10,000)');
 let lastT=-1,lastV=0,observed=0;
 const samples=[];
 for(const row of lines){
  const pair=row.split(',');
  const [t,v]=pair.map(Number);
  if(pair.length!==2||pair.some(x=>!x.trim())||!Number.isFinite(t+v)||t<=lastT||v<0||v>300||
    (lastT<0?t!==0||v!==0:t-lastT>.50001||v<lastV-2||v-lastV>45*(t-lastT)+1))
   throw Error('ตรวจเวลา ความเร็ว และการออกตัวจาก 0,0');
  samples.push([t,v]);
  if(v>=100){observed=lastT+(100-lastV)*(t-lastT)/(v-lastV);break}
  lastT=t;lastV=v;
 }
 let lo=.55,hi=1;
 if(!observed||observed>straight(100,lo).crossing||observed<straight(100,hi).crossing)
  throw Error('ไม่ถึง 100 กม./ชม. หรือเวลาอยู่นอกช่วงที่แบบจำลองรองรับ');
 for(let i=0;i<12;i++){
  const mid=(lo+hi)/2;
  if(straight(100,mid).crossing>observed)lo=mid;else hi=mid;
 }
 const launch=(lo+hi)/2,run=straight(100,launch);
 function error(speed){
  return sqrt(samples.reduce((sum,[t,v])=>{
   const i=Math.floor(t/dt);
   return sum+(v-speed[i]-(speed[i+1]-speed[i])*(t/dt-i))**2;
  },0)/samples.length);
 }
 return {observed,launch,sim:run.crossing,before:error(straight(100,.762).speed),after:error(run.speed)};
}

// Dry flat-road braking from 100 km/h, with no driver reaction delay.
function stopDistance(scale){
 const c=vehicle(circuit(0),0),old=calibration.brakeScale;
 c.u=100/3.6;c.gear=3;c.h=0;
 try{
  calibration.brakeScale=scale;
  for(let i=0;i<1600&&c.u>.02;i++)drive(c,{gas:0,brake:1,angle:0},1.12);
  return c.x;
 }finally{calibration.brakeScale=old}
}
function fitStop(metres){
 let lo=.55,hi=1.2;
 if(!Number.isFinite(metres)||metres<stopDistance(hi)||metres>stopDistance(lo))
  throw Error('ระยะที่รองรับ '+stopDistance(hi).toFixed(2)+' – '+stopDistance(lo).toFixed(2)+' ม.');
 for(let n=0;n<14;n++){
  const mid=(lo+hi)/2;
  if(stopDistance(mid)>metres)lo=mid;else hi=mid;
 }
 return (lo+hi)/2;
}
