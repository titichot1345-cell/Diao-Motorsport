const PHYSICS_MODULE_URL = new URL('../physics/index.js', import.meta.url);

// PR #3 (b8a3fe9) public surface only: createState, step, getSpeed, getReadout.
// Do not call createSimulation, stepSimulation, or readState.

const MISSING_TH =
  'โมดูลจำลองยังไม่อยู่บนสาขานี้ (src/physics/index.js) หน้านี้ยังใช้ดูแผงสถานะและทดลองป้อนคำสั่งได้ จะไม่แสดงความเร็วจำลอง';

const INCOMPLETE_TH =
  'โมดูลจำลองโหลดแล้ว แต่ยังไม่มี createState / step / getSpeed / getReadout หน้านี้จึงยังไม่แสดงความเร็วจำลอง';

const READY_TH =
  'เชื่อมโมดูลจำลองแล้ว ค่าความเร็วมาจาก getSpeed และ getReadout ของ PR ฟิสิกส์ (หน่วย SI) ไม่ใช่ค่าสมมติบนแผงนี้';

const REQUIRED = ['createState', 'step', 'getSpeed', 'getReadout'];

function clamp01(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  if (number < 0) return 0;
  if (number > 1) return 1;
  return number;
}

function finiteDtSeconds(dt) {
  const number = Number(dt);
  return Number.isFinite(number) && number >= 0 ? number : 0;
}

export function hasPhysicsApi(module) {
  return Boolean(module && REQUIRED.every((name) => typeof module[name] === 'function'));
}

export function bindPhysicsSession(module) {
  let state = module.createState();
  return {
    reset() {
      state = module.createState();
    },
    advance(input, dt) {
      state = module.step(
        state,
        { throttle: clamp01(input.throttle), brake: clamp01(input.brake) },
        finiteDtSeconds(dt),
      );
    },
    readout() {
      const speed_m_s = module.getSpeed(state);
      const fields = module.getReadout(state) || {};
      const position = fields.position_m || {};
      return {
        speed_m_s,
        time_s: fields.time_s,
        tick: fields.tick,
        heading_rad: fields.heading_rad,
        mass_kg: fields.mass_kg,
        position_m: { x: position.x, y: position.y },
      };
    },
  };
}

export async function loadPhysicsModule() {
  let module;
  try {
    module = await import(PHYSICS_MODULE_URL);
  } catch (error) {
    return {
      ready: false,
      session: null,
      messageTh: MISSING_TH,
      errorName: error && error.name ? String(error.name) : 'Error',
    };
  }

  if (!hasPhysicsApi(module)) {
    return {
      ready: false,
      session: null,
      messageTh: INCOMPLETE_TH,
      errorName: '',
    };
  }

  try {
    return {
      ready: true,
      session: bindPhysicsSession(module),
      messageTh: READY_TH,
      errorName: '',
    };
  } catch (error) {
    return {
      ready: false,
      session: null,
      messageTh: INCOMPLETE_TH,
      errorName: error && error.name ? String(error.name) : 'Error',
    };
  }
}
