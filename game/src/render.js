// render.js — everything the eye sees, drawn on one canvas: the lantern-lit
// maze with its fog of war, the HUD (level, timer, steps, keys, wall-breaks),
// the minimap panel, and the title / level-complete / win screens.

import { drawMinimap, exploredPercent } from './minimap.js';

export const VIEW = { width: 1280, height: 720 };
const MAZE = { x: 24, y: 84, w: 940, h: 612 };
const PANEL = { x: 988, y: 84, w: 268, h: 612 };

const PALETTE = {
  background: '#140e07',
  floorUnexplored: '#0a0703',
  floorExplored: '#2b1f11',
  floorLit: '#4a3419',
  wall: '#241608',
  wallEdge: '#a97c3f',
  wallTop: '#3d2712',
  exitGlow: '#ffd34d',
  exitCore: '#fff3c4',
  keyGold: '#ffcf3d',
  door: '#8b5cf6',
  doorFrame: '#c084fc',
  player: '#ffb347',
  playerCore: '#fff2cf',
  text: '#f3e2c0',
  muted: '#b99c6b',
  accent: '#ff9d2e',
};

function formatTime(ms) {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  const tenths = Math.floor((ms % 1000) / 100);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

function cellSize(level) {
  return Math.min(MAZE.w / level.cols, MAZE.h / level.rows);
}

function mazeOrigin(level) {
  const size = cellSize(level);
  return {
    size,
    ox: MAZE.x + (MAZE.w - size * level.cols) / 2,
    oy: MAZE.y + (MAZE.h - size * level.rows) / 2,
  };
}

// Distance in cells from the player, for the lantern's falloff.
function litLevel(level, player, cx, cy) {
  const d = Math.hypot(cx - player.rx, cy - player.ry);
  if (d <= level.torch) return 1;
  if (d <= level.torch + 1.6) return 0.45;
  return 0;
}

export function drawGame(ctx, state) {
  const { level, player } = state;
  ctx.fillStyle = PALETTE.background;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawHeader(ctx, state);
  drawMaze(ctx, state);
  drawPanel(ctx, state);
  if (state.screen === 'title') drawTitle(ctx, state);
  else if (state.screen === 'levelDone') drawLevelDone(ctx, state);
  else if (state.screen === 'won') drawWon(ctx, state);
  else if (state.screen === 'paused') drawPaused(ctx, state);
}

function drawHeader(ctx, state) {
  const { level, player } = state;
  ctx.save();
  ctx.fillStyle = '#1d1409';
  ctx.fillRect(0, 0, VIEW.width, 64);
  ctx.fillStyle = '#8a6a3b';
  ctx.fillRect(0, 64, VIEW.width, 2);

  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = '700 26px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('🏮 Lanternlight Maze', 24, 34);

  ctx.fillStyle = PALETTE.muted;
  ctx.font = '16px Georgia, serif';
  ctx.fillText(`Level ${level.index + 1} of 5 — ${level.name}`, 330, 35);

  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.text;
  ctx.font = '700 24px "Courier New", monospace';
  ctx.fillText(`⏱ ${formatTime(state.elapsedMs)}`, 900, 34);
  ctx.font = '700 20px "Courier New", monospace';
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`👣 ${player.steps} steps`, 1080, 34);
  ctx.fillText(`🗝 ${player.keys} key${player.keys === 1 ? '' : 's'}`, 1232, 34);
  ctx.restore();
}

function drawMaze(ctx, state) {
  const { level, player } = state;
  const { size, ox, oy } = mazeOrigin(level);
  const bumpX = player.bumpDir.dx * player.bump;
  const bumpY = player.bumpDir.dy * player.bump;

  ctx.save();
  ctx.translate(bumpX, bumpY);

  // Floor: unexplored black, explored dim, lit warm.
  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      const explored = player.explored.has(`${x},${y}`);
      const lit = explored ? litLevel(level, player, x, y) : 0;
      ctx.fillStyle = !explored
        ? PALETTE.floorUnexplored
        : lit === 1
          ? PALETTE.floorLit
          : lit > 0
            ? '#3a2a15'
            : PALETTE.floorExplored;
      ctx.fillRect(ox + x * size, oy + y * size, size + 0.5, size + 0.5);
    }
  }

  // The exit stair: a golden glow the player can spot across the dark.
  const ex = ox + level.exit.x * size;
  const ey = oy + level.exit.y * size;
  const exitLit = litLevel(level, player, level.exit.x, level.exit.y);
  const exitSeen = player.explored.has(`${level.exit.x},${level.exit.y}`);
  if (exitSeen || exitLit > 0) {
    const glow = ctx.createRadialGradient(
      ex + size / 2, ey + size / 2, 0, ex + size / 2, ey + size / 2, size * 1.8,
    );
    glow.addColorStop(0, 'rgba(255, 211, 77, 0.55)');
    glow.addColorStop(1, 'rgba(255, 211, 77, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(ex - size, ey - size, size * 3, size * 3);
    ctx.fillStyle = PALETTE.exitCore;
    ctx.font = `${Math.round(size * 0.9)}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✦', ex + size / 2, ey + size / 2 + 1);
    ctx.strokeStyle = PALETTE.exitGlow;
    ctx.lineWidth = 2;
    ctx.strokeRect(ex + 3, ey + 3, size - 6, size - 6);
  }

  // Keys lying in dead ends.
  for (const k of level.keys) {
    if (k.taken) continue;
    if (!player.explored.has(`${k.x},${k.y}`) && litLevel(level, player, k.x, k.y) === 0) continue;
    const kx = ox + (k.x + 0.5) * size;
    const ky = oy + (k.y + 0.5) * size;
    ctx.fillStyle = PALETTE.keyGold;
    ctx.font = `${Math.round(size * 0.75)}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🗝', kx, ky);
  }

  // Locked doors: a violet bar across the passage, with a keyhole dot.
  for (const door of level.doors) {
    if (door.open) continue;
    const seen =
      player.explored.has(`${door.from.x},${door.from.y}`) ||
      player.explored.has(`${door.to.x},${door.to.y}`);
    if (!seen) continue;
    const horizontal = door.from.y === door.to.y;
    const mx = ox + ((door.from.x + door.to.x + 1) / 2) * size;
    const my = oy + ((door.from.y + door.to.y + 1) / 2) * size;
    ctx.fillStyle = PALETTE.door;
    if (horizontal) ctx.fillRect(mx - size / 2, my - size * 0.14, size, size * 0.28);
    else ctx.fillRect(mx - size * 0.14, my - size / 2, size * 0.28, size);
    ctx.fillStyle = PALETTE.doorFrame;
    ctx.beginPath();
    ctx.arc(mx, my, size * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Walls: warm stone with an amber lit edge where the lantern reaches.
  ctx.lineWidth = Math.max(2, size * 0.09);
  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      const cell = level.maze.cells[y][x];
      const lit = litLevel(level, player, x, y);
      const px = ox + x * size;
      const py = oy + y * size;
      ctx.strokeStyle = lit === 1 ? PALETTE.wallEdge : lit > 0 ? '#7d5a2e' : '#4a3016';
      if (cell.n) line(ctx, px, py, px + size, py);
      if (cell.w) line(ctx, px, py, px, py + size);
      if (x === level.cols - 1 && cell.e) line(ctx, px + size, py, px + size, py + size);
      if (y === level.rows - 1 && cell.s) line(ctx, px, py + size, px + size, py + size);
    }
  }

  // The player: a little ember with a lantern halo.
  const px = ox + (player.rx + 0.5) * size;
  const py = oy + (player.ry + 0.5) * size;
  const halo = ctx.createRadialGradient(px, py, 0, px, py, size * (level.torch * 0.55));
  halo.addColorStop(0, 'rgba(255, 180, 80, 0.28)');
  halo.addColorStop(1, 'rgba(255, 180, 80, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(px - size * level.torch, py - size * level.torch, size * level.torch * 2, size * level.torch * 2);
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(px, py, size * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.playerCore;
  ctx.beginPath();
  ctx.arc(px, py, size * 0.15, 0, Math.PI * 2);
  ctx.fill();
  // Facing tick: a tiny flame leaning the way the player walks.
  const fx = player.facing === 'e' ? 1 : player.facing === 'w' ? -1 : 0;
  const fy = player.facing === 's' ? 1 : player.facing === 'n' ? -1 : 0;
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(px + fx * size * 0.22, py + fy * size * 0.22, size * 0.09, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawPanel(ctx, state) {
  const { level, player } = state;
  ctx.save();
  ctx.fillStyle = '#1d1409';
  ctx.fillRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h);
  ctx.strokeStyle = '#8a6a3b';
  ctx.lineWidth = 2;
  ctx.strokeRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText('🗺  MAP — fills as you explore', PANEL.x + 14, PANEL.y + 26);
  drawMinimap(ctx, level, player, {
    x: PANEL.x + 34, y: PANEL.y + 42, w: PANEL.w - 68, h: 210,
  });
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '15px Georgia, serif';
  ctx.fillText(`Explored: ${exploredPercent(level, player)}% of the maze`, PANEL.x + 14, PANEL.y + 292);

  ctx.fillStyle = PALETTE.text;
  ctx.font = '700 16px Georgia, serif';
  ctx.fillText('TOOLS', PANEL.x + 14, PANEL.y + 330);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '15px Georgia, serif';
  ctx.fillText(`🔨 Wall-breaks left: ${level.breaksLeft}`, PANEL.x + 14, PANEL.y + 356);
  ctx.fillText('   Press B, then a direction', PANEL.x + 14, PANEL.y + 380);
  ctx.fillText(`🗝 Keys carried: ${player.keys}  •  Doors left: ${level.doors.filter((d) => !d.open).length}`, PANEL.x + 14, PANEL.y + 406);
  ctx.fillText(`🏮 Lantern radius: ${level.torch} cells`, PANEL.x + 14, PANEL.y + 432);

  ctx.fillStyle = PALETTE.text;
  ctx.font = '700 16px Georgia, serif';
  ctx.fillText('HOW TO PLAY', PANEL.x + 14, PANEL.y + 470);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '15px Georgia, serif';
  const help = [
    'Move: WASD / arrow keys',
    'Or click any lit cell to walk there',
    'Find the golden ✦ stair to finish',
    'Dead ends cost steps — the clock runs',
    'M: mute   •   P: pause',
  ];
  help.forEach((lineText, i) => ctx.fillText(lineText, PANEL.x + 14, PANEL.y + 496 + i * 22));

  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText(level.blurb, PANEL.x + 14, PANEL.y + 606, PANEL.w - 28);
  ctx.restore();
}

function dimScreen(ctx) {
  ctx.fillStyle = 'rgba(10, 6, 2, 0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function centerText(ctx, text, y, font, color) {
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, VIEW.width / 2, y);
}

function drawTitle(ctx, state) {
  dimScreen(ctx);
  centerText(ctx, '🏮', 150, '84px serif', PALETTE.accent);
  centerText(ctx, 'LANTERNLIGHT MAZE', 250, '700 58px Georgia, serif', PALETTE.text);
  centerText(ctx, 'Five mazes. One lantern. Find the golden stair.', 310, 'italic 22px Georgia, serif', PALETTE.muted);
  centerText(ctx, 'WASD / arrows to move  •  click a lit cell to walk there  •  B + direction breaks one wall', 380, '18px Georgia, serif', PALETTE.text);
  centerText(ctx, 'Keys open locked doors  •  dead ends cost steps  •  the clock never stops', 412, '18px Georgia, serif', PALETTE.text);
  centerText(ctx, '▶  Press ENTER or click to begin', 500, '700 24px Georgia, serif', PALETTE.accent);
  centerText(ctx, 'Level 1 — The Cellar Door  •  11 × 11  •  lantern radius 4.5', 560, '16px Georgia, serif', PALETTE.muted);
}

function drawLevelDone(ctx, state) {
  dimScreen(ctx);
  const s = state.levelStats;
  centerText(ctx, '✦  LEVEL COMPLETE  ✦', 220, '700 46px Georgia, serif', PALETTE.exitGlow);
  centerText(ctx, `${state.level.name} — cleared`, 290, '26px Georgia, serif', PALETTE.text);
  centerText(ctx, `Time ${formatTime(s.ms)}    •    ${s.steps} steps    •    ${s.explored}% explored`, 350, '22px "Courier New", monospace', PALETTE.muted);
  centerText(ctx, s.next ? `Next: Level ${s.nextIndex + 1} — ${s.next}` : '', 420, '20px Georgia, serif', PALETTE.accent);
  centerText(ctx, '▶  Press ENTER or click to continue', 500, '700 24px Georgia, serif', PALETTE.accent);
}

function drawWon(ctx, state) {
  dimScreen(ctx);
  centerText(ctx, '👑  THE CROWN STAIR IS YOURS  👑', 190, '700 44px Georgia, serif', PALETTE.exitGlow);
  centerText(ctx, 'All five mazes cleared. The lantern never went out.', 250, '22px Georgia, serif', PALETTE.text);
  const t = state.totals;
  centerText(ctx, `Total time ${formatTime(t.ms)}    •    ${t.steps} steps across 5 levels`, 320, '22px "Courier New", monospace', PALETTE.muted);
  centerText(ctx, `Best level: ${t.bestLevel} in ${formatTime(t.bestMs)}`, 360, '20px Georgia, serif', PALETTE.muted);
  centerText(ctx, '▶  Press R to play again', 470, '700 24px Georgia, serif', PALETTE.accent);
}

function drawPaused(ctx) {
  dimScreen(ctx);
  centerText(ctx, '⏸  PAUSED', 330, '700 44px Georgia, serif', PALETTE.text);
  centerText(ctx, 'Press P to keep walking', 390, '20px Georgia, serif', PALETTE.muted);
}
