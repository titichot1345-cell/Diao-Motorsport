// Track-local +X is right; the nose points along local -Z. Dimensions in metres.
function circuit(T,id,length){
 const plans=[
 [[0,0],[0,-310],[76,-396],[244,-388],[315,-312],[230,-212],[325,-123],[327,84],[178,149],[18,103]],
 [[0,0],[0,-250],[130,-391],[257,-279],[135,-130],[278,-83],[425,-166],[466,25],[295,160],[67,148]],
 [[0,0],[45,-243],[222,-315],[352,-180],[300,-55],[411,81],[269,193],[101,95],[-74,162],[-109,46]],
 [[0,0],[0,-470],[90,-559],[170,-418],[148,-212],[310,-115],[385,101],[288,180],[134,85],[18,140]],
 [[0,0],[15,-284],[177,-355],[368,-331],[406,-159],[234,-156],[165,-59],[308,31],[299,168],[72,120]]
 ];
 const path=new T.CatmullRomCurve3(plans[id].map(([x,z])=>new T.Vector3(x,0,z)),true);
 path.arcLengthDivisions=2400;
 const scale=length/path.getLength(),N=Math.ceil(length);
 const line=Array.from({length:N},(_,i)=>path.getPointAt(i/N).multiplyScalar(scale));
 const up=new T.Vector3(0,1,0);
 function at(s){
  const k=((s%length+length)%length)*N/length,i=Math.floor(k)%N;
  return line[i].clone().lerp(line[(i+1)%N],k-Math.floor(k));
 }
 function pose(s,side=0){
  const dir=at(s+1).sub(at(s-1)).normalize(),right=dir.clone().cross(up);
  return {p:at(s).addScaledVector(right,side),dir,right,yaw:Math.atan2(-dir.x,-dir.z)};
 }
 const bends=line.map((_,i)=>{
  const s=i*length/N,a=pose(s-10),b=pose(s+10);
  return clamp(a.right.dot(b.dir)*4.7,-1.24,1.24);
 });
 return {pose,length,bend:s=>bends[Math.floor(((s%length+length)%length)*N/length)%N]};
}
function raceWorld(T,id,kind,grid){
 const world=new T.Scene(),camera=new T.PerspectiveCamera(62,1,.12,850);
 const course=circuit(T,id,tracks[id][2]),night=id===3,city=id===0;
 const sky=[0x9dcce5,0xb6daed,0x8fdaed,0x142141,0xf5baa4][id];
 world.background=new T.Color(sky);world.fog=new T.Fog(sky,night?58:112,night?260:435);
 world.add(new T.HemisphereLight(night?0xc6dfff:0xffffff,0x9492a4,night?1.35:1.85));
 const sun=new T.DirectionalLight(night?0xb5cfff:0xffeed5,night?1.15:2.05);
 sun.position.set(-40,75,30);world.add(sun);
 const box=new T.BoxGeometry(),rubber=new T.CylinderGeometry(.35,.35,.31,16);
 const mats=new Map();
 function material(color,lit=true){
  const key=String(color)+lit;
  if(!mats.has(key))mats.set(key,lit?new T.MeshLambertMaterial({color}):new T.MeshBasicMaterial({color}));
  return mats.get(key);
 }
 function part(parent,x,y,z,a,b,c,color,lit=true){
  const mesh=new T.Mesh(box,material(color,lit));
  mesh.position.set(x,y,z);mesh.scale.set(a,b,c);parent.add(mesh);return mesh;
 }
 // Roads, paint and kerbs share a single indexed-style triangle stream.
 const positions=[],colors=[];
 function quad(a,b,c,d,color){
  const col=new T.Color(color);
  for(const v of [a,b,c,a,c,d]){positions.push(v.x,v.y,v.z);colors.push(col.r,col.g,col.b)}
 }
 const N=Math.ceil(course.length/3),half=city?5.8:7;
 const edge=(o,r,height)=>o.p.clone().addScaledVector(o.right,r).setY(height);
 const blocks=[],dummy=new T.Object3D();
 function block(o,x,y,z,a,b,c,color){
  dummy.position.copy(o.p).addScaledVector(o.right,x).addScaledVector(o.dir,z).setY(y);
  dummy.rotation.set(0,o.yaw,0);dummy.scale.set(a,b,c);dummy.updateMatrix();
  blocks.push([dummy.matrix.clone(),new T.Color(color)]);
 }
 for(let i=0;i<N;i++){
  const a=course.pose(i*course.length/N),b=course.pose((i+1)*course.length/N);
  function strip(l,r,y,color){quad(edge(a,l,y),edge(a,r,y),edge(b,r,y),edge(b,l,y),color)}
  strip(-half,half,0,night?0x242c42:0x404751);
  for(const side of [-1,1]){
   strip(side*(half-.18),side*half,.016,0xffffff);
   strip(side*half,side*(half+.73),.012,i%2?0xe64132:0xf5f3e8);
   strip(side*(half+.73),side*9.6,-.018,city?0x747e87:id===2?0xd5bc94:0x628451);
   if(i%5===0)strip(side*(half-.63),side*(half-.55),.018,0xd8dbdb);
   if(i%2===0){
    const wall=city?6.8:9.6;
    block(course.pose((i+1)*course.length/N),side*wall,.46,0,.28,.95,6.65,i%8===0?0xd93832:0xedeee9);
   }
   if(i%10===0){
    if(city||id===4){
     const h=8+Math.abs(31*Math.sin(i*71+side));
     block(a,side*23,h/2,0,13,h,19,i%30?0x67768c:0xbecbd3);
     for(let j=4;j<h;j+=4)block(a,side*23,j,0,13.2,1.6,18,0x304358);
    }else if(night){
     block(a,side*10,4,0,.16,8,.16,0x697f98);
     block(a,side*9,7.9,0,2.3,.28,.65,0xf5ffff);
    }else if(id!==2||side===1){
     block(a,side*15,1.9,0,.65,4,.65,0x68482f);
     block(a,side*15,5,0,3.8,5+i%4,4,i%30?0x206346:0x316138);
    }
   }
  }
 }
 const road=new T.BufferGeometry();
 road.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 road.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 world.add(new T.Mesh(road,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})));
 part(world,0,-.15,0,3000,.2,3000,id===2?0x218caf:night?0x111c32:city?0x697780:0x598451,false);
 const gate=course.pose(0);
 for(let j=0;j<20;j++)for(let row=0;row<2;row++)
  block(gate,half*((j+.5)/10-1),.028,row*.63,half/10,.01,.63,(j+row)%2?0xffffff:0x111520);
 for(const side of [-1,1])block(gate,side*(half+.45),3,0,.35,6,.42,0x17232e);
 block(gate,0,5.9,0,half*2+1.4,1.25,.48,0x101823);
 block(gate,0,5.33,0,half*2+1.4,.11,.51,0xcfff3c);
 const batch=new T.InstancedMesh(box,new T.MeshBasicMaterial(),blocks.length);
 blocks.forEach(([m,c],i)=>{batch.setMatrixAt(i,m);batch.setColorAt(i,c)});world.add(batch);
 const palette=['#ffad20','#ef4337','#00a7fa','#eeeeee','#bd78ff','#a4de32','#fe6891'];
 function racer(type,paint){
  const root=new T.Group(),f=type==='F1',proto=type==='WEC',black=0x111723;
  const add=(...args)=>part(root,...args);
  add(0,.05,0,2.06,.024,4.5,0x222736,false);
  add(0,.32,0,f?.87:1.93,.4,4.32,paint);
  add(0,.18,-2.18,2.02,.1,.38,black);
  add(0,.63,-.11,f?.52:1.31,f?.46:.6,1.82,0x192c40);
  if(!f)add(0,proto?.96:1.07,0,1.39,.16,1.57,paint);
  if(proto)add(0,1,.96,.09,.45,1.9,black);
  if(f){add(0,.58,-1.72,.36,.26,1.28,paint);add(0,.95,.26,.35,.32,.53,paint)}
  add(0,.53,1.87,f?.72:1.87,.44,.65,paint);
  add(0,.31,2.16,f?1.02:1.84,.25,.13,black);
  add(0,1.07,1.96,f?1.52:2.06,.09,.43,black);
  add(0,1.1,2.18,f?1.52:2.06,.05,.035,paint,false);
  for(const s of [-1,1]){
   add(s*.5,.84,1.96,.055,.47,.13,black);
   add(s*(f?.75:1),1.04,1.96,.045,.29,.48,paint);
   add(s*.79,.47,.03,.42,.46,1.7,paint);
   if(!f){
    add(s*.78,.63,0,.41,.3,3.9,paint);
    add(s*.71,.51,-2.17,.45,.12,.05,0xf1ffff,false);
   }
   add(s*(f?.15:.65),.6,2.205,f?.18:.53,.095,.036,0xff2335,false);
   for(const z of [-1.38,1.38]){
    const wheel=new T.Mesh(rubber,material(0x101216));wheel.rotation.z=Math.PI/2;
    wheel.position.set(s*.91,.36,z);root.add(wheel);
    add(s*1.07,.36,z,.025,.31,.31,0x6d7680);
   }
  }
  world.add(root);return root;
 }
 const vehicles=[racer(kind,spec[kind][3]),...grid.map(a=>racer(a.type,palette[a.i]))];
 const shadow=grid.length?null:racer(kind,'#55edff');
 if(shadow){
  const tint=new T.MeshBasicMaterial({color:0x55edff,transparent:true,opacity:.24,depthWrite:false});
  shadow.children.forEach(mesh=>mesh.material=tint);
  shadow.name='PB Ghost';
 }
 function sync(p,ai,aspect,look,ghost){
  if(shadow){
   shadow.visible=!!ghost&&ghost.d>0&&ghost.d<352;
   if(shadow.visible){
    const pose=course.pose(ghost.s,ghost.x*half);
    shadow.position.copy(pose.p);shadow.rotation.y=pose.yaw;
   }
  }
  let here;
  vehicles.forEach((o,i)=>{
   const state=i?ai[i-1]:p,pose=course.pose(state.s,state.x*half);
   o.position.copy(pose.p);o.rotation.y=pose.yaw;
   if(!i)here=pose;
  });
  camera.aspect=aspect;camera.fov=aspect<1?76:62;camera.updateProjectionMatrix();
  const far=look===1;
  camera.position.copy(here.p).addScaledVector(here.dir,far?-11:-7.1).setY(far?5.3:2.85);
  camera.lookAt(here.p.clone().addScaledVector(here.dir,far?13:10).setY(.64));
 }
 function dispose(){
  const resources=new Set();
  world.traverse(o=>{if(o.geometry)resources.add(o.geometry);if(o.material)resources.add(o.material);if(o.isInstancedMesh)o.dispose()});
  resources.forEach(r=>r.dispose());
 }
 return {world,camera,course,sync,dispose};
}
