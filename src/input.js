function controls(reset) {
  const held=new Set(), pointers=new Map(), keys=new Set();
  const mapping={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',
    KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',KeyX:'reverse'};
  const buttons=document.querySelectorAll('[data-control]');
  function sync(){
    held.clear();
    for(const code of keys) held.add(mapping[code]);
    for(const action of pointers.values()) held.add(action);
    for(const b of buttons) b.classList.toggle('active',held.has(b.dataset.control));
  }
  function clear(){ keys.clear(); pointers.clear(); sync(); }
  function restart(){ clear(); reset(); }
  document.querySelector('#reset').onclick=restart;
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
    if(e.code==='KeyR')restart();
    if(mapping[e.code]){e.preventDefault(); keys.add(e.code);sync();}
  });
  window.addEventListener('keyup',e=>{keys.delete(e.code);sync();});
  for(const b of buttons){
    b.onpointerdown=e=>{
      e.preventDefault(); b.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,b.dataset.control); sync();
    };
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{pointers.delete(e.pointerId);sync();};
  }
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',clear);
  return held;
}
