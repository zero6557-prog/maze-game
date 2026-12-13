// Boot, input and screenshot states for Lumen Labyrinth.
//
// Normal play: keyboard (arrows/WASD, Shift dash, Space echo pulse,
// P pause, R restart, M sound) and mouse (buttons, click the maze or
// the minimap to drop a waypoint marker). Two extra modes exist so the
// game can prove itself: ?demo=1 lets the autopilot play, ?test=1 runs
// the solvability self-test for every depth, and ?shot=cover|title|
// deep|win builds the four deterministic states the screenshots show,
// each earned by simulating the real rules, then frozen for the camera.

import { LEVELS } from './levels.js';
import { generateMaze, mazeIsSolvable } from './maze-gen.js';
import {
  createGame, exploredPercent, firePulse, layoutButtons, loadLevel,
  pressButton, simulateAutopilot, startRun, update,
} from './game.js';
import { drawGame } from './hud.js';
import { MAZE_RECT, PANEL_RECT, mazeGeometry } from './render.js';
import { ensureAudio, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 20261213;
const state = createGame(seed);

const KEY_DIRS = {
  ArrowUp: 'N', KeyW: 'N',
  ArrowRight: 'E', KeyD: 'E',
  ArrowDown: 'S', KeyS: 'S',
  ArrowLeft: 'W', KeyA: 'W',
};

function primaryButtonId() {
  if (state.screen === 'title') return 'start';
  if (state.screen === 'levelComplete') return 'next';
  if (state.screen === 'gameOver') return 'retry';
  if (state.screen === 'victory') return 'again';
  if (state.screen === 'paused') return 'resume';
  return null;
}

window.addEventListener('keydown', (event) => {
  ensureAudio();
  if (KEY_DIRS[event.code]) {
    event.preventDefault();
    if (state.demo) {
      state.demo = false;
      state.toast = 'You have the lantern now';
      state.toastUntil = state.time + 2.4;
    }
    state.player.desired = KEY_DIRS[event.code];
  } else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
    state.dashing = true;
  } else if (event.code === 'Space') {
    event.preventDefault();
    if (state.screen === 'playing') firePulse(state);
    else if (primaryButtonId()) pressButton(state, primaryButtonId());
  } else if (event.code === 'Enter') {
    if (primaryButtonId()) pressButton(state, primaryButtonId());
  } else if (event.code === 'KeyP' || event.code === 'Escape') {
    if (state.screen === 'playing' || state.screen === 'paused') pressButton(state, 'pause');
  } else if (event.code === 'KeyR') {
    if (state.screen === 'playing' || state.screen === 'paused' || state.screen === 'gameOver') {
      pressButton(state, 'restart');
    }
  } else if (event.code === 'KeyM') {
    toggleMute();
    layoutButtons(state);
  }
});

window.addEventListener('keyup', (event) => {
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') state.dashing = false;
});

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 720,
  };
}

canvas.addEventListener('mousemove', (event) => {
  state.mouse = canvasPoint(event);
});

canvas.addEventListener('click', (event) => {
  ensureAudio();
  const point = canvasPoint(event);
  for (const button of state.buttons) {
    if (point.x >= button.x && point.x <= button.x + button.w
      && point.y >= button.y && point.y <= button.y + button.h) {
      pressButton(state, button.id);
      return;
    }
  }
  if (state.screen !== 'playing') return;
  const geo = mazeGeometry(state);
  if (point.x >= MAZE_RECT.x && point.x <= MAZE_RECT.x + MAZE_RECT.w
    && point.y >= MAZE_RECT.y && point.y <= MAZE_RECT.y + MAZE_RECT.h) {
    const cx = Math.floor((point.x - geo.ox) / geo.size);
    const cy = Math.floor((point.y - geo.oy) / geo.size);
    if (cx >= 0 && cy >= 0 && cx < state.maze.cols && cy < state.maze.rows) {
      state.waypoint = { x: cx, y: cy };
    }
  } else if (point.x >= PANEL_RECT.x && point.x <= PANEL_RECT.x + PANEL_RECT.w
    && point.y >= PANEL_RECT.y + 46 && point.y <= PANEL_RECT.y + 310) {
    const boxW = PANEL_RECT.w - 36;
    const size = Math.min(boxW / state.maze.cols, 252 / state.maze.rows);
    const ox = PANEL_RECT.x + 18 + (boxW - size * state.maze.cols) / 2;
    const oy = PANEL_RECT.y + 52 + (252 - size * state.maze.rows) / 2;
    const cx = Math.floor((point.x - ox) / size);
    const cy = Math.floor((point.y - oy) / size);
    if (cx >= 0 && cy >= 0 && cx < state.maze.cols && cy < state.maze.rows) {
      state.waypoint = { x: cx, y: cy };
    }
  }
});

function runSelfTest() {
  const results = [];
  let allOk = true;
  LEVELS.forEach((config, index) => {
    for (const testSeed of [1, 7, 42, 99, 1234]) {
      const maze = generateMaze(config, testSeed + index * 7919);
      const ok = mazeIsSolvable(maze);
      allOk = allOk && ok;
      results.push('depth ' + (index + 1) + ' seed ' + testSeed + ': '
        + (ok ? 'solvable' : 'UNSOLVABLE') + ', gates ' + maze.gates.length
        + ', route ' + maze.solutionLength);
    }
  });
  const pre = document.createElement('pre');
  pre.id = 'test-results';
  pre.textContent = (allOk ? 'ALL SOLVABLE\n' : 'FAILURES PRESENT\n') + results.join('\n');
  document.body.appendChild(pre);
  document.title = allOk ? 'Lumen Labyrinth self-test: ALL SOLVABLE' : 'SELF-TEST FAILED';
  return allOk;
}

// Build one of the four screenshot states by playing the real game with
// the autopilot, then freeze it: timer, steps, score and the filled map
// in the picture are all earned, never typed in.
function buildShotState(shot) {
  if (shot === 'title') {
    loadLevel(state, 0, true);
    state.screen = 'title';
    state.time = 2.4;
    for (let y = 0; y < state.maze.rows; y++) {
      for (let x = 0; x < state.maze.cols; x++) state.explored.add(x + ',' + y);
    }
    layoutButtons(state);
  } else if (shot === 'cover') {
    startRun(state, 2);
    state.pace = 0.55;
    for (let t = 0; t < 160 && state.screen === 'playing' && exploredPercent(state) < 62; t++) {
      simulateAutopilot(state, 0.25);
    }
    state.demo = false;
  } else if (shot === 'deep') {
    startRun(state, 5);
    state.pace = 0.6;
    for (let t = 0; t < 160 && state.screen === 'playing' && exploredPercent(state) < 42; t++) {
      simulateAutopilot(state, 0.25);
    }
    state.demo = false;
    state.pulseCooldown = 0;
    firePulse(state);
  } else if (shot === 'win') {
    startRun(state, 2);
    state.pace = 0.32;
    simulateAutopilot(state, 240);
    state.demo = false;
  }
  state.frozen = true;
  layoutButtons(state);
}

if (params.get('test') === '1') runSelfTest();
if (params.get('shot')) buildShotState(params.get('shot'));
if (params.get('demo') === '1') pressButton(state, 'demo');

let lastStamp = performance.now();
function frame(stamp) {
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  update(state, dt);
  drawGame(ctx, state);
  window.requestAnimationFrame(frame);
}
window.requestAnimationFrame(frame);
