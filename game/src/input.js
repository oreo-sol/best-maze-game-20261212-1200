// input.js — keyboard and mouse, the two ways to play. WASD and arrows step
// one cell at once; a mouse click on a lit cell plots a walk there. B arms a
// wall-break, and the next direction key breaks that wall instead of stepping.
// Enter starts and continues, P pauses, M mutes, R restarts after a win.

const KEY_DIRS = {
  ArrowUp: 'n', KeyW: 'n',
  ArrowDown: 's', KeyS: 's',
  ArrowRight: 'e', KeyD: 'e',
  ArrowLeft: 'w', KeyA: 'w',
};

export function attachInput(canvas, hooks) {
  const keyHandler = (event) => {
    if (event.repeat) {
      // Holding a key still walks, but only one step per repeat tick.
      if (KEY_DIRS[event.code]) {
        event.preventDefault();
        hooks.onDirection(KEY_DIRS[event.code]);
      }
      return;
    }
    if (event.code === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      hooks.onConfirm();
      return;
    }
    if (event.code === 'KeyP') {
      hooks.onPause();
      return;
    }
    if (event.code === 'KeyM') {
      hooks.onMute();
      return;
    }
    if (event.code === 'KeyR') {
      hooks.onRestart();
      return;
    }
    if (event.code === 'KeyB') {
      hooks.onArmBreak();
      return;
    }
    const dir = KEY_DIRS[event.code];
    if (dir) {
      event.preventDefault();
      hooks.onDirection(dir);
    }
  };

  const clickHandler = (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (event.clientX - rect.left) * scaleX;
    const py = (event.clientY - rect.top) * scaleY;
    hooks.onClick(px, py);
  };

  window.addEventListener('keydown', keyHandler);
  canvas.addEventListener('pointerdown', clickHandler);
  return () => {
    window.removeEventListener('keydown', keyHandler);
    canvas.removeEventListener('pointerdown', clickHandler);
  };
}

// Convert a canvas pixel into a maze cell, or null when the click missed the maze.
export function pixelToCell(level, px, py, mazeRect) {
  const size = Math.min(mazeRect.w / level.cols, mazeRect.h / level.rows);
  const ox = mazeRect.x + (mazeRect.w - size * level.cols) / 2;
  const oy = mazeRect.y + (mazeRect.h - size * level.rows) / 2;
  const cx = Math.floor((px - ox) / size);
  const cy = Math.floor((py - oy) / size);
  if (cx < 0 || cy < 0 || cx >= level.cols || cy >= level.rows) return null;
  return { x: cx, y: cy };
}

export const MAZE_RECT = { x: 24, y: 84, w: 940, h: 612 };
