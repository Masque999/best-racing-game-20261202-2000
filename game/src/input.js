// Keyboard + mouse input. Keyboard drives (WASD / arrows, Space to drift);
// the mouse picks cars and presses the on-screen buttons. Both are read by the
// game loop through one small state object.

export function makeInput() {
  return {
    keys: new Set(),
    // Mouse steering: holding the left button steers toward the cursor.
    mouseDown: false, mouseX: 0, mouseY: 0,
    mouseSteer: false,
  };
}

export function bindInput(input, canvas) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    input.keys.add(e.key.toLowerCase());
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('mousedown', (e) => {
    input.mouseDown = true;
    input.mouseX = e.clientX; input.mouseY = e.clientY;
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });
  window.addEventListener('mousemove', (e) => {
    input.mouseX = e.clientX; input.mouseY = e.clientY;
  });
}

// Driving intent for this frame: throttle -1..1, steer -1..1, drift bool.
// Mouse steering only engages while the button is held over the road area
// (not over a menu), and only when the keyboard is not steering.
export function readDrive(input, canvasWidth) {
  const k = input.keys;
  let throttle = 0;
  if (k.has('w') || k.has('arrowup')) throttle += 1;
  if (k.has('s') || k.has('arrowdown')) throttle -= 1;
  let steer = 0;
  if (k.has('a') || k.has('arrowleft')) steer -= 1;
  if (k.has('d') || k.has('arrowright')) steer += 1;
  const drift = k.has(' ');
  if (steer === 0 && input.mouseDown && input.mouseSteer) {
    // Steer toward the cursor: left half = left, right half = right.
    const off = (input.mouseX - canvasWidth / 2) / (canvasWidth / 2);
    steer = Math.max(-1, Math.min(1, off * 1.6));
    if (Math.abs(off) < 0.08) steer = 0;
  }
  return { throttle, steer, drift };
}

export function pressed(input, ...keys) {
  return keys.some((key) => input.keys.has(key));
}
