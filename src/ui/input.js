const KEY_THROTTLE = new Set(['KeyW', 'ArrowUp']);
const KEY_BRAKE = new Set(['KeyS', 'ArrowDown', 'Space']);
const KEY_LEFT = new Set(['KeyA', 'ArrowLeft']);
const KEY_RIGHT = new Set(['KeyD', 'ArrowRight']);

export function createInputController(root = document, hooks = {}) {
  const held = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
  };
  const analog = {
    throttle: 0,
    brake: 0,
    steer: 0,
  };
  let paused = false;

  function syncFromKeys() {
    analog.throttle = held.throttle ? 1 : 0;
    analog.brake = held.brake ? 1 : 0;
    analog.steer = (held.right ? 1 : 0) - (held.left ? 1 : 0);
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
        syncFromKeys();
      }
      return;
    }
    if (code === 'KeyR' && down && !event.repeat) {
      event.preventDefault();
      held.throttle = held.brake = held.left = held.right = false;
      analog.throttle = analog.brake = analog.steer = 0;
      hooks.onReset?.();
      return;
    }
    const mapped =
      KEY_THROTTLE.has(code) || KEY_BRAKE.has(code) || KEY_LEFT.has(code) || KEY_RIGHT.has(code);
    if (!mapped) return;
    event.preventDefault();
    if (paused) return;
    if (KEY_THROTTLE.has(code)) held.throttle = down;
    if (KEY_BRAKE.has(code)) held.brake = down;
    if (KEY_LEFT.has(code)) held.left = down;
    if (KEY_RIGHT.has(code)) held.right = down;
    syncFromKeys();
  }

  function bindHoldButton(button) {
    const channel = button.getAttribute('data-hold');
    const value = Number(button.getAttribute('data-value') || '1');
    if (!channel) return;

    const apply = (down) => {
      button.classList.toggle('is-held', down);
      if (paused) return;
      if (channel === 'steer') {
        if (value < 0) held.left = down;
        if (value > 0) held.right = down;
      } else if (channel === 'throttle') {
        held.throttle = down;
      } else if (channel === 'brake') {
        held.brake = down;
      }
      syncFromKeys();
    };

    const onDown = (event) => {
      event.preventDefault();
      if (typeof event.pointerId === 'number') {
        try {
          button.setPointerCapture(event.pointerId);
        } catch {
          /* pointer capture is optional; mouse tests still hold via pointerup */
        }
      }
      apply(true);
    };
    const onUp = (event) => {
      event.preventDefault();
      apply(false);
    };
    button.addEventListener('pointerdown', onDown);
    button.addEventListener('pointerup', onUp);
    button.addEventListener('pointercancel', onUp);
  }

  window.addEventListener('keydown', (event) => onKey(event, true));
  window.addEventListener('keyup', (event) => onKey(event, false));
  window.addEventListener('blur', () => {
    held.throttle = held.brake = held.left = held.right = false;
    if (!paused) syncFromKeys();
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
          syncFromKeys();
        }
      }
      if (action === 'reset') {
        held.throttle = held.brake = held.left = held.right = false;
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
