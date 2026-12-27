const KEY_THROTTLE = new Set(['KeyW', 'ArrowUp']);
const KEY_BRAKE = new Set(['KeyS', 'ArrowDown', 'Space']);
const KEY_LEFT = new Set(['KeyA', 'ArrowLeft']);
const KEY_RIGHT = new Set(['KeyD', 'ArrowRight']);

function emptyHeld() {
  return {
    throttle: false,
    brake: false,
    left: false,
    right: false,
  };
}

export function createInputController(root = document, hooks = {}) {
  const keyboard = emptyHeld();
  const pointer = emptyHeld();
  const analog = {
    throttle: 0,
    brake: 0,
    steer: 0,
  };
  let paused = false;

  function combinedHeld() {
    return {
      throttle: keyboard.throttle || pointer.throttle,
      brake: keyboard.brake || pointer.brake,
      left: keyboard.left || pointer.left,
      right: keyboard.right || pointer.right,
    };
  }

  function syncFromSources() {
    const held = combinedHeld();
    analog.throttle = held.throttle ? 1 : 0;
    analog.brake = held.brake ? 1 : 0;
    analog.steer = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  }

  function clearSource(source) {
    source.throttle = false;
    source.brake = false;
    source.left = false;
    source.right = false;
  }

  function clearAllSources() {
    clearSource(keyboard);
    clearSource(pointer);
    root.querySelectorAll('[data-hold].is-held').forEach((button) => {
      button.classList.remove('is-held');
    });
  }

  function onKey(event, down) {
    const code = event.code;
    if (code === 'KeyP' && down && !event.repeat) {
      event.preventDefault();
      paused = !paused;
      if (paused) {
        analog.throttle = 0;
        analog.brake = 0;
        analog.steer = 0;
      } else {
        syncFromSources();
      }
      return;
    }
    if (code === 'KeyR' && down && !event.repeat) {
      event.preventDefault();
      clearAllSources();
      analog.throttle = analog.brake = analog.steer = 0;
      hooks.onReset?.();
      return;
    }
    const mapped =
      KEY_THROTTLE.has(code) || KEY_BRAKE.has(code) || KEY_LEFT.has(code) || KEY_RIGHT.has(code);
    if (!mapped) return;
    event.preventDefault();
    if (paused) return;
    if (KEY_THROTTLE.has(code)) keyboard.throttle = down;
    if (KEY_BRAKE.has(code)) keyboard.brake = down;
    if (KEY_LEFT.has(code)) keyboard.left = down;
    if (KEY_RIGHT.has(code)) keyboard.right = down;
    syncFromSources();
  }

  function bindHoldButton(button) {
    const channel = button.getAttribute('data-hold');
    const value = Number(button.getAttribute('data-value') || '1');
    if (!channel) return;

    let activePointerId = null;

    const apply = (down) => {
      button.classList.toggle('is-held', down);
      if (paused) return;
      if (channel === 'steer') {
        if (value < 0) pointer.left = down;
        if (value > 0) pointer.right = down;
      } else if (channel === 'throttle') {
        pointer.throttle = down;
      } else if (channel === 'brake') {
        pointer.brake = down;
      }
      syncFromSources();
    };

    const release = () => {
      if (activePointerId == null && !button.classList.contains('is-held')) return;
      activePointerId = null;
      apply(false);
    };

    const onDown = (event) => {
      event.preventDefault();
      activePointerId = typeof event.pointerId === 'number' ? event.pointerId : null;
      if (typeof event.pointerId === 'number') {
        try {
          button.setPointerCapture(event.pointerId);
        } catch {
          /* Capture is optional; pointerleave and window pointerup still release the hold. */
        }
      }
      apply(true);
    };

    const onPointerEnd = (event) => {
      if (activePointerId != null && typeof event.pointerId === 'number' && event.pointerId !== activePointerId) {
        return;
      }
      event.preventDefault();
      release();
    };

    const onPointerLeave = (event) => {
      if (activePointerId == null) return;
      if (typeof event.pointerId === 'number' && event.pointerId !== activePointerId) return;
      release();
    };

    button.addEventListener('pointerdown', onDown);
    button.addEventListener('pointerup', onPointerEnd);
    button.addEventListener('pointercancel', onPointerEnd);
    button.addEventListener('pointerleave', onPointerLeave);
    button.addEventListener('lostpointercapture', onPointerEnd);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
  }

  window.addEventListener('keydown', (event) => onKey(event, true));
  window.addEventListener('keyup', (event) => onKey(event, false));
  window.addEventListener('blur', () => {
    clearAllSources();
    if (!paused) syncFromSources();
  });

  root.querySelectorAll('[data-hold]').forEach(bindHoldButton);
  root.querySelectorAll('[data-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const action = button.getAttribute('data-action');
      if (action === 'pause') {
        paused = !paused;
        if (paused) {
          analog.throttle = analog.brake = analog.steer = 0;
        } else {
          syncFromSources();
        }
      }
      if (action === 'reset') {
        clearAllSources();
        analog.throttle = analog.brake = analog.steer = 0;
        hooks.onReset?.();
      }
    });
  });

  return {
    getCommands() {
      return {
        throttle: analog.throttle,
        brake: analog.brake,
        steer: analog.steer,
        paused,
      };
    },
  };
}
