// Keyboard, mouse, touch and gamepad controls.
// Arrows / A-D fly the stick, W-S or Shift-Ctrl work the throttle,
// Q-E rudder, Space airbrake, F flaps, C camera, M mute, P pause.
// Mouse: hold and steer. Touch: left thumb is the stick, right thumb
// slides for throttle. Gamepad: left stick + triggers if one is present.
const clampAxis = (v) => Math.max(-1, Math.min(1, v));

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { down: false, x: 0, y: 0 };
  // Touch state is exposed so the HUD can draw the thumb controls.
  const touch = {
    stickId: null, stickOx: 0, stickOy: 0, stickX: 0, stickY: 0,
    throttleId: null, throttleOy: 0, throttleDelta: 0,
    active: false,
  };

  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); mouse.down = false; });

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    if (e.pointerType === 'touch') {
      touch.active = true;
      if (e.clientX < innerWidth * 0.55 && touch.stickId === null) {
        touch.stickId = e.pointerId;
        touch.stickOx = touch.stickX = e.clientX;
        touch.stickOy = touch.stickY = e.clientY;
      } else if (touch.throttleId === null) {
        touch.throttleId = e.pointerId;
        touch.throttleOy = e.clientY;
        touch.throttleDelta = 0;
      }
    } else {
      mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY;
    }
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerId === touch.stickId) { touch.stickX = e.clientX; touch.stickY = e.clientY; }
    else if (e.pointerId === touch.throttleId) {
      touch.throttleDelta = clampAxis((touch.throttleOy - e.clientY) / 90);
    } else { mouse.x = e.clientX; mouse.y = e.clientY; }
  });
  const release = (e) => {
    if (e.pointerId === touch.stickId) touch.stickId = null;
    if (e.pointerId === touch.throttleId) { touch.throttleId = null; touch.throttleDelta = 0; }
    if (e.pointerType !== 'touch') mouse.down = false;
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);

  function gamepadAxes() {
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const pad of pads) {
        if (!pad || !pad.connected) continue;
        const dead = (v) => (Math.abs(v) < 0.14 ? 0 : v);
        const rt = pad.buttons[7]?.value || 0, lt = pad.buttons[6]?.value || 0;
        return {
          roll: dead(pad.axes[0] || 0),
          pitch: dead(pad.axes[1] || 0),       // stick back = climb, like the real thing
          throttleDelta: rt - lt,
          brake: !!pad.buttons[0]?.pressed,
          any: Math.abs(pad.axes[0] || 0) > 0.2 || Math.abs(pad.axes[1] || 0) > 0.2 || rt > 0.1,
        };
      }
    } catch { /* no gamepad support: keyboard it is */ }
    return null;
  }

  return {
    touch,
    // One frame of stick, throttle, rudder and brake intent.
    read(width, height) {
      let pitch = 0, roll = 0, throttleDelta = 0, rudder = 0;
      if (keys.has('ArrowDown')) pitch += 1; // pull back, nose up
      if (keys.has('ArrowUp')) pitch -= 1;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
      if (keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight')) throttleDelta += 1;
      if (keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight')) throttleDelta -= 1;
      if (keys.has('KeyQ')) rudder -= 1;
      if (keys.has('KeyE')) rudder += 1;
      const brake = keys.has('Space');

      if (mouse.down) {
        roll = clampAxis((mouse.x / width - 0.5) * 2.4);
        pitch = clampAxis((mouse.y / height - 0.5) * 2.2);
      }
      if (touch.stickId !== null) {
        roll = clampAxis((touch.stickX - touch.stickOx) / 70);
        pitch = clampAxis((touch.stickY - touch.stickOy) / 70);
      }
      if (touch.throttleId !== null) throttleDelta = touch.throttleDelta;

      const pad = gamepadAxes();
      if (pad && pad.any) {
        roll = pad.roll; pitch = pad.pitch;
        if (pad.throttleDelta) throttleDelta = pad.throttleDelta;
      }
      return { pitch, roll, throttleDelta, rudder, brake: brake || !!pad?.brake };
    },
    // True once per physical key press, for menus and toggles.
    consume(code) {
      const hit = pressed.has(code);
      pressed.delete(code);
      return hit;
    },
    anyKey() {
      const hit = pressed.size > 0;
      pressed.clear();
      return hit;
    },
  };
}
