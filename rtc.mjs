import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
const page=readFileSync('index.html');
async function check(){
 const [a,b]=[frames[0],frames[1]];
 const wait=async(fn,msg)=>{
  for(let i=0;i<600;i++){
   if(fn())return;
   await new Promise(r=>setTimeout(r,40));
  }
  throw Error(msg+' '+a.document.getElementById('network').textContent+' / '+b.document.getElementById('network').textContent);
 };
 try{
  await a.signal('invite');
  b.document.getElementById('code').value=a.document.getElementById('code').value;
  await b.signal('answer');
  a.document.getElementById('code').value=b.document.getElementById('code').value;
  await a.signal('connect');
  await wait(()=>!a.document.getElementById('goNet').hidden,'handshake');
  a.document.getElementById('goNet').click();
  await wait(()=>a.eval('ready')&&b.eval("state==='play'"),'ready');
  for(const w of [a,b])w.eval("keys.add('gas')");
  a.eval('game.count=0');
  await wait(()=>b.eval('game.cars.every(c=>c.u>1)'),'both moving');
  if(Math.abs(b.eval('game.cars[0].progress')-a.eval('game.cars[1].progress'))>10)throw Error('sync');
  await wait(()=>[a,b].every(w=>w.eval('Number.isFinite(pingMs)')),'network RTT');
  a.eval('game.cars[1].finished=game.time');
  await wait(()=>b.eval("state==='done'")&&a.eval("state==='done'"),'end');
  if(!b.document.getElementById('title').textContent.startsWith('ชนะ')||!a.document.getElementById('title').textContent.startsWith('แพ้'))throw Error('result');
  for(const w of [a,b])w.document.getElementById('back').click();
  await fetch('/pass',{method:'POST'});
 }catch(e){await fetch('/fail',{method:'POST',body:String(e.stack)})}
}
const dir=mkdtempSync(tmpdir()+'/diao-rtc-');
let done;
const result=new Promise(resolve=>done=resolve);
const server=createServer((req,res)=>{
 if(req.method==='POST'){
  let body='';req.on('data',chunk=>body+=chunk);
  req.on('end',()=>{res.end();done(req.url==='/pass'?'':body||'failed')});return;
 }
 res.setHeader('Content-Type','text/html;charset=utf-8');
 res.end(req.url==='/'?'<iframe src="/game"></iframe><iframe src="/game"></iframe><script>onload='+check.toString()+'</script>':page);
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const browser=spawn('google-chrome',['--headless','--disable-background-timer-throttling','--disable-renderer-backgrounding','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+dir,'http://127.0.0.1:'+server.address().port],{stdio:'ignore'});
const timer=setTimeout(()=>done('timeout'),70000);
try{
 const err=await result;
 if(err)throw Error(err);
 console.log('PASS WebRTC two Chrome frames, controls, snapshots and result');
}finally{
 clearTimeout(timer);server.close();server.closeAllConnections();browser.kill();await once(browser,'exit');
 rmSync(dir,{recursive:true,force:true,maxRetries:5});
}
