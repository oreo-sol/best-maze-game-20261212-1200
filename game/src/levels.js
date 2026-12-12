// levels.js — the five levels of Lanternlight Maze and how each one is built:
// a bigger maze, more locked doors, and a shorter lantern as the depths grow.
// Each level hands the game a maze, an entrance, an exit, a key for every locked
// door, and the door cells themselves (a passage on the solution path that stays
// shut until its key is carried).

import { generateMaze, shortestPath, deadEnds, distanceMap } from './maze.js';

export const LEVELS = [
  {
    name: 'The Cellar Door',
    cols: 11, rows: 11, doors: 0, torch: 4.5,
    blurb: 'Learn the dark. Find the golden stair.',
  },
  {
    name: 'Ember Halls',
    cols: 15, rows: 15, doors: 1, torch: 4.0,
    blurb: 'One locked door. Its key hides in a dead end.',
  },
  {
    name: 'The Deep Vault',
    cols: 19, rows: 19, doors: 2, torch: 3.5,
    blurb: 'Two doors, two keys, longer dark.',
  },
  {
    name: 'Lantern Crypt',
    cols: 23, rows: 23, doors: 2, torch: 3.0,
    blurb: 'The crypt narrows your light. Trust the map.',
  },
  {
    name: 'The Sunken Crown',
    cols: 27, rows: 27, doors: 3, torch: 3.0,
    blurb: 'Three doors guard the crown stair. Break one wall, wisely.',
  },
];

const key = (x, y) => `${x},${y}`;

export function buildLevel(index, seedBase = 1200) {
  const cfg = LEVELS[index];
  const seed = seedBase + index * 7919 + 13;
  const maze = generateMaze(cfg.cols, cfg.rows, seed);
  const start = { x: 0, y: 0 };
  const exit = { x: cfg.cols - 1, y: cfg.rows - 1 };

  // The solution path, so doors can be planted on it and keys off it.
  const solution = shortestPath(maze, start.x, start.y, exit.x, exit.y);
  const dist = distanceMap(maze, start.x, start.y);
  const far = deadEnds(maze)
    .filter((c) => !(c.x === start.x && c.y === start.y) && !(c.x === exit.x && c.y === exit.y))
    .sort((a, b) => (dist.get(key(b.x, b.y)) ?? 0) - (dist.get(key(a.x, a.y)) ?? 0));

  // Locked doors: passages on the solution path, spaced apart, never right at
  // the entrance or the exit. Each door bars the step into the next cell.
  const doors = [];
  const doorCells = new Set();
  for (let i = 0; i < cfg.doors; i++) {
    const at = Math.floor(solution.length * (0.35 + (0.45 * (i + 1)) / (cfg.doors + 1)));
    const from = solution[at];
    const to = solution[at + 1];
    if (!from || !to) continue;
    const id = `door-${i}`;
    doors.push({ id, from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, open: false });
    doorCells.add(`${to.x},${to.y}:${from.x},${from.y}`);
    doorCells.add(`${from.x},${from.y}:${to.x},${to.y}`);
  }

  // One key per door, each hidden in a far dead end, away from the solution —
  // and reachable WITHOUT crossing any locked door, so the key is always
  // fetchable before the door that needs it.
  const reachableBeforeDoors = distanceMap(maze, start.x, start.y, doorCells);
  const onSolution = new Set(solution.map((c) => key(c.x, c.y)));
  const keys = [];
  let farIndex = 0;
  for (let i = 0; i < cfg.doors; i++) {
    let spot = null;
    while (farIndex < far.length) {
      const cand = far[farIndex++];
      if (
        !onSolution.has(key(cand.x, cand.y)) &&
        reachableBeforeDoors.has(key(cand.x, cand.y)) &&
        !keys.some((k) => k.x === cand.x && k.y === cand.y)
      ) {
        spot = cand;
        break;
      }
    }
    if (spot) keys.push({ id: `key-${i}`, x: spot.x, y: spot.y, taken: false });
  }

  return {
    index,
    name: cfg.name,
    blurb: cfg.blurb,
    cols: cfg.cols,
    rows: cfg.rows,
    torch: cfg.torch,
    maze,
    start,
    exit,
    doors,
    doorCells,
    keys,
    solutionLength: solution.length,
    breaksLeft: 1,
  };
}

// A door bars the step between two cells while it is shut.
export function doorBetween(level, ax, ay, bx, by) {
  return level.doors.find(
    (d) =>
      !d.open &&
      ((d.from.x === ax && d.from.y === ay && d.to.x === bx && d.to.y === by) ||
        (d.from.x === bx && d.from.y === by && d.to.x === ax && d.to.y === ay)),
  );
}
