import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const {clock,initial,step}=runInNewContext(readFileSync('src/motion.js','utf8')+'\n;({clock,initial,step})');
function drive(v,buttons,seconds,fps=60){
 const keys=new Set(buttons);
 const update=clock(()=>step(v,keys));
 for(let n=0;n<seconds*fps;n++)update(1/fps);
 return v;
}
const go=(...buttons)=>drive(initial(),buttons,2);
assert.equal(go('left').heading,0);
assert.equal(go('gas').x,0);
const left=go('gas','left'),right=go('gas','right');
assert.ok(left.x<0&&right.x>0);
assert.equal(left.x,-right.x);
assert.equal(left.y,right.y);
assert.ok(go('reverse','left').heading>0);
assert.equal(drive(right,[],1).steer,0);
assert.equal(go('gas','brake').speed,0);
for(const fps of [30,60,90,144])assert.deepEqual(drive(initial(),['gas','left'],2,fps),left);
const v=drive(initial(),['gas'],4);
assert.equal(v.speed,12);
drive(v,['brake'],3);
assert.equal(v.speed,0);
assert.ok(Math.abs(v.stop-9)<1e-7);
assert.ok(drive(initial(),['reverse'],3).speed===-4);
assert.equal(drive(go('reverse'),['brake'],2).speed,0);
console.log('PASS: steering symmetry, stationary, reverse, braking, speed limits, 30–144 FPS');
