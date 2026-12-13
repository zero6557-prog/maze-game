// Maze generation and route-finding for Lumen Labyrinth.
//
// A maze is a grid of cells with walls on their four edges. Generation is
// a seeded recursive-backtracker, then a "braid" pass knocks out some
// extra walls so there are loops and real route choices. Locked gates are
// placed only on bridge edges of the corridor graph (edges whose removal
// splits the maze in two), and each key is hidden on the start side of
// its gate, so every level is provably solvable in key order: the
// self-test in main.js checks exactly that for every level and seed.

import { makeRng, rngInt, rngShuffle } from './random.js';
import { KEY_COLORS } from './levels.js';

export const DIRS = [
  { id: 'N', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { id: 'E', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { id: 'S', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { id: 'W', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function dirById(id) {
  return DIRS.find((d) => d.id === id);
}

// One canonical name for the edge between two neighbouring cells, so a
// gate blocks the passage from both sides with a single record.
export function edgeKey(x, y, dirId) {
  if (dirId === 'E') return 'v:' + (x + 1) + ',' + y;
  if (dirId === 'W') return 'v:' + x + ',' + y;
  if (dirId === 'S') return 'h:' + x + ',' + (y + 1);
  return 'h:' + x + ',' + y;
}

function blankCells(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) {
      row.push({ x, y, walls: { n: true, e: true, s: true, w: true } });
    }
    cells.push(row);
  }
  return cells;
}

function carvePassages(cells, cols, rows, rng) {
  const seen = new Set(['0,' + (rows - 1)]);
  const stack = [{ x: 0, y: rows - 1 }];
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen.has(nx + ',' + ny)) {
        options.push({ d, nx, ny });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const step = options[Math.floor(rng() * options.length)];
    cells[cur.y][cur.x].walls[step.d.wall] = false;
    cells[step.ny][step.nx].walls[step.d.opposite] = false;
    seen.add(step.nx + ',' + step.ny);
    stack.push({ x: step.nx, y: step.ny });
  }
}

// Knock out a share of remaining inner walls: loops mean a wrong turn can
// be recovered from, and a sentry can be dodged around a block.
function braidLoops(cells, cols, rows, rng, share) {
  const candidates = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (x + 1 < cols && cells[y][x].walls.e) candidates.push({ x, y, d: dirById('E') });
      if (y + 1 < rows && cells[y][x].walls.s) candidates.push({ x, y, d: dirById('S') });
    }
  }
  const shuffled = rngShuffle(rng, candidates);
  const count = Math.floor(shuffled.length * share);
  for (let i = 0; i < count; i++) {
    const c = shuffled[i];
    cells[c.y][c.x].walls[c.d.wall] = false;
    cells[c.y + c.d.dy][c.x + c.d.dx].walls[c.d.opposite] = false;
  }
}

// Open neighbours of a cell. `blocked` is a Set of edge keys (locked
// gates) that count as walls for this search.
export function openNeighbours(maze, x, y, blocked) {
  const out = [];
  const cell = maze.cells[y][x];
  for (const d of DIRS) {
    if (cell.walls[d.wall]) continue;
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    if (blocked && blocked.has(edgeKey(x, y, d.id))) continue;
    out.push({ x: nx, y: ny, dir: d.id });
  }
  return out;
}

export function bfsDistances(maze, sx, sy, blocked) {
  const dist = new Map();
  const queue = [{ x: sx, y: sy }];
  dist.set(sx + ',' + sy, 0);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d0 = dist.get(cur.x + ',' + cur.y);
    for (const n of openNeighbours(maze, cur.x, cur.y, blocked)) {
      const key = n.x + ',' + n.y;
      if (!dist.has(key)) {
        dist.set(key, d0 + 1);
        queue.push(n);
      }
    }
  }
  return dist;
}

// Shortest route as a list of cells (start first), or null if unreachable.
export function findPath(maze, sx, sy, tx, ty, blocked) {
  const prev = new Map();
  const queue = [{ x: sx, y: sy }];
  prev.set(sx + ',' + sy, null);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === tx && cur.y === ty) break;
    for (const n of openNeighbours(maze, cur.x, cur.y, blocked)) {
      const key = n.x + ',' + n.y;
      if (!prev.has(key)) {
        prev.set(key, cur);
        queue.push(n);
      }
    }
  }
  if (!prev.has(tx + ',' + ty)) return null;
  const path = [];
  let cur = { x: tx, y: ty };
  while (cur) {
    path.push(cur);
    cur = prev.get(cur.x + ',' + cur.y);
  }
  return path.reverse();
}

// Bridge edges of the corridor graph (Tarjan low-link): removing one
// splits the maze, which is exactly where a locked gate belongs.
function bridgeEdges(maze) {
  const disc = new Map();
  const low = new Map();
  const bridges = [];
  let timer = 0;
  function visit(x, y, parentKey) {
    const key = x + ',' + y;
    disc.set(key, timer);
    low.set(key, timer);
    timer++;
    for (const n of openNeighbours(maze, x, y, null)) {
      const nKey = n.x + ',' + n.y;
      if (nKey === parentKey) continue;
      if (disc.has(nKey)) {
        low.set(key, Math.min(low.get(key), disc.get(nKey)));
      } else {
        visit(n.x, n.y, key);
        low.set(key, Math.min(low.get(key), low.get(nKey)));
        if (low.get(nKey) > disc.get(key)) {
          bridges.push({ x, y, dir: n.dir, nx: n.x, ny: n.y, key: edgeKey(x, y, n.dir) });
        }
      }
    }
  }
  visit(maze.start.x, maze.start.y, null);
  return bridges;
}

function deadEnds(maze) {
  const ends = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (openNeighbours(maze, x, y, null).length === 1) ends.push({ x, y });
    }
  }
  return ends;
}

// Place `count` gates on bridges along the start-to-exit route, spread
// out, each with its key hidden in a dead end on the reachable side.
function placeGatesAndKeys(maze, rng, count) {
  const route = findPath(maze, maze.start.x, maze.start.y, maze.exit.x, maze.exit.y, null);
  const bridges = new Map(bridgeEdges(maze).map((b) => [b.key, b]));
  const onRoute = [];
  for (let i = 0; i + 1 < route.length; i++) {
    const a = route[i];
    const b = route[i + 1];
    const dir = DIRS.find((d) => a.x + d.dx === b.x && a.y + d.dy === b.y);
    const key = edgeKey(a.x, a.y, dir.id);
    if (bridges.has(key)) onRoute.push({ ...bridges.get(key), routeIndex: i });
  }
  const gates = [];
  const keys = [];
  const usedKeyCells = new Set();
  for (let g = 0; g < count; g++) {
    const target = Math.floor(((g + 1) / (count + 1)) * (route.length - 1));
    const candidates = onRoute
      .filter((cand) => !gates.some((gate) => gate.key === cand.key))
      .sort((a, b) => Math.abs(a.routeIndex - target) - Math.abs(b.routeIndex - target));
    // A gate only counts if its key can hide on the reachable side: try
    // bridges nearest the target point until one leaves room for a key.
    let chosen = null;
    for (const cand of candidates) {
      const blocked = new Set([...gates.map((gate) => gate.key), cand.key]);
      const reach = bfsDistances(maze, maze.start.x, maze.start.y, blocked);
      if (reach.size < 9) continue;
      const spots = deadEnds(maze).filter((c) => {
        const k = c.x + ',' + c.y;
        return reach.has(k) && reach.get(k) >= 4 && !usedKeyCells.has(k)
          && !(c.x === maze.start.x && c.y === maze.start.y);
      });
      const pool = spots.length > 0 ? spots
        : [...reach.keys()].map((k) => k.split(',').map(Number))
          .filter(([x, y]) => reach.get(x + ',' + y) >= 4 && !usedKeyCells.has(x + ',' + y))
          .map(([x, y]) => ({ x, y }));
      if (pool.length === 0) continue;
      chosen = { cand, pool };
      break;
    }
    if (!chosen) break;
    const color = KEY_COLORS[g % KEY_COLORS.length];
    const best = chosen.cand;
    gates.push({ key: best.key, x: best.x, y: best.y, dir: best.dir, color, open: false });
    const spot = chosen.pool[Math.floor(rng() * chosen.pool.length)];
    usedKeyCells.add(spot.x + ',' + spot.y);
    keys.push({ x: spot.x, y: spot.y, color, taken: false });
  }
  return { gates, keys };
}

function scatterItems(maze, rng, taken) {
  const items = [];
  const ends = rngShuffle(rng, deadEnds(maze));
  const dist = bfsDistances(maze, maze.start.x, maze.start.y, null);
  const free = (c) => !taken.has(c.x + ',' + c.y)
    && !(c.x === maze.start.x && c.y === maze.start.y)
    && !(c.x === maze.exit.x && c.y === maze.exit.y);
  const shardCount = Math.round(maze.cols * maze.rows * 0.055);
  for (const c of ends) {
    if (items.length >= shardCount) break;
    if (free(c)) {
      items.push({ x: c.x, y: c.y, kind: 'shard', taken: false });
      taken.add(c.x + ',' + c.y);
    }
  }
  const farCells = rngShuffle(rng, [...dist.keys()]
    .map((k) => k.split(',').map(Number))
    .filter(([x, y]) => dist.get(x + ',' + y) >= 8)
    .map(([x, y]) => ({ x, y })));
  const specials = ['hourglass', 'oil', 'heart', 'hourglass'];
  for (const kind of specials) {
    const spot = farCells.find((c) => free(c));
    if (spot) {
      items.push({ x: spot.x, y: spot.y, kind, taken: false });
      taken.add(spot.x + ',' + spot.y);
    }
  }
  return items;
}

export function generateMaze(config, seed) {
  // Braiding can occasionally leave too few bridge edges for the gates
  // this depth promises, so retry with neighbouring seeds until the
  // maze carries every gate and the key order provably finishes it.
  let fallback = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const maze = buildMazeOnce(config, seed + attempt * 104729);
    if (maze.gates.length === config.doors && mazeIsSolvable(maze)) return maze;
    if (!fallback && mazeIsSolvable(maze)) fallback = maze;
  }
  return fallback || buildMazeOnce(config, seed);
}

function buildMazeOnce(config, seed) {
  const rng = makeRng(seed);
  const cells = blankCells(config.cols, config.rows);
  carvePassages(cells, config.cols, config.rows, rng);
  braidLoops(cells, config.cols, config.rows, rng, config.braid);
  const maze = {
    cols: config.cols, rows: config.rows, cells,
    start: { x: 0, y: config.rows - 1 }, exit: null,
    gates: [], keys: [], items: [], seed,
  };
  // The exit is the cell farthest from the start by corridor distance:
  // the way out is always worth finding.
  const dist = bfsDistances(maze, maze.start.x, maze.start.y, null);
  let farthest = maze.start;
  let best = -1;
  for (const [k, d] of dist) {
    if (d > best) {
      best = d;
      const [x, y] = k.split(',').map(Number);
      farthest = { x, y };
    }
  }
  maze.exit = farthest;
  maze.solutionLength = best;
  const placed = placeGatesAndKeys(maze, rng, config.doors);
  maze.gates = placed.gates;
  maze.keys = placed.keys;
  const taken = new Set(maze.keys.map((k) => k.x + ',' + k.y));
  maze.items = scatterItems(maze, rng, taken);
  maze.sentrySpawns = pickSentrySpawns(maze, rng, config.sentries, dist);
  return maze;
}

function pickSentrySpawns(maze, rng, count, distFromStart) {
  const pool = rngShuffle(rng, [...distFromStart.keys()]
    .map((k) => k.split(',').map(Number))
    .filter(([x, y]) => distFromStart.get(x + ',' + y) >= Math.floor(maze.solutionLength * 0.45))
    .map(([x, y]) => ({ x, y })));
  const spawns = [];
  for (const c of pool) {
    if (spawns.length >= count) break;
    if (spawns.every((s) => Math.abs(s.x - c.x) + Math.abs(s.y - c.y) >= 6)) spawns.push(c);
  }
  while (spawns.length < count && pool.length > 0) spawns.push(pool[spawns.length % pool.length]);
  return spawns;
}

// Prove a maze can be finished: walk the key order, each key reachable
// with later gates locked, then the exit reachable with all gates open.
export function mazeIsSolvable(maze) {
  const locked = new Set(maze.gates.map((g) => g.key));
  let at = maze.start;
  for (const key of maze.keys) {
    if (!findPath(maze, at.x, at.y, key.x, key.y, locked)) return false;
    const gate = maze.gates.find((g) => g.color.id === key.color.id);
    if (gate) locked.delete(gate.key);
    at = key;
  }
  return findPath(maze, at.x, at.y, maze.exit.x, maze.exit.y, locked) !== null;
}

export function randomSeed() {
  return Math.floor(Math.random() * 900000) + 1000;
}

export { rngInt };
