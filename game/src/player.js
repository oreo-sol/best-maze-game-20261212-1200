// player.js — the lantern-bearer: where they stand, where they are headed, and
// how they get there. Movement is grid-stepped but animated smoothly, so a key
// press answers at once and the walk still reads as a walk. Click-to-move follows
// the shortest path one cell at a time, and stops dead at a locked door or a wall.

import { openNeighbours, shortestPath } from './maze.js';
import { doorBetween } from './levels.js';

export function createPlayer(level) {
  return {
    x: level.start.x,
    y: level.start.y,
    // Render position in cell units, eased toward x/y while walking.
    rx: level.start.x,
    ry: level.start.y,
    facing: 's',
    moving: false,
    // A queued click-to-move path, as a list of cells still to walk.
    path: null,
    // Bump shake, in pixels, decaying each frame after a thud.
    bump: 0,
    bumpDir: { dx: 0, dy: 0 },
    keys: 0,
    steps: 0,
    // Cells the lantern has ever lit, keyed "x,y" — the minimap's memory.
    explored: new Set([`${level.start.x},${level.start.y}`]),
  };
}

function canStep(level, player, nx, ny) {
  if (nx < 0 || ny < 0 || nx >= level.cols || ny >= level.rows) return { ok: false, reason: 'edge' };
  const neighbours = openNeighbours(level.maze, player.x, player.y);
  if (!neighbours.some((n) => n.x === nx && n.y === ny)) return { ok: false, reason: 'wall' };
  const door = doorBetween(level, player.x, player.y, nx, ny);
  if (door) {
    if (player.keys > 0) return { ok: true, door };
    return { ok: false, reason: 'door' };
  }
  return { ok: true };
}

// One step toward (nx, ny). Returns what happened: 'moved', 'bump', 'door'
// (locked, no key), or 'unlock' (a key was spent and the door opened).
export function stepTo(level, player, nx, ny, onEvent) {
  const check = canStep(level, player, nx, ny);
  if (!check.ok) {
    player.bump = 7;
    player.bumpDir = { dx: Math.sign(nx - player.x), dy: Math.sign(ny - player.y) };
    onEvent(check.reason === 'door' ? 'door' : 'bump', { x: nx, y: ny });
    return check.reason === 'door' ? 'door' : 'bump';
  }
  if (check.door) {
    check.door.open = true;
    player.keys -= 1;
    onEvent('unlock', { door: check.door });
  }
  player.x = nx;
  player.y = ny;
  player.steps += 1;
  player.explored.add(`${nx},${ny}`);
  const keyHere = level.keys.find((k) => !k.taken && k.x === nx && k.y === ny);
  if (keyHere) {
    keyHere.taken = true;
    player.keys += 1;
    onEvent('key', { key: keyHere });
  }
  if (nx === level.exit.x && ny === level.exit.y) onEvent('exit', {});
  onEvent('moved', { x: nx, y: ny });
  return 'moved';
}

const DIR_VECTORS = {
  n: { dx: 0, dy: -1 },
  s: { dx: 0, dy: 1 },
  e: { dx: 1, dy: 0 },
  w: { dx: -1, dy: 0 },
};

// A key press: one step in that direction. Cancels any click-to-move path,
// because the player's own key always wins over the queued walk.
export function stepDirection(level, player, dir, onEvent) {
  const v = DIR_VECTORS[dir];
  if (!v) return 'idle';
  player.path = null;
  player.facing = dir;
  return stepTo(level, player, player.x + v.dx, player.y + v.dy, onEvent);
}

// Click-to-move: plot the shortest open route to the clicked cell and queue it.
// Locked doors count as shut while plotting, so the walk never promises a route
// it cannot take.
export function plotPath(level, player, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= level.cols || ty >= level.rows) return false;
  if (tx === player.x && ty === player.y) return false;
  const blocked = new Set();
  for (const d of level.doors) {
    if (!d.open) {
      blocked.add(`${d.to.x},${d.to.y}:${d.from.x},${d.from.y}`);
      blocked.add(`${d.from.x},${d.from.y}:${d.to.x},${d.to.y}`);
    }
  }
  const path = shortestPath(level.maze, player.x, player.y, tx, ty, blocked);
  if (!path || path.length < 2) return false;
  player.path = path.slice(1);
  return true;
}

// Advance the queued path by one cell. Called on a timer while a path is queued.
export function followPath(level, player, onEvent) {
  if (!player.path || player.path.length === 0) {
    player.path = null;
    return 'idle';
  }
  const next = player.path[0];
  const dx = next.x - player.x;
  const dy = next.y - player.y;
  player.facing = dx === 1 ? 'e' : dx === -1 ? 'w' : dy === 1 ? 's' : 'n';
  const result = stepTo(level, player, next.x, next.y, onEvent);
  if (result === 'moved') player.path.shift();
  else player.path = null;
  return result;
}

// Ease the rendered position toward the grid cell. Returns true while still moving.
export function animatePlayer(player, dt) {
  const speed = 9; // cells per second of easing
  const dx = player.x - player.rx;
  const dy = player.y - player.ry;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.005) {
    player.rx = player.x;
    player.ry = player.y;
    player.moving = false;
    return false;
  }
  const step = Math.min(dist, speed * dt);
  player.rx += (dx / dist) * step;
  player.ry += (dy / dist) * step;
  player.moving = true;
  return true;
}

export function decayBump(player, dt) {
  if (player.bump <= 0) return;
  player.bump = Math.max(0, player.bump - 42 * dt);
}
