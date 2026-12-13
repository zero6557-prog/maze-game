// Game state and rules for Lumen Labyrinth: smooth cell-to-cell movement
// with buffered turns, locked gates and their keys, patrolling sentries
// that hunt by corridor distance, a lantern that fills the map as you
// explore, an echo pulse that trades score for a hint, and a timed,
// step-counted run across eight seeded depths. An autopilot can play the
// same rules for the demo mode and the screenshot states.

import { LEVELS, levelConfig } from './levels.js';
import {
  DIRS, dirById, edgeKey, generateMaze, findPath, bfsDistances, openNeighbours,
} from './maze-gen.js';
import { makeRng } from './random.js';
import * as sfx from './audio.js';

export const PLAYER_SPEED = 5.4;
export const DASH_SPEED = 8.4;

export function createGame(seedBase) {
  const state = {
    screen: 'title',
    seedBase: seedBase || 20261213,
    levelIndex: 0,
    config: null,
    maze: null,
    player: null,
    sentries: [],
    explored: new Set(),
    keysHeld: new Set(),
    hearts: 3,
    score: 0,
    scoreAtLevelStart: 0,
    steps: 0,
    levelSteps: 0,
    levelTime: 0,
    totalTime: 0,
    shardsGot: 0,
    stamina: 1,
    dashing: false,
    pulseCooldown: 0,
    hintPath: null,
    hintUntil: 0,
    oilUntil: 0,
    invulnerableUntil: 0,
    toast: null,
    toastUntil: 0,
    particles: [],
    floaters: [],
    buttons: [],
    mouse: { x: -1, y: -1 },
    time: 0,
    frozen: false,
    demo: false,
    lastLevelStats: null,
    waypoint: null,
    pace: 1,
    parBonus: 0,
    bumpAt: 0,
    lockedToastAt: 0,
    rng: makeRng(987654),
  };
  loadLevel(state, 0, true);
  return state;
}

export function levelSeed(state, index) {
  return state.seedBase + index * 7919;
}

export function loadLevel(state, index, keepScreen) {
  state.levelIndex = index;
  state.config = levelConfig(index);
  state.maze = generateMaze(state.config, levelSeed(state, index));
  const start = state.maze.start;
  state.player = {
    cell: { ...start }, from: { ...start }, to: { ...start }, t: 1,
    dir: 'E', desired: null, moving: false, face: 1,
  };
  state.sentries = state.maze.sentrySpawns.map((spawn, i) => ({
    cell: { ...spawn }, from: { ...spawn }, to: { ...spawn }, t: 1,
    dir: 'W', moving: false, alert: false, waypoint: null,
    speed: state.config.sentrySpeed * (0.92 + i * 0.07), phase: i * 1.7,
  }));
  state.explored = new Set();
  state.keysHeld = new Set();
  state.levelSteps = 0;
  state.levelTime = 0;
  state.shardsGot = 0;
  state.stamina = 1;
  state.pulseCooldown = 0;
  state.hintPath = null;
  state.oilUntil = 0;
  state.invulnerableUntil = 0;
  state.waypoint = null;
  state.parBonus = 0;
  state.scoreAtLevelStart = state.score;
  revealAround(state);
  if (!keepScreen) state.screen = 'playing';
  layoutButtons(state);
}

export function startRun(state, fromLevel) {
  state.score = 0;
  state.steps = 0;
  state.totalTime = 0;
  state.hearts = 3;
  state.demo = false;
  loadLevel(state, fromLevel || 0);
  showToast(state, state.config.name + ' — find the key, then the golden exit');
}

export function visionRadius(state) {
  return state.config.vision + (state.time < state.oilUntil ? 2.1 : 0);
}

// The map fills by corridor distance from the keeper: light spills round
// corners, never through stone.
export function revealAround(state) {
  const reach = Math.ceil(visionRadius(state) * 1.18);
  const dist = bfsDistances(state.maze, state.player.cell.x, state.player.cell.y, null);
  for (const [key, d] of dist) {
    if (d <= reach) state.explored.add(key);
  }
}

export function exploredPercent(state) {
  return Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);
}

export function showToast(state, text, seconds) {
  state.toast = text;
  state.toastUntil = state.time + (seconds || 3.2);
}

function lockedGateKeys(state, honourHeldKeys) {
  const blocked = new Set();
  for (const gate of state.maze.gates) {
    if (gate.open) continue;
    if (honourHeldKeys && state.keysHeld.has(gate.color.id)) continue;
    blocked.add(gate.key);
  }
  return blocked;
}

function gateOnEdge(state, x, y, dirId) {
  const key = edgeKey(x, y, dirId);
  return state.maze.gates.find((g) => g.key === key) || null;
}

export function objective(state) {
  const nextKey = state.maze.keys.find((k) => !k.taken);
  const shutGate = state.maze.gates.find((g) => !g.open);
  if (nextKey && shutGate && !state.keysHeld.has(shutGate.color.id)) {
    return 'Find the ' + shutGate.color.name + ' key, open its gate, reach the golden exit';
  }
  if (shutGate) return 'Open the ' + shutGate.color.name + ' gate and reach the golden exit';
  return 'Reach the golden exit — shards and a fast time raise the score';
}

function burst(state, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const angle = state.rng() * Math.PI * 2;
    const v = (0.4 + state.rng() * 0.9) * (speed || 1.6);
    state.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.5,
      life: 0, maxLife: 0.55 + state.rng() * 0.6, color, size: 0.05 + state.rng() * 0.07,
    });
  }
}

function floater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, life: 0 });
}

export function playerPos(state) {
  const p = state.player;
  return {
    x: p.from.x + (p.to.x - p.from.x) * Math.min(1, p.t),
    y: p.from.y + (p.to.y - p.from.y) * Math.min(1, p.t),
  };
}

export function sentryPos(sentry) {
  return {
    x: sentry.from.x + (sentry.to.x - sentry.from.x) * Math.min(1, sentry.t),
    y: sentry.from.y + (sentry.to.y - sentry.from.y) * Math.min(1, sentry.t),
  };
}

// Try to start moving `actor` one cell in `dirId`. Returns true if it set
// off. For the player, a gate with its key in hand grinds open instead.
function tryStep(state, actor, dirId, isPlayer) {
  const d = dirById(dirId);
  const cell = state.maze.cells[actor.cell.y][actor.cell.x];
  if (cell.walls[d.wall]) return false;
  const gate = gateOnEdge(state, actor.cell.x, actor.cell.y, dirId);
  if (gate && !gate.open) {
    if (!isPlayer) return false;
    if (state.keysHeld.has(gate.color.id)) {
      gate.open = true;
      state.score += 150;
      showToast(state, gate.color.name + ' gate open  +150');
      floater(state, actor.cell.x, actor.cell.y - 0.4, '+150', gate.color.main);
      burst(state, actor.cell.x + d.dx * 0.5, actor.cell.y + d.dy * 0.5, gate.color.main, 26, 2.2);
      sfx.sfxGate();
    } else {
      if (state.time - state.lockedToastAt > 1.6) {
        state.lockedToastAt = state.time;
        showToast(state, 'Locked. The ' + gate.color.name + ' key is hidden in this depth.');
        sfx.sfxBump();
      }
      return false;
    }
  }
  actor.from = { ...actor.cell };
  actor.to = { x: actor.cell.x + d.dx, y: actor.cell.y + d.dy };
  actor.t = 0;
  actor.moving = true;
  actor.dir = dirId;
  if (isPlayer) {
    actor.face = d.dx !== 0 ? d.dx : actor.face;
  }
  return true;
}

function arrivePlayer(state) {
  const p = state.player;
  p.cell = { ...p.to };
  p.moving = false;
  state.steps++;
  state.levelSteps++;
  revealAround(state);
  collectAt(state, p.cell.x, p.cell.y);
  if (p.cell.x === state.maze.exit.x && p.cell.y === state.maze.exit.y) {
    completeLevel(state);
  }
}

function collectAt(state, x, y) {
  for (const key of state.maze.keys) {
    if (!key.taken && key.x === x && key.y === y) {
      key.taken = true;
      state.keysHeld.add(key.color.id);
      state.score += 100;
      showToast(state, key.color.name + ' key found  +100 — its gate will open');
      floater(state, x, y - 0.45, key.color.name + ' KEY', key.color.main);
      burst(state, x, y, key.color.main, 22, 1.9);
      sfx.sfxKey();
    }
  }
  for (const item of state.maze.items) {
    if (item.taken || item.x !== x || item.y !== y) continue;
    item.taken = true;
    if (item.kind === 'shard') {
      state.shardsGot++;
      state.score += 50;
      floater(state, x, y - 0.4, '+50', '#7df3ff');
      burst(state, x, y, '#7df3ff', 12, 1.4);
      sfx.sfxShard();
    } else if (item.kind === 'hourglass') {
      state.parBonus += 5;
      floater(state, x, y - 0.4, '+5s PAR', '#ffd166');
      burst(state, x, y, '#ffd166', 16, 1.5);
      sfx.sfxHourglass();
    } else if (item.kind === 'oil') {
      state.oilUntil = state.time + 20;
      revealAround(state);
      floater(state, x, y - 0.4, 'LANTERN +', '#ffb02e');
      showToast(state, 'Lantern oil: your light reaches farther for 20 seconds');
      burst(state, x, y, '#ffb02e', 18, 1.6);
      sfx.sfxShard();
    } else if (item.kind === 'heart') {
      state.hearts = Math.min(5, state.hearts + 1);
      floater(state, x, y - 0.4, '+1 HEART', '#ff7d9c');
      burst(state, x, y, '#ff7d9c', 18, 1.6);
      sfx.sfxKey();
    }
  }
}

function completeLevel(state) {
  const timeBonus = Math.max(0, Math.round(state.config.par + state.parBonus - state.levelTime)) * 10;
  const heartBonus = state.hearts * 100;
  const total = 500 + timeBonus + heartBonus;
  state.score += total;
  state.lastLevelStats = {
    level: state.levelIndex + 1,
    name: state.config.name,
    time: state.levelTime,
    par: state.config.par + state.parBonus,
    steps: state.levelSteps,
    solution: state.maze.solutionLength,
    shards: state.shardsGot,
    shardsTotal: state.maze.items.filter((i) => i.kind === 'shard').length,
    explored: exploredPercent(state),
    timeBonus, heartBonus, total,
    final: state.levelIndex >= LEVELS.length - 1,
  };
  state.screen = state.lastLevelStats.final ? 'victory' : 'levelComplete';
  const exit = state.maze.exit;
  burst(state, exit.x, exit.y, '#ffd166', 70, 3);
  burst(state, exit.x, exit.y, '#7df3ff', 40, 2.2);
  sfx.sfxWin();
  layoutButtons(state);
}

function sentryHit(state) {
  if (state.demo || state.time < state.invulnerableUntil) return;
  state.hearts--;
  state.levelTime += 5;
  state.totalTime += 5;
  const pos = playerPos(state);
  burst(state, pos.x, pos.y, '#ff5d7a', 30, 2.4);
  sfx.sfxHit();
  if (state.hearts <= 0) {
    state.screen = 'gameOver';
    sfx.sfxLose();
    layoutButtons(state);
    return;
  }
  showToast(state, 'A sentry caught you: -1 heart, +5s, back to the entrance');
  const start = state.maze.start;
  state.player.cell = { ...start };
  state.player.from = { ...start };
  state.player.to = { ...start };
  state.player.moving = false;
  state.player.desired = null;
  state.invulnerableUntil = state.time + 2.5;
  revealAround(state);
}

function updatePlayer(state, dt) {
  const p = state.player;
  const speed = (state.dashing && state.stamina > 0.02 ? DASH_SPEED : PLAYER_SPEED) * state.pace;
  if (state.dashing && p.moving) state.stamina = Math.max(0, state.stamina - dt * 0.42);
  else state.stamina = Math.min(1, state.stamina + dt * 0.3);
  if (!p.moving) {
    if (p.desired && !tryStep(state, p, p.desired, true)) {
      if (state.time - state.bumpAt > 0.35) {
        state.bumpAt = state.time;
        sfx.sfxBump();
      }
    }
  }
  if (p.moving) {
    p.t += dt * speed;
    if (p.t >= 1) {
      arrivePlayer(state);
      if (state.screen !== 'playing') return;
      // The autopilot replans from the cell it just reached, so its
      // buffered turn is never a stale direction from the last cell.
      if (state.demo) p.desired = autopilotDesired(state);
      // Buffered turn first, then keep gliding straight: corners answer
      // the instant they are asked for.
      if (p.desired && p.desired !== p.dir) tryStep(state, p, p.desired, true);
      if (!p.moving && p.desired) tryStep(state, p, p.dir, true);
    }
  }
}

function updateSentry(state, sentry, dt) {
  if (!sentry.moving) {
    const blocked = lockedGateKeys(state, false);
    const dist = bfsDistances(state.maze, sentry.cell.x, sentry.cell.y, blocked);
    const playerKey = state.player.cell.x + ',' + state.player.cell.y;
    const playerDist = dist.get(playerKey);
    sentry.alert = playerDist !== undefined && playerDist <= 6;
    let target = null;
    if (sentry.alert) {
      target = state.player.cell;
    } else {
      if (!sentry.waypoint
        || (sentry.waypoint.x === sentry.cell.x && sentry.waypoint.y === sentry.cell.y)) {
        const cells = [...dist.keys()];
        const pick = cells[Math.floor(state.rng() * cells.length)];
        const [wx, wy] = pick.split(',').map(Number);
        sentry.waypoint = { x: wx, y: wy };
      }
      target = sentry.waypoint;
    }
    const path = findPath(state.maze, sentry.cell.x, sentry.cell.y, target.x, target.y, blocked);
    if (path && path.length > 1) {
      const next = path[1];
      const dir = DIRS.find((d) => sentry.cell.x + d.dx === next.x && sentry.cell.y + d.dy === next.y);
      if (dir) tryStep(state, sentry, dir.id, false);
    }
  }
  if (sentry.moving) {
    sentry.t += dt * sentry.speed * (sentry.alert ? 1.12 : 0.82) * state.pace;
    if (sentry.t >= 1) {
      sentry.cell = { ...sentry.to };
      sentry.moving = false;
    }
  }
}

// The autopilot plays by the same rules: nearest reachable key first,
// then the exit, replanning around locked gates it cannot open yet.
export function autopilotDesired(state) {
  const blocked = lockedGateKeys(state, true);
  const from = state.player.cell;
  const targets = [];
  for (const key of state.maze.keys) {
    if (!key.taken) targets.push(key);
  }
  targets.push(state.maze.exit);
  for (const target of targets) {
    const path = findPath(state.maze, from.x, from.y, target.x, target.y, blocked);
    if (path && path.length > 1) {
      const next = path[1];
      const dir = DIRS.find((d) => from.x + d.dx === next.x && from.y + d.dy === next.y);
      if (dir) return dir.id;
    }
  }
  return null;
}

export function firePulse(state) {
  if (state.screen !== 'playing' || state.pulseCooldown > 0) return;
  state.pulseCooldown = 12;
  state.score = Math.max(0, state.score - 25);
  const dist = bfsDistances(state.maze, state.player.cell.x, state.player.cell.y, null);
  for (const [key, d] of dist) {
    if (d <= 10) state.explored.add(key);
  }
  const blocked = lockedGateKeys(state, true);
  const nextKey = state.maze.keys.find((k) => !k.taken);
  const target = nextKey || state.maze.exit;
  state.hintPath = findPath(
    state.maze, state.player.cell.x, state.player.cell.y, target.x, target.y, blocked,
  );
  state.hintUntil = state.time + 3;
  const pos = playerPos(state);
  burst(state, pos.x, pos.y, '#b78bff', 30, 2.6);
  showToast(state, 'Echo pulse: the way on glimmers for a moment  (-25)');
  sfx.sfxPulse();
}

export function update(state, dt) {
  if (state.frozen) return;
  state.time += dt;
  state.pulseCooldown = Math.max(0, state.pulseCooldown - dt);
  for (const particle of state.particles) {
    particle.life += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += dt * 1.1;
  }
  state.particles = state.particles.filter((p) => p.life < p.maxLife);
  for (const floaterItem of state.floaters) floaterItem.life += dt;
  state.floaters = state.floaters.filter((f) => f.life < 1.25);
  if (state.screen !== 'playing') return;
  state.levelTime += dt;
  state.totalTime += dt;
  if (state.demo) {
    state.player.desired = autopilotDesired(state);
    state.dashing = state.stamina > 0.35;
  }
  updatePlayer(state, dt);
  if (state.screen !== 'playing') return;
  for (const sentry of state.sentries) updateSentry(state, sentry, dt);
  const pos = playerPos(state);
  for (const sentry of state.sentries) {
    const sp = sentryPos(sentry);
    const dx = sp.x - pos.x;
    const dy = sp.y - pos.y;
    if (dx * dx + dy * dy < 0.2) {
      sentryHit(state);
      break;
    }
  }
}

// Run the real rules fast, for screenshot states: the autopilot explores
// for `seconds` of game time, so timer, steps, map and score are earned.
export function simulateAutopilot(state, seconds) {
  state.demo = true;
  state.screen = 'playing';
  const steps = Math.round(seconds * 30);
  for (let i = 0; i < steps && state.screen === 'playing'; i++) {
    update(state, 1 / 30);
  }
}

export function layoutButtons(state) {
  const buttons = [];
  const add = (id, label, x, y, w, h) => buttons.push({ id, label, x, y, w, h });
  if (state.screen === 'title') {
    add('start', 'Start the Run', 490, 470, 300, 54);
    add('demo', 'Watch the Autopilot', 490, 536, 300, 42);
    for (let i = 0; i < LEVELS.length; i++) {
      add('level:' + i, String(i + 1), 392 + i * 64, 606, 52, 40);
    }
  } else if (state.screen === 'playing' || state.screen === 'paused') {
    add('pause', state.screen === 'paused' ? 'Resume' : 'Pause', 952, 656, 88, 36);
    add('restart', 'Restart', 1048, 656, 88, 36);
    add('mute', sfx.audioMuted() ? 'Sound On' : 'Sound Off', 1144, 656, 96, 36);
    if (state.screen === 'paused') {
      add('resume', 'Resume', 490, 400, 300, 52);
      add('title', 'Back to Title', 490, 466, 300, 46);
    }
  } else if (state.screen === 'levelComplete') {
    add('next', 'Descend to Depth ' + (state.levelIndex + 2), 470, 520, 340, 54);
    add('title', 'Back to Title', 520, 588, 240, 42);
  } else if (state.screen === 'gameOver') {
    add('retry', 'Retry This Depth', 490, 500, 300, 54);
    add('title', 'Back to Title', 520, 568, 240, 42);
  } else if (state.screen === 'victory') {
    add('again', 'Run It Again', 490, 540, 300, 54);
    add('title', 'Back to Title', 520, 608, 240, 42);
  }
  state.buttons = buttons;
}

export function pressButton(state, id) {
  sfx.ensureAudio();
  sfx.sfxClick();
  if (id === 'start' || id === 'again') startRun(state, 0);
  else if (id.startsWith('level:')) startRun(state, Number(id.slice(6)));
  else if (id === 'demo') {
    startRun(state, 2);
    state.demo = true;
    showToast(state, 'Autopilot demo — press any arrow key to take over');
  } else if (id === 'pause') {
    state.screen = state.screen === 'paused' ? 'playing' : 'paused';
    layoutButtons(state);
  } else if (id === 'resume') {
    state.screen = 'playing';
    layoutButtons(state);
  } else if (id === 'restart' || id === 'retry') {
    state.score = state.scoreAtLevelStart;
    state.hearts = 3;
    state.demo = false;
    loadLevel(state, state.levelIndex);
    showToast(state, state.config.name + ' — fresh lantern, same maze');
  } else if (id === 'mute') {
    sfx.toggleMute();
    layoutButtons(state);
  } else if (id === 'next') {
    state.hearts = Math.min(5, state.hearts + 1);
    loadLevel(state, state.levelIndex + 1);
    showToast(state, state.config.name + ' — ' + objective(state));
  } else if (id === 'title') {
    state.demo = false;
    state.screen = 'title';
    loadLevel(state, 0, true);
    state.screen = 'title';
    layoutButtons(state);
  }
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
}
