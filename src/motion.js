// Rear axle origin. Metres, seconds and radians. North is zero, clockwise positive.
const config = Object.freeze({
  wheelbase: 2.6, steeringLimit: Math.PI / 6, steeringRate: 1.6,
  drive: 4, brake: 8, coast: 0.8, topSpeed: 12, reverseSpeed: 4
});
const tick = 1 / 120;
function initial() {
  return { x:0, y:0, heading:0, speed:0, steer:0, distance:0, stop:null, braking:null };
}
function approach(value, goal, amount) {
  return value + Math.max(-amount, Math.min(amount, goal-value));
}
function step(v, input, p=config) {
  const turn = Number(input.has('right')) - Number(input.has('left'));
  v.steer = approach(v.steer, turn*p.steeringLimit, p.steeringRate*tick);
  const brake = input.has('brake');
  const drive = Number(input.has('gas')) - Number(input.has('reverse'));
  const opposing = drive*v.speed < 0;
  const goal = brake || opposing || !drive ? 0 : drive>0 ? p.topSpeed : -p.reverseSpeed;
  const rate = brake || opposing ? p.brake : drive ? p.drive : p.coast;
  if (!brake) v.braking=null;
  if (brake && v.speed && v.braking===null) v.braking=v.distance;
  const next = approach(v.speed,goal,rate*tick);
  const movingTime = next===0 ? Math.min(tick,Math.abs(v.speed)/rate) : tick;
  const ds = (v.speed+next)*movingTime/2;
  const yaw = ds*Math.tan(v.steer)/p.wheelbase;
  v.x += ds*Math.sin(v.heading+yaw/2);
  v.y += ds*Math.cos(v.heading+yaw/2);
  v.heading += yaw;
  v.speed = next;
  v.distance += Math.abs(ds);
  if (!next && v.braking!==null) {
    v.stop=v.distance-v.braking;
    v.braking=null;
  }
}
function clock(update) {
  let remainder=0;
  return seconds=>{
    remainder+=Math.min(0.1,seconds);
    while(remainder+1e-12>=tick) { update(); remainder-=tick; }
  };
}
