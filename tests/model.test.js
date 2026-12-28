import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=readFileSync('assets/S15.glb');
const model=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
test('S15 wheel pivots use +X forward, -Z left and contact the ground',()=>{
 assert.equal(file.toString('ascii',0,4),'glTF');
 assert.equal(file.readUInt32LE(8),file.length);
 const root=model.nodes.find(n=>n.name==='S15');
 const ids=new Set();
 for(const id of ['FL','FR','RL','RR']){
   const wheel=root.children.map(i=>model.nodes[i]).find(n=>n.name==='Wheel_'+id);
   ids.add(wheel.mesh);
   const [x,y,z]=wheel.translation;
   assert.ok(Math.abs(x-(id[0]==='F'?1.324713:-1.324713))<1e-5);
   const width=id[0]==='F'?.818672:.804763;
   assert.ok(Math.abs(z-(id[1]==='L'?-width:width))<1e-5);
   const bottom=Math.min(...model.meshes[wheel.mesh].primitives.map(p=>model.accessors[p.attributes.POSITION].min[1]));
   assert.ok(Math.abs(y+bottom)<1e-5);
 }
 assert.equal(ids.size,4);
});
test('standalone viewer contains the current S15 and compatible textured geometry',()=>{
 const page=readFileSync('index.html','utf8');
 assert.ok(page.includes(file.toString('base64')));
 new Function(page.split('<script>')[1].split('</script>')[0]);
 assert.equal(model.images[0].mimeType,'image/jpeg');
 for(const m of model.meshes)for(const p of m.primitives){
   assert.equal(model.accessors[p.indices].componentType,5125);
   const attrs=p.attributes;
   for(const key of ['POSITION','NORMAL'])assert.equal(model.accessors[attrs[key]].componentType,5126);
   if(model.materials[p.material].pbrMetallicRoughness.baseColorTexture)
     assert.equal(model.accessors[attrs.TEXCOORD_0].componentType,5126);
 }
});
