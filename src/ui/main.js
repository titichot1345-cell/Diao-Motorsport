import { createInputController } from './input.js';
import { bindHud } from './hud.js';
import { bindStage } from './stage.js';
import { loadPhysicsModule } from './physics-loader.js';

const hud = bindHud(document);
const stage = bindStage(document);
const physics = await loadPhysicsModule();
hud.showPhysicsStatus(physics);
const initialReadout = physics.ready ? physics.session.readout() : null;
hud.renderReadout(initialReadout);
stage.render(initialReadout);

const input = createInputController(document, {
  onReset() {
    physics.session?.reset();
    const readout = physics.ready ? physics.session.readout() : null;
    hud.renderReadout(readout);
    stage.render(readout);
  },
});

window.addEventListener('error', (event) => {
  hud.showRuntimeError(`ข้อผิดพลาดที่ไม่ได้จับ: ${event.message || 'unknown'}`);
});
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason && event.reason.message ? event.reason.message : String(event.reason);
  hud.showRuntimeError(`คำสัญญาที่ล้มเหลว: ${reason}`);
});

let lastStamp = performance.now();

document.addEventListener('visibilitychange', () => {
  lastStamp = performance.now();
});

function tick(now) {
  const dt = Math.min(0.25, Math.max(0, (now - lastStamp) / 1000));
  lastStamp = now;
  const commands = input.getCommands();
  hud.renderCommands(commands);
  if (physics.ready && physics.session && !commands.paused) {
    try {
      physics.session.advance(commands, dt);
      const readout = physics.session.readout();
      hud.renderReadout(readout);
      stage.render(readout);
    } catch (error) {
      hud.showRuntimeError(`โมดูลจำลองล้มเหลว: ${error && error.message ? error.message : error}`);
    }
  }
  window.requestAnimationFrame(tick);
}

window.requestAnimationFrame(tick);
