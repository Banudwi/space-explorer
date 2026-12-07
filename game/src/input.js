// Keyboard, mouse and touch input in one place. The game reads a thrust vector
// (WASD / arrows, or hold the pointer to fly toward it), a rescue request and
// the menu actions — never a raw event — so the world never learns about the DOM.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_MUTE = 8;
export const ACTION_HELP = 16;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  // Pointer target in canvas CSS pixels; null while the pointer is up.
  let pointer = null;
  let pointerDown = false;
  // Where the pointer went down most recently (canvas CSS pixels). A fast
  // click is down and up again before the next frame runs, so the held
  // pointer above is already gone by then — the down position is kept as a
  // one-shot so a click on a HUD button is never lost.
  let downPos = null;

  function press(code) {
    if (code === 'Space' || code === 'Enter') actions |= ACTION_CONFIRM;
    if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
    if (code === 'KeyE') actions |= ACTION_SCAN;
    if (code === 'KeyM') actions |= ACTION_MUTE;
    if (code === 'KeyH') actions |= ACTION_HELP;
  }

  window.addEventListener('keydown', (event) => {
    if (KEYMAP[event.code]) {
      keys.add(KEYMAP[event.code]);
      event.preventDefault();
    } else if (event.code === 'Space' || event.code === 'Enter') {
      press(event.code);
      event.preventDefault();
    } else {
      press(event.code);
    }
  });
  window.addEventListener('keyup', (event) => {
    if (KEYMAP[event.code]) keys.delete(KEYMAP[event.code]);
  });
  // Losing the window clears held keys so the ship never flies on by itself.
  // Pointer capture keeps drag-steering alive when the pointer leaves the
  // canvas mid-drag (touch users drag across the whole screen).
  window.addEventListener('blur', () => keys.clear());

  function setPointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  canvas.addEventListener('pointerdown', (event) => {
    pointerDown = true;
    setPointer(event);
    downPos = { x: pointer.x, y: pointer.y };
    actions |= ACTION_CONFIRM;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (pointerDown) setPointer(event);
  });
  canvas.addEventListener('pointerup', () => {
    pointerDown = false;
    pointer = null;
  });
  canvas.addEventListener('pointercancel', () => {
    pointerDown = false;
    pointer = null;
  });

  return {
    /** Thrust direction from keys, as a unit-ish vector (x, y). Zero when idle. */
    keysVector() {
      let x = 0;
      let y = 0;
      if (keys.has('left')) x -= 1;
      if (keys.has('right')) x += 1;
      if (keys.has('up')) y -= 1;
      if (keys.has('down')) y += 1;
      if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      return { x, y };
    },
    pointerTarget() {
      return pointerDown ? pointer : null;
    },
    /** Position of the most recent pointerdown, in canvas CSS pixels; one-shot. */
    takeDownPosition() {
      const taken = downPos;
      downPos = null;
      return taken;
    },
    /** True while the pointer is held down (driving or click-rescuing). */
    isPointerDown() {
      return pointerDown;
    },
    /** One-shot actions since the last call; reading them clears them. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
