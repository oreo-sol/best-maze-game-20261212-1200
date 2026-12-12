// minimap.js — the map that fills as you go. Every cell the lantern has ever
// lit is drawn; cells never visited stay dark. The player's cell glows, the
// exit is a gold dot once its cell is known, and locked doors show as purple
// ticks. Drawn into its own rectangle on the canvas, with a labelled frame.

export function drawMinimap(ctx, level, player, rect) {
  const { x, y, w, h } = rect;
  const cell = Math.min(w / level.cols, h / level.rows);
  const mw = cell * level.cols;
  const mh = cell * level.rows;
  const ox = x + (w - mw) / 2;
  const oy = y + (h - mh) / 2;

  // Frame.
  ctx.save();
  ctx.fillStyle = '#171008';
  ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
  ctx.strokeStyle = '#8a6a3b';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 6, y - 6, w + 12, h + 12);

  // Unexplored cells stay black; explored ones glow amber.
  for (let cy = 0; cy < level.rows; cy++) {
    for (let cx = 0; cx < level.cols; cx++) {
      if (!player.explored.has(`${cx},${cy}`)) continue;
      const px = ox + cx * cell;
      const py = oy + cy * cell;
      const here = cx === player.x && cy === player.y;
      ctx.fillStyle = here ? '#ffcf7d' : '#6b4a22';
      ctx.fillRect(px + 0.5, py + 0.5, Math.max(1, cell - 1), Math.max(1, cell - 1));
    }
  }

  // Locked doors the player has seen: a violet tick across the passage.
  for (const door of level.doors) {
    if (door.open) continue;
    const seen =
      player.explored.has(`${door.from.x},${door.from.y}`) ||
      player.explored.has(`${door.to.x},${door.to.y}`);
    if (!seen) continue;
    const mx = ox + ((door.from.x + door.to.x + 1) / 2) * cell;
    const my = oy + ((door.from.y + door.to.y + 1) / 2) * cell;
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = Math.max(1.5, cell * 0.35);
    ctx.beginPath();
    if (door.from.x === door.to.x) {
      ctx.moveTo(mx - cell * 0.4, my);
      ctx.lineTo(mx + cell * 0.4, my);
    } else {
      ctx.moveTo(mx, my - cell * 0.4);
      ctx.lineTo(mx, my + cell * 0.4);
    }
    ctx.stroke();
  }

  // The exit, once its cell is explored: a gold dot with a ring.
  if (player.explored.has(`${level.exit.x},${level.exit.y}`)) {
    const ex = ox + (level.exit.x + 0.5) * cell;
    const ey = oy + (level.exit.y + 0.5) * cell;
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(2, cell * 0.45), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(3, cell * 0.7), 0, Math.PI * 2);
    ctx.stroke();
  }

  // The player: a bright ember dot with a soft halo.
  const px = ox + (player.rx + 0.5) * cell;
  const py = oy + (player.ry + 0.5) * cell;
  const halo = ctx.createRadialGradient(px, py, 0, px, py, cell * 1.6);
  halo.addColorStop(0, 'rgba(255, 190, 90, 0.9)');
  halo.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(px, py, cell * 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff2cf';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(2, cell * 0.4), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// How much of the maze the player has mapped, as a whole percent.
export function exploredPercent(level, player) {
  return Math.round((player.explored.size / (level.cols * level.rows)) * 100);
}
