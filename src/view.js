const canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d');
const car=initial(), trail=[];
const input=controls(()=>{Object.assign(car,initial());trail.length=0;});
const advance=clock(()=>{
  step(car,input);
  if(!trail.length||car.distance-trail.at(-1).distance>=.2){
    trail.push({x:car.x,y:car.y,distance:car.distance,brake:input.has('brake')});
    if(trail.length>200)trail.shift();
  }
});
function draw(){
  const w=innerWidth,h=innerHeight,dpr=Math.min(devicePixelRatio,2);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  const scale=Math.min(w/15,h/13,45);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle='#101b24';ctx.fillRect(0,0,w,h);
  ctx.translate(w/2,h*.51);ctx.scale(scale,scale);
  const cx=car.x+1.3*Math.sin(car.heading),cy=car.y+1.3*Math.cos(car.heading);
  ctx.translate(-cx,cy);
  for(const axis of [0,1]){
    const origin=axis?-cy:cx,span=(axis?h:w)/scale/2;
    for(let i=Math.floor(origin-span);i<=origin+span;i++){
      ctx.fillStyle=i%5?'#1b2b36':'#304553';
      if(axis)ctx.fillRect(cx-w/scale,i,2*w/scale,1/scale);
      else ctx.fillRect(i,-cy-h/scale,1/scale,2*h/scale);
    }
  }
  for(const point of trail){
    ctx.fillStyle=point.brake?'#ff785e':'#76c5d8';
    ctx.fillRect(point.x-.045,-point.y-.045,.09,.09);
  }
  ctx.translate(car.x,-car.y);ctx.rotate(car.heading);
  for(const side of [-1,1]) for(const axle of [0,config.wheelbase]){
    ctx.save();ctx.translate(.87*side,-axle);ctx.rotate(axle?car.steer:0);
    ctx.fillStyle='#030609';ctx.fillRect(-.19,-.4,.38,.8);
    ctx.fillStyle='#89a4b4';ctx.fillRect(-.04,-.31,.08,.62);ctx.restore();
  }
  ctx.fillStyle='#e1f1eb';ctx.fillRect(-.73,-3.25,1.46,3.9);
  ctx.fillStyle='#bafd59';ctx.fillRect(-.73,-3.25,1.46,.65);
  ctx.fillStyle='#223440';ctx.fillRect(-.55,-2.24,1.1,1.58);
  ctx.fillStyle='#bafd59';ctx.beginPath();ctx.moveTo(0,-2);ctx.lineTo(.31,-1.37);
  ctx.lineTo(-.31,-1.37);ctx.fill();
  ctx.fillStyle=input.has('brake')?'#ff3928':'#924740';
  ctx.fillRect(-.69,.46,1.38,.16);
  document.querySelector('#speed').textContent=(Math.abs(car.speed)*3.6).toFixed(1);
  document.querySelector('#gear').textContent=car.speed<0?'R':car.speed>0?'D':'N';
  document.querySelector('#angle').textContent=(car.steer*180/Math.PI).toFixed(1)+'°';
  document.querySelector('#stop').textContent=car.stop===null?'—':car.stop.toFixed(2)+' m';
}
let last;
function frame(now){
  if(last!==undefined&&!document.hidden)advance((now-last)/1000);
  last=now;draw();requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange',()=>{last=undefined;});
requestAnimationFrame(frame);
