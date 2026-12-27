function percent(value) {
  return `${Math.round(value * 100)}%`;
}

function steerLabel(value) {
  if (value < -0.01) return 'ซ้าย';
  if (value > 0.01) return 'ขวา';
  return 'กลาง';
}

export function bindHud(root = document) {
  const banner = root.querySelector('[data-testid="physics-status"]');
  const pauseFlag = root.querySelector('[data-testid="pause-flag"]');
  const pauseButton = root.querySelector('[data-testid="pause-button"]');
  const errorBox = root.querySelector('[data-testid="runtime-errors"]');
  const fills = {
    throttle: root.querySelector('[data-fill="throttle"]'),
    brake: root.querySelector('[data-fill="brake"]'),
    steer: root.querySelector('[data-fill="steer"]'),
  };
  const meters = {
    throttle: root.querySelector('[data-bind="throttle"]'),
    brake: root.querySelector('[data-bind="brake"]'),
    steer: root.querySelector('[data-bind="steer"]'),
  };
  const readouts = {
    throttle: root.querySelector('[data-readout="throttle"]'),
    brake: root.querySelector('[data-readout="brake"]'),
    steer: root.querySelector('[data-readout="steer"]'),
  };
  const sim = {
    speed: root.querySelector('[data-sim="speed"]'),
    time: root.querySelector('[data-sim="time"]'),
    position: root.querySelector('[data-sim="position"]'),
    source: root.querySelector('[data-sim="source"]'),
  };

  return {
    showPhysicsStatus(result) {
      if (!banner) return;
      banner.textContent = result.messageTh;
      banner.dataset.state = result.ready ? 'loaded' : 'missing';
    },
    renderReadout(readout) {
      if (!readout) {
        if (sim.speed) sim.speed.textContent = '—';
        if (sim.time) sim.time.textContent = '—';
        if (sim.position) sim.position.textContent = '—';
        if (sim.source) sim.source.textContent = 'ยังไม่ใช่ผลจำลอง';
        return;
      }
      if (sim.speed) {
        sim.speed.textContent = Number.isFinite(readout.speed_m_s)
          ? `${readout.speed_m_s.toFixed(2)} m/s`
          : '—';
      }
      if (sim.time) {
        sim.time.textContent = Number.isFinite(readout.time_s)
          ? `${readout.time_s.toFixed(2)} s`
          : '—';
      }
      if (sim.position) {
        const x = readout.position_m?.x;
        sim.position.textContent = Number.isFinite(x) ? `${x.toFixed(2)} m` : '—';
      }
      if (sim.source) sim.source.textContent = 'getSpeed / getReadout';
    },
    renderCommands(commands) {
      if (fills.throttle) fills.throttle.style.width = percent(commands.throttle);
      if (fills.brake) fills.brake.style.width = percent(commands.brake);
      if (meters.throttle) meters.throttle.setAttribute('aria-valuenow', String(Math.round(commands.throttle * 100)));
      if (meters.brake) meters.brake.setAttribute('aria-valuenow', String(Math.round(commands.brake * 100)));
      if (readouts.throttle) readouts.throttle.textContent = percent(commands.throttle);
      if (readouts.brake) readouts.brake.textContent = percent(commands.brake);
      if (readouts.steer) readouts.steer.textContent = steerLabel(commands.steer);
      if (meters.steer) meters.steer.setAttribute('aria-valuenow', String(commands.steer));
      if (fills.steer) {
        const magnitude = Math.abs(commands.steer) * 50;
        fills.steer.style.width = `${magnitude}%`;
        fills.steer.style.left = commands.steer < 0 ? `${50 - magnitude}%` : '50%';
      }
      if (pauseFlag) pauseFlag.hidden = !commands.paused;
      if (pauseButton) {
        pauseButton.textContent = commands.paused ? 'รับคำสั่งต่อ' : 'หยุดรับคำสั่ง';
      }
    },
    showRuntimeError(message) {
      if (!errorBox) return;
      errorBox.hidden = false;
      errorBox.textContent = message;
    },
  };
}
