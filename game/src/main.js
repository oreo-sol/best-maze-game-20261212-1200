// main.js — the game itself: state, the loop, and the wiring between the
// modules. One state object is passed around; screens are 'title', 'playing',
// 'levelDone', 'won' and 'paused'. The timer runs only while a level is being
// played, and a wrong turn costs steps while the clock keeps running.

import { buildLevel, LEVELS } from './levels.js';
import { createPlayer, stepDirection, plotPath, followPath, animatePlayer, decayBump } from './player.js';
import { drawGame, VIEW } from './render.js';
import { attachInput, pixelToCell, MAZE_RECT } from './input.js';
import { sounds, setMuted, isMuted } from './audio.js';
import { shotFromUrl, applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const state = {
  level: null,
  player: null,
  screen: 'title',
  elapsedMs: 0,
  startedAt: null,
  timerRunning: false,
  levelStats: null,
  totals: { ms: 0, steps: 0, bestLevel: '', bestMs: Infinity },
  levelTimes: [],
  breakArmed: false,
  statusEl: document.getElementById('status'),
};

function loadLevel(index) {
  state.level = buildLevel(index);
  state.player = createPlayer(state.level);
  state.elapsedMs = 0;
  state.startedAt = null;
  state.timerRunning = false;
  state.levelStats = null;
  state.breakArmed = false;
  announce(`Level ${index + 1}: ${state.level.name}. ${state.level.blurb}`);
}

function announce(text) {
  if (state.statusEl) state.statusEl.textContent = text;
}

function startTimerIfNeeded() {
  if (!state.timerRunning) {
    state.timerRunning = true;
    state.startedAt = performance.now() - state.elapsedMs;
  }
}

function stopTimer() {
  if (state.timerRunning) {
    state.elapsedMs = performance.now() - state.startedAt;
    state.timerRunning = false;
  }
}

function onGameEvent(type, detail) {
  if (type === 'moved') {
    startTimerIfNeeded();
    sounds.step(state.player.steps % 2 === 0);
  } else if (type === 'bump') {
    sounds.bump();
  } else if (type === 'door') {
    sounds.locked();
    announce('A locked door. Find its key first.');
  } else if (type === 'key') {
    sounds.key();
    announce('Key found! It opens one locked door.');
  } else if (type === 'unlock') {
    sounds.unlock();
    announce('The locked door swings open.');
  } else if (type === 'exit') {
    finishLevel();
  }
}

// Break one wall: the B key arms it, the next direction picks the wall.
// One break per level, so the choice of where to cut matters.
function breakWall(dir) {
  const { level, player } = state;
  if (level.breaksLeft <= 0) {
    state.breakArmed = false;
    announce('No wall-breaks left on this level.');
    return;
  }
  const vec = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[dir];
  const nx = player.x + vec[0];
  const ny = player.y + vec[1];
  if (nx < 0 || ny < 0 || nx >= level.cols || ny >= level.rows) {
    state.breakArmed = false;
    return;
  }
  const cell = level.maze.cells[player.y][player.x];
  const wallKey = { n: 'n', s: 's', e: 'e', w: 'w' }[dir];
  const oppositeKey = { n: 's', s: 'n', e: 'w', w: 'e' }[dir];
  if (!cell[wallKey]) {
    // No wall that way: just walk instead.
    state.breakArmed = false;
    stepDirection(level, player, dir, onGameEvent);
    return;
  }
  cell[wallKey] = false;
  level.maze.cells[ny][nx][oppositeKey] = false;
  level.breaksLeft -= 1;
  state.breakArmed = false;
  sounds.breakWall();
  player.explored.add(`${nx},${ny}`);
  announce('You smash through the wall — a shortcut, one of one.');
}

function finishLevel(fromShot = false) {
  stopTimer();
  const { level, player } = state;
  const ms = state.elapsedMs;
  const explored = Math.round((player.explored.size / (level.cols * level.rows)) * 100);
  state.levelStats = {
    ms,
    steps: player.steps,
    explored,
    nextIndex: level.index + 1,
    next: level.index + 1 < LEVELS.length ? LEVELS[level.index + 1].name : null,
  };
  state.totals.ms += ms;
  state.totals.steps += player.steps;
  state.levelTimes.push({ level: level.name, ms });
  if (ms < state.totals.bestMs) {
    state.totals.bestMs = ms;
    state.totals.bestLevel = level.name;
  }
  sounds.fanfare();
  if (level.index + 1 >= LEVELS.length) {
    state.screen = 'won';
    announce(`You cleared every maze in ${Math.round(state.totals.ms / 1000)} seconds.`);
  } else {
    state.screen = 'levelDone';
    announce(`${level.name} cleared in ${Math.round(ms / 1000)} seconds.`);
  }
}

state.finishLevel = finishLevel;

function confirm() {
  if (state.screen === 'title') {
    state.screen = 'playing';
    sounds.levelStart();
  } else if (state.screen === 'levelDone') {
    loadLevel(state.level.index + 1);
    state.screen = 'playing';
    sounds.levelStart();
  } else if (state.screen === 'won') {
    // Won: Enter does nothing; R restarts.
  }
}

function onDirection(dir) {
  if (state.screen !== 'playing') return;
  if (state.breakArmed) {
    breakWall(dir);
    return;
  }
  stepDirection(state.level, state.player, dir, onGameEvent);
}

function onClick(px, py) {
  if (state.screen === 'title' || state.screen === 'levelDone') {
    confirm();
    return;
  }
  if (state.screen !== 'playing') return;
  const cell = pixelToCell(state.level, px, py, MAZE_RECT);
  if (!cell) return;
  if (plotPath(state.level, state.player, cell.x, cell.y)) {
    startTimerIfNeeded();
  }
}

attachInput(canvas, {
  onDirection,
  onConfirm: confirm,
  onPause: () => {
    if (state.screen === 'playing') {
      stopTimer();
      state.screen = 'paused';
    } else if (state.screen === 'paused') {
      state.screen = 'playing';
      startTimerIfNeeded();
    }
  },
  onMute: () => setMuted(!isMuted()),
  onRestart: () => {
    if (state.screen === 'won') {
      state.totals = { ms: 0, steps: 0, bestLevel: '', bestMs: Infinity };
      state.levelTimes = [];
      loadLevel(0);
      state.screen = 'title';
    }
  },
  onArmBreak: () => {
    if (state.screen === 'playing') {
      state.breakArmed = !state.breakArmed;
      if (state.breakArmed) announce('Wall-break armed: press a direction to smash a wall.');
    }
  },
  onClick,
});

// Click-to-move walks one cell per tick while a path is queued.
setInterval(() => {
  if (state.screen === 'playing' && state.player && state.player.path) {
    followPath(state.level, state.player, onGameEvent);
  }
}, 170);

let lastTs = performance.now();
function loop(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (state.screen === 'playing' && state.timerRunning) {
    state.elapsedMs = performance.now() - state.startedAt;
  }
  if (state.player) {
    animatePlayer(state.player, dt);
    decayBump(state.player, dt);
  }
  drawGame(ctx, state);
  requestAnimationFrame(loop);
}

loadLevel(0);
const shot = shotFromUrl();
if (shot) applyShot(state, shot);
requestAnimationFrame(loop);
