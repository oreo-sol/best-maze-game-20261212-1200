// maze.js — the maze itself: a seeded recursive-backtracker generator and the
// path tools the rest of the game leans on (shortest path, dead ends, distance map).
// A maze is a grid of cells; each cell holds four walls (north, east, south, west)
// as booleans. (0,0) is the top-left cell.

export function makeRng(seed) {
  // Small mulberry32 generator so a level is the same maze every time it is built
  // from the same seed, and the ?shot= presets render a stable maze.
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function generateMaze(cols, rows, seed) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) {
      row.push({ x, y, n: true, e: true, s: true, w: true, visited: false });
    }
    cells.push(row);
  }
  const cellAt = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y][x]);

  // Recursive backtracker, written as an explicit stack so deep mazes never
  // blow the call stack.
  const stack = [cells[0][0]];
  cells[0][0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const unvisited = DIRS.map((d) => ({ d, cell: cellAt(current.x + d.dx, current.y + d.dy) }))
      .filter((entry) => entry.cell && !entry.cell.visited);
    if (unvisited.length === 0) {
      stack.pop();
      continue;
    }
    const pick = unvisited[Math.floor(rng() * unvisited.length)];
    current[pick.d.wall] = false;
    pick.cell[pick.d.opposite] = false;
    pick.cell.visited = true;
    stack.push(pick.cell);
  }
  for (const row of cells) for (const cell of row) delete cell.visited;
  return { cols, rows, cells, seed };
}

// The open neighbours of a cell: every adjacent cell whose shared wall is down.
// `blocked` is an optional Set of "x,y" keys for passages a locked door still bars.
export function openNeighbours(maze, x, y, blocked) {
  const cell = maze.cells[y][x];
  const out = [];
  for (const d of DIRS) {
    if (cell[d.wall]) continue;
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    if (blocked && blocked.has(`${nx},${ny}:${x},${y}`)) continue;
    out.push({ x: nx, y: ny, dir: d.wall });
  }
  return out;
}

// Breadth-first shortest path from (sx,sy) to (tx,ty); returns the list of
// cells from start to target inclusive, or null when no route exists.
export function shortestPath(maze, sx, sy, tx, ty, blocked) {
  const key = (x, y) => `${x},${y}`;
  const prev = new Map();
  const seen = new Set([key(sx, sy)]);
  const queue = [{ x: sx, y: sy }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === tx && cur.y === ty) {
      const path = [cur];
      let k = key(tx, ty);
      while (prev.has(k)) {
        const p = prev.get(k);
        path.unshift(p);
        k = key(p.x, p.y);
      }
      return path;
    }
    for (const n of openNeighbours(maze, cur.x, cur.y, blocked)) {
      const k = key(n.x, n.y);
      if (seen.has(k)) continue;
      seen.add(k);
      prev.set(k, cur);
      queue.push(n);
    }
  }
  return null;
}

// Distance (in steps) from (sx,sy) to every reachable cell, as a Map keyed "x,y".
export function distanceMap(maze, sx, sy, blocked) {
  const key = (x, y) => `${x},${y}`;
  const dist = new Map([[key(sx, sy), 0]]);
  const queue = [{ x: sx, y: sy }];
  while (queue.length > 0) {
    const cur = queue.shift();
    const d = dist.get(key(cur.x, cur.y));
    for (const n of openNeighbours(maze, cur.x, cur.y, blocked)) {
      const k = key(n.x, n.y);
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      queue.push(n);
    }
  }
  return dist;
}

// Every cell with exactly one open neighbour — the maze's dead ends.
export function deadEnds(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (openNeighbours(maze, x, y).length === 1) out.push({ x, y });
    }
  }
  return out;
}
