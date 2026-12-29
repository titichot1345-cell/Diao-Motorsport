// Physics (x,y) maps to Three.js (x,0,z). Local nose is -Z.
const surface=$('view3');
let renderer=null,world=null,view=0,failed=false;
function changeView(){
 if(failed)near=!near;
 else view=(view+1)%4;
}
function disposeWorld(){
 if(world){
  const resources=new Set();
  world.scene.traverse(o=>{
   if(o.geometry)resources.add(o.geometry);
   if(o.material)resources.add(o.material);
   if(o.isInstancedMesh)o.dispose();
  });
  resources.forEach(r=>r.dispose());world=null;
 }
 surface.hidden=true;canvas.hidden=false;
 ctx.clearRect(0,0,width,height);
}
function resize3(){
 if(!renderer||failed)return;
 renderer.setPixelRatio(min(1.5,devicePixelRatio||1,Math.sqrt(1450000/(width*height))));
 renderer.setSize(width,height,false);
}
window.addEventListener('resize',resize3);
surface.addEventListener('webglcontextlost',e=>{
 e.preventDefault();failed=true;disposeWorld();finish(false);
});
function createScene(g){
 const T=THREE,scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,460),t=g.t;
 scene.background=new T.Color(0xbad7ea);scene.fog=new T.Fog(0xbad7ea,85,260);
 scene.add(new T.HemisphereLight(0xffffff,0x99aab7,1.95));
 const sun=new T.DirectionalLight(0xfff6df,2.05);
 sun.position.set(-6,10,3);scene.add(sun);
 const cube=new T.BoxGeometry(),tyre=new T.CylinderGeometry(radius,radius,.35,16);
 tyre.rotateZ(PI/2);
 const materials=new Map();
 function material(color,ghost=false){
  const key=color+'-'+ghost;
  if(!materials.has(key))materials.set(key,new T.MeshLambertMaterial({color,transparent:ghost,opacity:ghost?.33:1,depthWrite:!ghost}));
  return materials.get(key);
 }
 const floor=new T.Mesh(new T.PlaneGeometry(1400,1400),material(0x63846c));
 floor.rotation.x=-PI/2;floor.position.y=-.035;scene.add(floor);
 t.line.forEach((p,i)=>p.alt=elevation(t,i*t.ds));
 const vertices=[],shades=[],blocks=[];
 function quad(a,b,c,d,color){
  const rgb=new T.Color(color);
  for(const v of [a,b,c,a,c,d]){vertices.push(...v);shades.push(rgb.r,rgb.g,rgb.b)}
 }
 function edge(p,x,y){return [p.x-sin(p.h)*x,y+p.alt,p.y+cos(p.h)*x]}
 function block(i,x,y,w,h,d,color){
  const p=pose(t,i,x),m=new T.Matrix4().makeRotationY(-PI/2-p.h);
  m.scale(new T.Vector3(w,h,d));m.setPosition(p.x,y+elevation(t,i*t.ds),p.y);
  blocks.push([m,new T.Color(color)]);
 }
 for(let i=0;i<t.n;i++){
  const a=t.at(i),b=t.at(i+1);
  const strip=(l,r,y,color)=>quad(edge(a,l,y),edge(a,r,y),edge(b,r,y),edge(b,l,y),color);
  strip(-7,7,0,0x414951);
  for(const side of [-1,1]){
   strip(side*6.74,side*6.91,.014,0xf0f0e5);
   for(const sign of [-1,1]){
    const peak=side*7.4,foot=side*(7.4+sign*.4);
    quad(edge(a,foot,.002),edge(a,peak,.045),edge(b,peak,.045),edge(b,foot,.002),i%2?0xe75d43:0xe9e6d9);
   }
   strip(side*7.8,side*11,0,0x8e9787);
   if(i%2===0){
    block(i,side*11.15,.37,.32,.74,t.ds*2.28,i%8?0xe1e6e4:0x394552);
   }
   if(i%12===0)block(i,side*11.2,1.12,.18,1.1,.18,0xff723d);
  }
  if(t.enduro&&i*t.ds>=23&&i*t.ds<119){
   strip(7.8,10.8,.02,0x505863);
   strip(7.85,8,.03,0xffb839);
   if(abs(i*t.ds-75)<1.5)strip(8,10.65,.04,0xfbc451);
  }
  if(t.id){
   for(const side of [-1,1]){
    quad(edge(a,side*11,0),edge(a,side*17,-a.alt-.04),edge(b,side*17,-b.alt-.04),edge(b,side*11,0),0x567663);
   }
  }
  if(i%5===0&&abs(t.at(i+8).curve)>.018){
   const side=t.at(i+8).curve>0?-1:1;
   block(i,side*10.9,1.37,1.2,1.05,.08,0x18222d);
   for(let j=-2;j<=2;j++)block(i,side*10.9+side*(abs(j)-1)*.165,1.37+j*.16,.31,.17,.1,0xffac38);
  }
  if(i%3===0)strip(-.055,.055,.012,0x9caab0);
  if(i===0){
   for(let j=0;j<18;j++)strip(-7+j*14/18,-7+(j+1)*14/18,.028,j%2?0xf9f9ef:0x17232a);
   for(const s of [-1,1])block(0,s*8.7,3,.5,6,.5,0x263342);
   block(0,0,6.1,18,1.1,.52,0x152231);
   for(let k=-2;k<=2;k++)block(0,k*1.2,6.1,.72,.48,.59,0xff6732);
  }
  if(i===Math.round(t.n/3)||i===Math.round(t.n*2/3))strip(-7,7,.02,0x608999);
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(shades,3));
 scene.add(new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})));
 const barriers=new T.InstancedMesh(cube,new T.MeshLambertMaterial(),blocks.length);
 blocks.forEach(([m,c],i)=>{barriers.setMatrixAt(i,m);barriers.setColorAt(i,c)});
 scene.add(barriers);
 function model(id,ghost=false){
  const root=new T.Group(),body=new T.Group(),wheels=[],paint=ghost?'#5edfff':colors[id];
  root.add(body);scene.add(root);
  function piece(parent,x,y,z,w,h,d,col){
   const o=new T.Mesh(cube,material(col,ghost));o.scale.set(w,h,d);o.position.set(x,y,z);parent.add(o);return o;
  }
  piece(body,0,.46,0,1.78,.47,4.1,paint);
  piece(body,0,.23,0,1.83,.12,4.17,0x1a222c);
  piece(body,0,.93,.08,1.48,.48,1.92,0x1e3548);
  piece(body,0,1.2,.14,1.48,.11,1.65,paint);
  piece(body,0,1.26,.14,.24,.018,1.6,0xf3f2ea);
  piece(body,0,.71,-1.49,.24,.02,1.05,0xf3f2ea);
  piece(body,0,1.03,1.92,1.97,.085,.33,0x19242d);
  const brakes=[];
  const brakeLight=ghost?material(0x891c20,true):new T.MeshBasicMaterial({color:0xff3020});
  const idleLight=material(0x891c20,ghost);
  if(!ghost)piece(body,0,.88,1.09,.33,.055,.04,0x891c20).material=brakeLight;
  for(const side of [-1,1]){
   piece(body,side*.56,.86,1.9,.065,.34,.15,0x1c2933);
   piece(body,side*.58,.51,-2.06,.52,.14,.05,0xf7ffff);
   brakes.push(piece(body,side*.58,.54,2.06,.55,.12,.06,0x891c20));
   for(const axle of [-1,1]){
    const pivot=new T.Group(),wheel=new T.Mesh(tyre,material(0x151c22,ghost));
    pivot.position.set(side*(axle<0?.76:.775),radius,axle*wheelbase/2);pivot.add(wheel);body.add(pivot);
    piece(wheel,side*.18,0,0,.025,.4,.075,0xb8c2cd);
    wheels.push({pivot,wheel,front:axle<0,index:(axle<0?0:2)+(side>0?1:0)});
   }
  }
  // Body pivots at the CG, not at the road.
  body.children.forEach(part=>part.position.y-=.49);
  return {root,body,wheels,brakes,brakeLight,idleLight};
 }
 const fleet=g.cars.map(c=>model(c.id)),shadow=(g.mode==='time'||g.mode==='duel')?model(1,true):null;
 function move(m,c){
  for(const light of m.brakes)light.material=c.ax< -2||c.pedal>.1?m.brakeLight:m.idleLight;
  if(!m.idleLight.transparent)m.brakeLight.color.setHex(c.ax< -2||c.pedal>.1?0xff4120:0x891c20);
  m.root.position.set(c.x,0,c.y);m.root.rotation.y=-PI/2-c.h;
  m.body.position.y=.49+(c.z||0);
  m.body.rotation.order="XZY";
  m.body.rotation.z=c.roll||0;
  m.body.rotation.x=c.pitch||0;
  for(const o of m.wheels){
   o.pivot.rotation.y=o.front?-c.steer:0;
   const wheel=c.wheels?.[o.index];
   o.pivot.position.y=radius-.49+clamp(wheel?.travel??0,-.105,.13);
   o.wheel.rotation.x=-(wheel?.spin??(c.progress||0)/radius);
  }
 }
 function update(){
  g.cars.forEach((c,i)=>{fleet[i].root.visible=!i||(!c.finished&&g.mode!=='qual');move(fleet[i],c)});
  const p=g.cars[0],f=(g.time-p.last)*10,i=Math.floor(f);
  if(shadow){
   shadow.root.visible=!!g.ghost?.[i]&&!p.finished;
   if(shadow.root.visible){
    const a=g.ghost[i],b=g.ghost[i+1]||a,c={...a};
    for(const k of ['x','y','h','steer','z','pitch','roll','progress'])c[k]+=(b[k]-a[k])*(f-i);
    move(shadow,c);
   }
  }
  const [back,up,lead]=[[7.6,3.45,9],[12,6.5,13],[-1.25,1.42,20]][view];
  const dx=cos(p.h),dz=sin(p.h);
  camera.aspect=width/height;camera.fov=width<height?78:61;camera.updateProjectionMatrix();
  camera.position.set(p.x-back*dx,up+(view===2?p.z+1.25*sin(p.pitch):elevation(t,p.progress-back)),p.y-back*dz);
  camera.lookAt(p.x+lead*dx,elevation(t,p.progress+lead)+(view===2?.42:.35),p.y+lead*dz);
  scene.fog.far=260-125*(p.wet||0);
  scene.background.setHex(p.wet>.2?0x899eae:0xbad7ea);
  scene.fog.color.copy(scene.background);
  renderer.render(scene,camera);
 }
 return {scene,camera,update,fleet};
}
function render(g){
 if(!failed&&view!==3){
  try{
   if(!renderer){
    renderer=new THREE.WebGLRenderer({canvas:surface,antialias:true,alpha:false});
    resize3();
   }
   if(!world)world=createScene(g);
   surface.hidden=false;canvas.hidden=false;
   world.update();ctx.clearRect(0,0,width,height);
   $('cam').textContent=['ตามหลัง','มุมไกล','หน้ารถ'][view];
   drawMap(g);
   return;
  }catch(error){console.warn(error);failed=true;disposeWorld()}
 }
 surface.hidden=true;canvas.hidden=false;$('cam').textContent=failed?'2D สำรอง':'มุมบน';
 flat(g);
}
menu();requestAnimationFrame(frame);
