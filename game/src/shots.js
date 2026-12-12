// shots.js — the four staged states the screenshots are taken from, rendered by
// the game's own code: ?shot=start shows the title over level 1, ?shot=play a
// mid-run maze with the map half filled and the clock running, ?shot=exit the
// player one step from the golden stair with the key already spent, and
// ?shot=win the level-complete screen. A plain URL with no ?shot= plays normally.

import { shortestPath } from './maze.js';

export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get('shot');
}

// Walk the solution path this many steps, collecting anything on the way, so a
// preset mid-run state looks like a real run that got there honestly.
function walkSolution(state, count) {
  const { level, player } = state;
  const path = shortestPath(level.maze, level.start.x, level.start.y, level.exit.x, level.exit.y);
  if (!path) return;
  const steps = Math.min(count, path.length - 2);
  for (let i = 1; i <= steps; i++) {
    const cell = path[i];
    player.x = cell.x;
    player.y = cell.y;
    player.rx = cell.x;
    player.ry = cell.y;
    player.steps += 1;
    player.explored.add(`${cell.x},${cell.y}`);
    const keyHere = level.keys.find((k) => !k.taken && k.x === cell.x && k.y === cell.y);
    if (keyHere) {
      keyHere.taken = true;
      player.keys += 1;
    }
  }
}

export function applyShot(state, shot) {
  const { level, player } = state;
  if (shot === 'start') {
    state.screen = 'title';
    // Light the entrance hall so the title shot still shows a real maze.
    player.explored.add('1,0');
    player.explored.add('0,1');
    return;
  }
  if (shot === 'play') {
    state.screen = 'playing';
    walkSolution(state, Math.floor(state.level.solutionLength * 0.45));
    state.elapsedMs = 47200;
    state.startedAt = performance.now() - 47200;
    return;
  }
  if (shot === 'exit') {
    state.screen = 'playing';
    // Walk to one step short of the exit, spending the key on the way.
    const path = shortestPath(level.maze, level.start.x, level.start.y, level.exit.x, level.exit.y);
    if (path) {
      for (let i = 1; i < path.length - 1; i++) {
        const cell = path[i];
        player.x = cell.x;
        player.y = cell.y;
        player.rx = cell.x;
        player.ry = cell.y;
        player.steps += 1;
        player.explored.add(`${cell.x},${cell.y}`);
        const keyHere = level.keys.find((k) => !k.taken && k.x === cell.x && k.y === cell.y);
        if (keyHere) {
          keyHere.taken = true;
          player.keys += 1;
        }
        const door = level.doors.find(
          (d) => !d.open && d.to.x === cell.x && d.to.y === cell.y,
        );
        if (door && player.keys > 0) {
          door.open = true;
          player.keys -= 1;
        }
      }
    }
    state.elapsedMs = 98400;
    state.startedAt = performance.now() - 98400;
    return;
  }
  if (shot === 'win') {
    state.screen = 'playing';
    walkSolution(state, Math.floor(state.level.solutionLength * 0.9));
    // A real run's clock for the level-complete screen.
    state.elapsedMs = 87300;
    // Finish the level for real: step onto the exit through the game event.
    state.finishLevel(true);
    state.screen = 'levelDone';
  }
}
