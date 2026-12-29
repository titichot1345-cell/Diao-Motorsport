const canvas=$('world'),ctx=canvas.getContext('2d');
let width,height,near=true;
function resize(){
 width=innerWidth;height=innerHeight;
 const pixel=min(1.75,devicePixelRatio||1);
 canvas.width=width*pixel;canvas.height=height*pixel;
 ctx.setTransform(pixel,0,0,pixel,0,0);
}
resize();window.addEventListener('resize',resize);
const colors=['#ff6132','#76d5ff','#f7d548','#c7a1ff'];
function box(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
function vehicleShape(c){
 ctx.save();ctx.translate(c.x,c.y);ctx.rotate(c.h);
 box(-2.2,-.91,4.6,2.08,'#121c2288');
 for(const s of [-1,1])for(const a of [-1,1]){
  ctx.save();ctx.translate(a*1.3,s*.87);ctx.rotate(a>0?c.steer:0);
  box(-.41,-.2,.82,.4,'#101315');ctx.restore();
 }
 box(-2.05,-.8,4.1,1.6,colors[c.id]);
 box(-1,-.67,1.94,1.34,'#14222d');
 box(-.6,-.6,.87,1.2,'#f0f4e9');
 box(1.12,-.13,.86,.26,'#fff');
 box(-2.08,-.8,.17,1.6,c.ax< -1?'#ff0026':'#6d3832');
 ctx.restore();
}
function flat(g){
 const p=g.cars[0],t=g.t;
 box(0,0,width,height,'#213a36');
 const scale=min(width/31,height/(near?42:69));
 ctx.save();ctx.translate(width/2,height*(width<height?.52:.63));
 ctx.scale(scale,scale);ctx.rotate(-PI/2-p.h);ctx.translate(-p.x,-p.y);
 ctx.beginPath();
 t.line.forEach(a=>ctx.lineTo(a.x,a.y));ctx.closePath();
 ctx.lineJoin='round';
 for(const [size,color,dashes] of [[22,'#718681',[]],[21.2,'#354e46',[]],[15.5,'#ececdf',[]],[15.5,'#df5538',[4,4]],[14.1,'#606a70',[]],[13.6,'#3a454e',[]],[.1,'#95a4ab',[3,6]]]){
  ctx.lineWidth=size;ctx.strokeStyle=color;ctx.setLineDash(dashes);ctx.stroke();
 }
 ctx.setLineDash([]);
 for(let i=0;i<3;i++){
  const a=t.at(Math.round(t.n*i/3));
  ctx.save();ctx.translate(a.x,a.y);ctx.rotate(a.h);
  if(i)box(-.12,-7,.24,14,'#84d6e5');
  else for(let j=0;j<2;j++)for(let k=0;k<20;k++)box(j*.7-1.4,k*.7-7,.71,.71,(j+k)%2?'#12171d':'#f5f4eb');
  ctx.restore();
 }
 for(let i=2;i<18;i+=2){
  const a=t.at(p.index+i);
  box(a.x-.13,a.y-.13,.26,.26,'#e2f6ab');
 }
 const sample=(g.time-p.last)*10,i=Math.floor(sample);
 if(g.ghost?.[i]&&!p.finished){
  const a=g.ghost[i],b=g.ghost[i+1]||a,ghost={...a};
  for(const k of ['x','y','h','steer'])ghost[k]+=(b[k]-a[k])*(sample-i);
  ctx.globalAlpha=.42;vehicleShape(ghost);ctx.globalAlpha=1;
 }
 for(const c of g.cars)if(!c.id||(!c.finished&&g.mode!=='qual'))vehicleShape(c);
 ctx.restore();
 drawMap(g);
}
function drawMap(g){
 const player=g.cars[0];
 if(player.wet>.15&&view!==3){
  ctx.save();ctx.strokeStyle='#cae7ff66';ctx.lineWidth=1;ctx.beginPath();
  for(let i=0;i<player.wet*55;i++){
   const x=wrap(i*143.8-g.time*43,width),y=wrap(i*91.7+g.time*(350+abs(player.u)*7),height);
   ctx.moveTo(x,y);ctx.lineTo(x-3,y+11);
  }
  ctx.stroke();ctx.restore();
 }
 const t=g.t;
 {
  const small=width<655;
  const factor=small?min(.23,width/1760):min(.28,height/1600);
  ctx.save();ctx.translate(small?width*.48:width/2,small?65:15);ctx.scale(factor,factor);
  ctx.beginPath();t.line.forEach(a=>ctx.lineTo(a.x,a.y));ctx.closePath();
  ctx.strokeStyle='#101b24';ctx.lineWidth=20;ctx.stroke();
  ctx.strokeStyle='#d2dbdf';ctx.lineWidth=6;ctx.stroke();
  for(const c of [...g.cars].reverse()){
   if(g.mode==='qual'&&c.id)continue;
   ctx.fillStyle=colors[c.id];ctx.beginPath();ctx.arc(c.x,c.y,c.id?10:16,0,PI*2);ctx.fill();
  }
  ctx.restore();
 }
}
