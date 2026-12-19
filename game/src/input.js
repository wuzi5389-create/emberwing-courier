// Keyboard and mouse controls. Arrows / WASD fly the stick, W-S or
// Shift-Ctrl work the throttle, the mouse steers when held down.
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { down: false, x: 0, y: 0 };
  const pressed = new Set();

  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointerdown', (e) => { mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY; });
  addEventListener('pointerup', () => { mouse.down = false; });
  addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });

  return {
    // One frame of stick and throttle intent, each axis in -1..1.
    read(width, height) {
      let pitch = 0, roll = 0, throttleDelta = 0;
      if (keys.has('ArrowDown')) pitch += 1; // pull back, nose up
      if (keys.has('ArrowUp')) pitch -= 1;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
      if (keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight')) throttleDelta += 1;
      if (keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight')) throttleDelta -= 1;
      if (mouse.down) {
        roll = Math.max(-1, Math.min(1, (mouse.x / width - 0.5) * 2.4));
        pitch = Math.max(-1, Math.min(1, (mouse.y / height - 0.5) * 2.2));
      }
      return { pitch, roll, throttleDelta };
    },
    // True once per physical key press, for menus and pause.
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
