// ASTRA DRIFT — keyboard and mouse. WASD or arrows thrust (the ship drifts,
// it never stops on a dime), E or a mouse click scans the nearest body in
// range, Enter or a click starts, P pauses.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;

const THRUST_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  let clicked = false;

  function onKeyDown(event) {
    if (event.code === 'Enter' || event.code === 'Space') queued |= ACTION_CONFIRM;
    else if (event.code === 'KeyP' || event.code === 'Escape') queued |= ACTION_PAUSE;
    else if (event.code === 'KeyE') queued |= ACTION_SCAN;
    if (THRUST_KEYS[event.code] || event.code === 'Space') event.preventDefault();
    held.add(event.code);
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function onMouseDown(event) {
    event.preventDefault();
    clicked = true;
    queued |= ACTION_SCAN;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    /** Normalised thrust direction from the keys held this frame. */
    direction() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = THRUST_KEYS[code];
        if (dir) {
          x += dir[0];
          y += dir[1];
        }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0, thrusting: false, power: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length, thrusting: true, power: 1 };
    },
    /** The queued one-shot actions, cleared as they are read. */
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
    /** True once when the player clicked the canvas. */
    takeClick() {
      const was = clicked;
      clicked = false;
      return was;
    },
  };
}
