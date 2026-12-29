let practiceLaunch=.762,proposal;
$('trace').onchange=async e=>{
 const file=e.target.files[0];
 $('applyFit').hidden=true;
 if(!file)return;
 try{
  if(file.size>500000)throw Error('ไฟล์ใหญ่เกิน 500 KB');
  const data=await file.text();
  if(file!==$('trace').files[0])return;
  proposal=fitTrace(data);
  const {observed,launch,sim,before,after}=proposal;
  $('fit').textContent='0–100 กม./ชม. วัด '+observed.toFixed(3)+' s · จำลอง '+sim.toFixed(3)+' s\nตัวคูณออกตัว '+launch.toFixed(4)+' · RMSE ก่อน / หลัง '+before.toFixed(2)+' / '+after.toFixed(2)+' กม./ชม.';
  $('applyFit').hidden=false;
 }catch(err){$('fit').textContent=err.message}
};
$('applyFit').onclick=()=>{
 $('rubber').value='street';practiceLaunch=proposal.launch;mode='free';sequential=false;weather='dry';menu();
 $('applyFit').hidden=true;$('fit').textContent+='\nใช้แล้วเฉพาะฝึกขับจนกว่าจะปิดหน้า';
};
$('defaultFit').onclick=()=>{
 practiceBrake=1;$('distance').value='';$('stopping').textContent='';
 practiceLaunch=.762;$('trace').value='';$('applyFit').hidden=true;$('fit').textContent='คืนค่าอ้างอิงแล้ว';
};

let pingMs=null,pingSent=0;
let peer,pipe,host=false,previous,ready=false,remoteInput,lastReceived,deadline;
const netNote=s=>$('network').textContent=s;
function sendNet(packet){
 if(pipe?.readyState==='open'&&pipe.bufferedAmount<65536){pipe.send(JSON.stringify(packet));return true}
 return false;
}
function disconnect(){
 clearTimeout(deadline);
 const old=peer;peer=pipe=null;old?.close();ready=false;
 $('goNet').hidden=true;$('code').value='';
}
function leaveNetwork(){
 disconnect();[mode,course,weather,assist,sequential]=previous;previous=null;netNote('ปิดห้องแล้ว');
}
function lost(){
 if(mode==='online'&&state==='play')finish(false);
 disconnect();netNote('ขาดการเชื่อมต่อ ลองสร้างรหัสใหม่ หรือใช้ Wi-Fi เดียวกัน');
}
function channel(ch){
 pipe=ch;
 ch.onclose=()=>{if(pipe===ch)lost()};
 ch.onopen=()=>{
  if(pipe!==ch)return;
  clearTimeout(deadline);$('code').value='';$('goNet').hidden=!host;
  netNote(host?'เพื่อนเข้าห้องแล้ว · พร้อมเริ่มแข่ง':'เชื่อมต่อแล้ว · รอเจ้าห้องเริ่มแข่ง');
 };
 ch.onmessage=e=>{
  if(ch!==pipe)return;
  try{
   if(typeof e.data!=='string'||e.data.length>8192)throw Error();
   receiveNet(JSON.parse(e.data));
  }catch{lost()}
 };
}
async function signal(action){
 let pc;
 try{
  const type=action==='answer'?'offer':'answer';
  const sdp=action==='invite'?'':atob($('code').value.trim().replace(/^D7-/,''));
  if(action!=='invite'&&!sdp.startsWith('v=0'))throw Error();
  if(action==='connect'){
   if(!host||!peer||peer.signalingState!=='have-local-offer')throw Error();
   pc=peer;netNote('กำลังเชื่อมต่อ…');
   await pc.setRemoteDescription({type,sdp});
   if(pc===peer&&pipe?.readyState!=='open')deadline=setTimeout(lost,25000);
   return;
  }
  disconnect();host=action==='invite';
  pc=peer=new RTCPeerConnection({iceServers:$('stun').checked?[{urls:'stun:stun.l.google.com:19302'}]:[]});
  netNote('กำลังสร้างรหัส…');
  pc.onconnectionstatechange=()=>{if(peer===pc&&pc.connectionState==='failed')lost()};
  if(host)channel(pc.createDataChannel('diao07'));
  else{
   pc.ondatachannel=e=>{if(peer===pc&&e.channel.label==='diao07'&&!pipe)channel(e.channel);else e.channel.close()};
   await pc.setRemoteDescription({type,sdp});
  }
  await pc.setLocalDescription(host?await pc.createOffer():await pc.createAnswer());
  if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
   const id=setTimeout(resolve,6500);
   pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(id);resolve()}};
  });
  if(peer!==pc||pipe?.readyState==='open')return;
  $('code').value='D7-'+btoa(pc.localDescription.sdp);
  netNote(host?'ส่งรหัสให้เพื่อน แล้ววางคำตอบแทนรหัสนี้':'ส่งรหัสนี้กลับให้เจ้าห้อง แล้วรอเชื่อมต่อ');
 }catch{
  if(pc&&peer!==pc)return;
  netNote(window.RTCPeerConnection?'ตรวจรหัสและลำดับขั้นตอนอีกครั้ง':'เบราว์เซอร์นี้ไม่รองรับ WebRTC');
 }
}
for(const id of ['invite','answer','connect'])$(id).onclick=()=>signal(id);
$('cancelNet').onclick=()=>{disconnect();netNote('ยกเลิกแล้ว')};
$('copyNet').onclick=async()=>{
 const box=$('code'),value=box.value;if(!value)return;
 try{await navigator.clipboard.writeText(value);if(box.value===value)box.value='';netNote('คัดลอกแล้ว ส่งให้เพื่อนทางแชทส่วนตัว')}
 catch{box.focus();box.select();netNote('กดค้างแล้วเลือกคัดลอกด้วยตนเอง')}
};
function launchNet(track,sky){
 previous=[mode,course,weather,assist,sequential];
 mode='online';course=track;weather=sky;assist=true;sequential=false;grid=null;
 pingMs=null;pingSent=0;remoteInput=[0,0,0,0];lastReceived=performance.now();ready=!host;
 start();
}
$('goNet').onclick=()=>{
 if(host&&state==='menu'&&sendNet(['race',course,weather]))launchNet(course,weather);
};
const vehicleFields='x y h z pitch roll u v r steer gear rpm ax ay offset progress index wet lap gate last finished hit damage draft'.split(' ');
const tyreFields='load travel temp road spin'.split(' ');
const values=(o,fields)=>fields.map(k=>+o[k]);
function snapshot(){
 return ['frame',game.count,game.time,game.vsc,...game.cars.map(c=>[...values(c,vehicleFields),...c.wheels.flatMap(w=>values(w,tyreFields)),...c.times])];
}
function readCar(c,a){
 if(!Array.isArray(a)||a.length<vehicleFields.length+20||a.length>vehicleFields.length+22||!a.every(v=>Number.isFinite(v)&&abs(v)<1e8))throw Error();
 let i=0;
 for(const k of vehicleFields)c[k]=a[i++];
 for(const w of c.wheels)for(const k of tyreFields)w[k]=a[i++];
 c.times=a.slice(i);
 if(!Number.isInteger(c.index)||abs(c.index)>game.t.line.length*20||c.times.length!==c.lap)throw Error();
}
function receiveNet([kind,a,b,d,left,right]){
 if(kind==='exit'){lost();return}
 if(!host&&kind==='race'&&state==='menu'&&[0,1].includes(a)&&['dry','wet','change'].includes(b)){
  launchNet(a,b);sendNet(['ready']);return;
 }
 if(mode!=='online'||state!=='play')return;
 if(kind==='ping'&&Number.isFinite(a)){sendNet(['pong',a]);return}
 if(kind==='pong'&&a===pingSent){pingMs=Math.round(performance.now()-a);return}
 lastReceived=performance.now();
 if(host){
  if(kind==='ready')ready=true;
  if(kind==='input'&&Array.isArray(a)&&a.length===4&&a.every(Number.isFinite))remoteInput=[clamp(a[0],-1,1),...a.slice(1).map(Boolean)];
 }else if(kind==='frame'&&[a,b,d].every(Number.isFinite)){
  game.count=a;game.time=b;game.vsc=d;
  readCar(game.cars[0],right);readCar(game.cars[1],left);
  if(game.cars.some(c=>c.finished)){hud();render(game);finish(true)}
 }
}
function onlineTick(controls){
 const age=performance.now()-lastReceived;
 if(age>10000)return lost();
 if(!ready)return;
 if(!pingSent||performance.now()-pingSent>1500){pingSent=performance.now();sendNet(['ping',pingSent])}
 const step=game.frame++;
 if(!host){if(step%4===0)sendNet(['input',controls]);return}
 game.remoteCmd=command(game,...(age>800?[0,0,1,0]:remoteInput),true,game.cars[1]);
 simulate(game,command(game,...controls,true));
 const end=game.cars.some(c=>c.finished);
 if(step%6===0||end){
  if(!sendNet(snapshot())&&end)return lost();
 }
 if(end)finish(true);
}
