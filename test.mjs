import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('index.html',import.meta.url),'utf8').split('<script>')[1].split('</script>')[0];
const items={},ctx=new Proxy({createLinearGradient(){return {addColorStop(){}}}},{get:(t,k)=>t[k]||(()=>{})});
function el(){return {addEventListener(){},style:{},children:[],append(b){this.children.push(b)},click(){this.onclick()},replaceChildren(){this.children=[]},getContext:()=>ctx}}
const world={document:{getElementById:id=>items[id]??=el(),createElement:el,querySelectorAll:()=>[]},innerWidth:820,innerHeight:390,devicePixelRatio:1,requestAnimationFrame(){},localStorage:{getItem(){},setItem(){}},onresize:null,onkeydown:null,onkeyup:null,onblur:null};
vm.createContext(world);
const run=s=>vm.runInContext(s,world);
run(code);run('scene()');
const three=fs.readFileSync('vendor/three.min.js','utf8');
world.console={warn(){},error:console.error};
run(three);
run('THREE.WebGLRenderer=class{setPixelRatio(){}setSize(){}render(world,cam){world.updateMatrixWorld();cam.updateMatrixWorld()}}');
assert.equal(items.events.children.length,5);
for(const [i,n] of [5,2,1,1,1].entries()){
 items.tabs.children[i].click();assert.equal(items.events.children.length,n);
}
items.tabs.children[0].click();
for(const dim of [3,2]){
items[dim===3?'full':'flat'].click();
for(const [i,type] of [[0,'GT3'],[1,'F1'],[2,'GT3'],[3,'WEC'],[4,'GT3'],[4,'F1'],[4,'WEC']]){
 items.events.children[i].click();
 if(i===4)items.cars.children[['GT3','F1','WEC'].indexOf(type)].click();
 items.start.click();assert.equal(run('car'),type);
 assert.equal(run('!!stage'),dim===3);
 if(dim===3){
  assert.ok(run('stage.course.pose(0).p.distanceTo(stage.course.pose(stage.course.length).p)<1e-6'));
  for(const aspect of [0.55,1.95]) for(const look of [0,1]){
   const screen=run('stage.sync(player,rivals,'+aspect+','+look+');stage.camera.updateMatrixWorld();stage.course.pose(player.s).p.setY(.6).project(stage.camera)');
   assert.ok(Math.abs(screen.x)<.01&&Math.abs(screen.y)<.95&&Math.abs(screen.z)<1,JSON.stringify(screen));
  }
 }
 run('step(1/120);scene()');assert.equal(run('player.s'),0);
 run('count=0;player.v=22;keys.add("left");step(1/120)');assert.ok(run('player.x<0'));
 run('player.x=0;keys.clear();keys.add("right");step(1/120)');assert.ok(run('player.x>0'));
 items.pause.click();const s=run('player.s');run('step(1/120)');assert.equal(run('player.s'),s);
 items.resume.click();
 run('keys.add("gas");keys.add("boost");step(1/120)');assert.equal(run('energy<1'),type==='WEC');
 run('keys.clear();keys.add("gas");for(let tick=0;tick<72000&&mode==="race";tick++){keys.delete("left");keys.delete("right");if(Math.abs(player.x)>.008)keys.add(player.x>0?"left":"right");step(1/120);if(tick%1200===0)scene()}');
 assert.equal(run('mode'),'done');assert.ok(run('laps===tracks[eventId][3]&&Number.isFinite(best)&&rank>=1&&rank<=8'));
 console.log(i,type,run('[elapsed,rank]'));
 items.restart.click();assert.equal(run('player.s'),0);items.pause.click();items.back.click();assert.equal(run('mode'),'menu');
}
}

const records=new Map();
world.localStorage={getItem:k=>records.get(k),setItem:(k,v)=>records.set(k,v)};
items.solo.click();
assert.equal(run('fmt(59.999)'),'1:00.00');
for(const dim of ['flat','full']){
 items[dim].click();items.start.click();
 assert.equal(run('rivals.length'),0);
 assert.equal(run('reference'),null);
 run('count=0;scene()');
 for(let j=1;j<=9;j++){
  run('player.s=tracks[eventId][2]*'+j+'/3+0.01;elapsed='+j+'*10;step(1/120);scene()');
  assert.equal(run('splits.length'),j%3);
  if(j===4)assert.match(run('splitLabel'),/S1 -0.01/);
 }
 assert.equal(run('mode'),'done');
 assert.equal(run('history.length'),3);
 assert.equal(items.title.textContent,'TIME TRIAL');
 items.restart.click();
 assert.equal(run('reference.length'),3);
 assert.equal(run('history.length'),0);
 items.pause.click();items.back.click();
}
assert.equal(records.size,2);
items.grid.click();items.start.click();
assert.equal(run('rivals.length'),7);

// Drive a complete lap, replay it after a restart, and check old and damaged saves.
items.pause.click();items.back.click();items.solo.click();items.events.children[0].click();
for(const dim of ['flat','full']){
 items[dim].click();items.start.click();
 run('count=0;keys.add("gas");for(let n=0;n<60000&&!laps;n++){keys.delete("left");keys.delete("right");if(Math.abs(player.x)>.008)keys.add(player.x>0?"left":"right");step(1/120)}');
 assert.ok(run('laps===1&&trace&&recording.length===2'));
 const key=run('trialKey'),save=JSON.parse(records.get(key));
 items.restart.click();
 assert.equal(run('trace.length'),save.path.length);
 run('count=0;for(let i=0;i<360;i++)step(1/120);scene()');
 assert.equal(run('ghostAt(3).d'),save.path[60]/100);
 assert.ok(run('ghostAt(3).d>10&&player.s===0&&hit===0&&rivals.length===0'));
 assert.match(items.time.innerHTML,/ตาม/);
 if(dim==='full')assert.ok(run('stage.world.getObjectByName("PB Ghost").visible'));
 items.pause.click();run('step(1/120)');assert.equal(run('lapTicks'),360);
 items.back.click();items.ghost.click();items.start.click();
 assert.equal(run('ghostAt(1)'),null);
 items.pause.click();items.back.click();items.ghost.click();
 for(const data of [save.times,{times:save.times,path:[0,-9000]}]){
  records.set(key,JSON.stringify(data));items.start.click();
  assert.equal(run('trace'),null);assert.equal(run('oldBest'),save.times[2]);
  items.pause.click();items.back.click();
 }
}

// Championship. Pause, restart, finish all five tracks and restore after each.
for(const dim of ['flat','full']){
 items[dim].click();items.cup.click();
 for(let i=0;i<5;i++){
  assert.equal(run('eventId'),i);
  if(i===4)items.cars.children[2].click();
  items.start.click();
  assert.equal(run('car'),['GT3','F1','GT3','WEC','WEC'][i]);
  items.pause.click();items.restart.click();
  assert.equal(run('season.length'),i);
  run('count=0;keys.add("gas");for(let n=0;n<60000&&mode==="race";n++){keys.delete("left");keys.delete("right");if(Math.abs(player.x)>.008)keys.add(player.x>0?"left":"right");step(1/120)}');
  assert.equal(run('mode'),'done');
  assert.ok(items.restart.hidden);
  assert.equal(items.next.hidden,i===4);
  run('finishRound();season=loadSeason()');
  assert.equal(run('season.length'),i+1);
  assert.equal(run('standings().reduce((s,r)=>s+r.total,0)'),98*(i+1));
  assert.equal(run('season.at(-1).indexOf(0)+1'),run('rank'));
  items[i===1||i===4?'back':'next'].click();
 }
 assert.match(items.start.innerHTML,/ฤดูกาลใหม่/);
 items.start.click();assert.equal(run('eventId+season.length'),0);
 items.pause.click();items.back.click();
}
records.set('diao-cup-v1','[[0,0,0,0,0,0,0,0]]');
assert.equal(run('loadSeason().length'),0);
run('season=[[0,1,2,3,4,5,6,7],[1,0,2,3,4,5,6,7]]');
assert.equal(run('standings()[0].id'),1);
items.grid.click();assert.ok(items.table.hidden);
