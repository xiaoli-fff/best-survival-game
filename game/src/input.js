// Keyboard and pointer input. Held keys give a steering vector; one-shot presses
// (confirm, pause, gather, attack, eat, craft, use-item) are queued as bit flags
// and taken once by the loop, so a press between two frames is never lost and
// never counted twice. Craft-menu number keys are delivered as a craft id.

import { CRAFTS } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_ATTACK = 8;
export const ACTION_EAT = 16;
export const ACTION_CRAFT_MENU = 32;
export const ACTION_BANDAGE = 64;
export const ACTION_BELL = 128;
export const ACTION_MUTE = 256;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

const CRAFT_KEYS = {};
for (const c of CRAFTS) CRAFT_KEYS['Digit' + c.key] = c.id;
CRAFT_KEYS['Minus'] = 'net';
CRAFT_KEYS['Equal'] = 'bell';

export function createInput(target) {
  let up = false; let down = false; let left = false; let right = false;
  let actions = 0;
  let craftId = null;
  let clickX = 0; let clickY = 0; let clicked = false;

  function clearKeys() {
    up = down = left = right = false;
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyE') {
      if (!event.repeat) actions |= ACTION_GATHER;
    } else if (event.code === 'KeyQ') {
      if (!event.repeat) actions |= ACTION_EAT;
    } else if (event.code === 'KeyC') {
      if (!event.repeat) actions |= ACTION_CRAFT_MENU;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (CRAFT_KEYS[event.code]) {
      if (!event.repeat) craftId = CRAFT_KEYS[event.code];
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', clearKeys);
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    clickX = ((event.clientX - rect.left) / rect.width) * 1280;
    clickY = ((event.clientY - rect.top) / rect.height) * 480;
    clicked = true;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Steering vector in [-1, 1] on each axis. */
    move() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** A craft-menu key pressed since the last call, or null. */
    takeCraft() {
      const taken = craftId;
      craftId = null;
      return taken;
    },
    /** A pointer click since the last call: {x, y} in canvas space, or null. */
    takeClick() {
      if (!clicked) return null;
      clicked = false;
      return { x: clickX, y: clickY };
    },
  };
}
