import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('GT3 GLB has independent axle pivots aligned to the ground',()=>{
 const file=readFileSync('assets/DIAO-GT3.glb');
 assert.equal(file.toString('ascii',0,4),'glTF');
 assert.equal(file.readUInt32LE(8),file.length);
 const {nodes}=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
 const root=nodes.find(n=>n.name==='DIAO_GT3');
 for(const id of ['FL','FR','RL','RR']){
   const wheel=root.children.map(i=>nodes[i]).find(n=>n.name==='Wheel_'+id);
   assert.ok(wheel.children.length);
   const [x,y,z]=wheel.translation;
   assert.ok(Math.abs(x-(id[0]==='F'?1.36:-1.36))<1e-5);
   assert.ok(Math.abs(y-.345)<1e-5);
   assert.ok(Math.abs(z-(id[1]==='L'?-.88:.88))<1e-5);
 }
});
