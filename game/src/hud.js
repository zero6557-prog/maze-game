// HUD, minimap, panels and screens for Lumen Labyrinth. The top bar
// keeps the run timed and counted (depth, time against par, steps,
// score, hearts, keys); the side panel holds the map that fills as you
// explore, the key-and-gate checklist, dash/echo meters and a legend;
// overlays carry the title, depth-cleared stats, defeat and victory.

import { LEVELS } from './levels.js';
import { exploredPercent, formatTime, objective, playerPos } from './game.js';
import {
  PANEL_RECT, VIEW, drawBackdrop, drawKeyShape, drawMaze, isExplored,
  mazeGeometry, roundRect, text,
} from './render.js';

function chip(ctx, x, y, w, label, value, valueColor) {
  roundRect(ctx, x, y, w, 44, 10);
  ctx.fillStyle = 'rgba(10,18,30,0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,197,116,0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + 12, '700 10px system-ui, sans-serif', '#93a7bd', 'center');
  text(ctx, value, x + w / 2, y + 30, '800 18px system-ui, sans-serif', valueColor || '#f4ead2', 'center');
}

function drawHud(ctx, state) {
  text(ctx, 'LUMEN LABYRINTH', 28, 30, '700 25px Georgia, serif', '#ffe9a8', 'left');
  text(ctx, 'Depth ' + (state.levelIndex + 1) + ' of ' + LEVELS.length + ' · ' + state.config.name,
    28, 56, 'italic 15px Georgia, serif', '#b8c7d9', 'left');
  const overPar = state.levelTime > state.config.par;
  chip(ctx, 470, 14, 104, 'TIME', formatTime(state.levelTime), overPar ? '#ff9d9d' : '#f4ead2');
  chip(ctx, 582, 14, 84, 'PAR', formatTime(state.config.par));
  chip(ctx, 674, 14, 84, 'STEPS', String(state.levelSteps));
  chip(ctx, 766, 14, 104, 'SCORE', String(state.score), '#ffd166');
  chip(ctx, 878, 14, 104, 'MAPPED', exploredPercent(state) + '%', '#7df3ff');
  for (let i = 0; i < 5; i++) {
    const x = 1012 + i * 30;
    ctx.globalAlpha = i < state.hearts ? 1 : 0.22;
    ctx.fillStyle = '#ff7d9c';
    ctx.beginPath();
    ctx.moveTo(x, 44);
    ctx.bezierCurveTo(x - 13, 30, x - 6, 16, x, 25);
    ctx.bezierCurveTo(x + 6, 16, x + 13, 30, x, 44);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  state.maze.keys.forEach((key, i) => {
    const x = 1186 + i * 34;
    ctx.globalAlpha = key.taken ? 1 : 0.25;
    drawKeyShape(ctx, x, 36, 0.85, key.color, -0.5);
    ctx.globalAlpha = 1;
  });
  text(ctx, 'keys', 1186 + state.maze.keys.length * 17 - 17, 60,
    '700 10px system-ui, sans-serif', '#93a7bd', 'center');
}

function drawMinimap(ctx, state) {
  const box = { x: PANEL_RECT.x + 18, y: PANEL_RECT.y + 52, w: PANEL_RECT.w - 36, h: 252 };
  text(ctx, 'MAP — fills as you explore', PANEL_RECT.x + 18, PANEL_RECT.y + 26,
    '700 15px system-ui, sans-serif', '#ffe9a8', 'left');
  text(ctx, exploredPercent(state) + '%', PANEL_RECT.x + PANEL_RECT.w - 18, PANEL_RECT.y + 26,
    '800 16px system-ui, sans-serif', '#7df3ff', 'right');
  roundRect(ctx, box.x - 6, box.y - 6, box.w + 12, box.h + 12, 12);
  ctx.fillStyle = 'rgba(6,10,18,0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,197,116,0.3)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  const size = Math.min(box.w / state.maze.cols, box.h / state.maze.rows);
  const ox = box.x + (box.w - size * state.maze.cols) / 2;
  const oy = box.y + (box.h - size * state.maze.rows) / 2;
  const theme = state.config.theme;
  for (let y = 0; y < state.maze.rows; y++) {
    for (let x = 0; x < state.maze.cols; x++) {
      const explored = isExplored(state, x, y);
      ctx.globalAlpha = explored ? 0.95 : 0.13;
      ctx.fillStyle = explored ? theme.floorA : '#22344a';
      ctx.fillRect(ox + x * size, oy + y * size, size + 0.4, size + 0.4);
    }
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = theme.wallTop;
  ctx.lineWidth = Math.max(1.4, size * 0.16);
  ctx.lineCap = 'round';
  for (let y = 0; y < state.maze.rows; y++) {
    for (let x = 0; x < state.maze.cols; x++) {
      if (!isExplored(state, x, y)) continue;
      const cell = state.maze.cells[y][x];
      const px = ox + x * size;
      const py = oy + y * size;
      ctx.beginPath();
      if (cell.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + size, py); }
      if (cell.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + size); }
      if (x === state.maze.cols - 1 && cell.walls.e) { ctx.moveTo(px + size, py); ctx.lineTo(px + size, py + size); }
      if (y === state.maze.rows - 1 && cell.walls.s) { ctx.moveTo(px, py + size); ctx.lineTo(px + size, py + size); }
      ctx.stroke();
    }
  }
  const dot = (cx, cy, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * size, oy + (cy + 0.5) * size, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const gate of state.maze.gates) {
    if (!gate.open && isExplored(state, gate.x, gate.y)) {
      dot(gate.x, gate.y, Math.max(3, size * 0.3), gate.color.main);
    }
  }
  for (const key of state.maze.keys) {
    if (!key.taken && isExplored(state, key.x, key.y)) {
      dot(key.x, key.y, Math.max(3, size * 0.28), key.color.main);
    }
  }
  if (isExplored(state, state.maze.exit.x, state.maze.exit.y)) {
    dot(state.maze.exit.x, state.maze.exit.y, Math.max(4, size * 0.36), '#ffd166');
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(ox + (state.maze.exit.x + 0.5) * size, oy + (state.maze.exit.y + 0.5) * size,
      Math.max(6, size * 0.52), 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const sentry of state.sentries) {
    if (isExplored(state, sentry.cell.x, sentry.cell.y)) {
      dot(sentry.cell.x, sentry.cell.y, Math.max(3, size * 0.26), '#ff5d8f');
    }
  }
  const pos = playerPos(state);
  dot(pos.x, pos.y, Math.max(4, size * 0.34), '#ffffff');
  ctx.strokeStyle = '#2ec4b6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + (pos.x + 0.5) * size, oy + (pos.y + 0.5) * size,
    Math.max(6, size * 0.5) + Math.sin(state.time * 5) * 1.4, 0, Math.PI * 2);
  ctx.stroke();
  return box.y + box.h + 22;
}

function drawPanel(ctx, state) {
  roundRect(ctx, PANEL_RECT.x, PANEL_RECT.y, PANEL_RECT.w, PANEL_RECT.h, 18);
  ctx.fillStyle = 'rgba(8,14,24,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,197,116,0.35)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  let y = drawMinimap(ctx, state);
  const left = PANEL_RECT.x + 18;
  const right = PANEL_RECT.x + PANEL_RECT.w - 18;
  text(ctx, 'THE WAY DOWN', left, y + 8, '700 13px system-ui, sans-serif', '#93a7bd', 'left');
  y += 30;
  state.maze.keys.forEach((key, i) => {
    const gate = state.maze.gates[i];
    const done = gate ? gate.open : key.taken;
    text(ctx, done ? '✓' : '○', left + 4, y, '800 16px system-ui, sans-serif',
      done ? '#8be28b' : key.color.main, 'left');
    text(ctx, key.color.name + ' key → ' + key.color.name + ' gate', left + 28, y,
      '600 15px system-ui, sans-serif', done ? '#8be28b' : '#e8eef6', 'left');
    text(ctx, done ? 'open' : key.taken ? 'in hand' : 'hidden', right, y,
      '600 13px system-ui, sans-serif', '#93a7bd', 'right');
    y += 24;
  });
  text(ctx, '○', left + 4, y, '800 16px system-ui, sans-serif', '#ffd166', 'left');
  text(ctx, 'Golden exit', left + 28, y, '600 15px system-ui, sans-serif', '#ffe9a8', 'left');
  text(ctx, 'shards ' + state.shardsGot + '/' + state.maze.items.filter((i) => i.kind === 'shard').length,
    right, y, '600 13px system-ui, sans-serif', '#7df3ff', 'right');
  y += 34;
  text(ctx, 'DASH', left, y, '700 11px system-ui, sans-serif', '#93a7bd', 'left');
  roundRect(ctx, left + 52, y - 6, 110, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  roundRect(ctx, left + 52, y - 6, 110 * state.stamina, 12, 6);
  ctx.fillStyle = '#2ec4b6';
  ctx.fill();
  text(ctx, 'ECHO', left + 178, y, '700 11px system-ui, sans-serif', '#93a7bd', 'left');
  roundRect(ctx, left + 226, y - 6, 74, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  roundRect(ctx, left + 226, y - 6, 74 * (1 - state.pulseCooldown / 12), 12, 6);
  ctx.fillStyle = '#b78bff';
  ctx.fill();
  y += 30;
  const legend = [
    ['#ffffff', 'you, the lantern keeper'],
    ['#ffd166', 'golden exit'],
    ['#ff5d8f', 'sentry — it hunts by corridor'],
    ['#7df3ff', 'star shard +50'],
  ];
  for (const [color, label] of legend) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(left + 7, y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, label, left + 24, y, '500 13.5px system-ui, sans-serif', '#c4d2e2', 'left');
    y += 21;
  }
}

function drawButtons(ctx, state) {
  for (const button of state.buttons) {
    const hover = state.mouse.x >= button.x && state.mouse.x <= button.x + button.w
      && state.mouse.y >= button.y && state.mouse.y <= button.y + button.h;
    const primary = ['start', 'next', 'retry', 'again', 'resume'].includes(button.id);
    roundRect(ctx, button.x, button.y, button.w, button.h, 12);
    ctx.fillStyle = primary ? (hover ? '#ffcf6e' : '#f4b942') : (hover ? 'rgba(52,74,104,0.95)' : 'rgba(16,28,44,0.92)');
    ctx.fill();
    ctx.strokeStyle = primary ? '#ffe9a8' : 'rgba(232,197,116,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 + 1,
      '700 ' + (button.h >= 50 ? 19 : 15) + 'px system-ui, sans-serif',
      primary ? '#3a2405' : '#f4ead2', 'center');
  }
}

function panelCard(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 22);
  ctx.fillStyle = 'rgba(5,9,17,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function drawTitle(ctx) {
  ctx.fillStyle = 'rgba(3,5,10,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panelCard(ctx, 340, 96, 600, 572);
  text(ctx, 'LUMEN', 640, 168, '700 64px Georgia, serif', '#ffe9a8', 'center');
  text(ctx, 'LABYRINTH', 640, 228, '700 64px Georgia, serif', '#ffd166', 'center');
  text(ctx, 'Eight lantern-lit depths. Keys, gates, sentries — and a map you earn.',
    640, 272, 'italic 17px Georgia, serif', '#c4d2e2', 'center');
  const lines = [
    'Arrows / WASD move · Shift dashes · Space echoes the way on',
    'Find each coloured key, open its gate, reach the golden exit.',
    'Sentries hunt by corridor: a catch costs a heart and 5 seconds.',
    'Beat par, gather star shards, map every corridor you can.',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, 640, 312 + i * 27, '500 16px system-ui, sans-serif', '#e8eef6', 'center');
  });
  text(ctx, 'or begin at a deeper depth:', 640, 596, '600 13px system-ui, sans-serif', '#93a7bd', 'center');
}

function drawStatsCard(ctx, state, title, subtitle) {
  ctx.fillStyle = 'rgba(3,5,10,0.5)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panelCard(ctx, 390, 130, 500, 520);
  text(ctx, title, 640, 196, '700 42px Georgia, serif', '#ffe9a8', 'center');
  text(ctx, subtitle, 640, 238, 'italic 17px Georgia, serif', '#c4d2e2', 'center');
  const stats = state.lastLevelStats;
  if (!stats) return;
  const rows = [
    ['Time', formatTime(stats.time) + '  (par ' + formatTime(stats.par) + ')'],
    ['Steps', stats.steps + '  (shortest route ' + stats.solution + ')'],
    ['Star shards', stats.shards + ' of ' + stats.shardsTotal],
    ['Map filled', stats.explored + '%'],
    ['Depth bonus', '+' + stats.total + ' · time +' + stats.timeBonus + ' · hearts +' + stats.heartBonus],
    ['Run score', String(state.score)],
    ['Run time', formatTime(state.totalTime)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 292 + i * 34;
    text(ctx, label, 455, y, '600 15px system-ui, sans-serif', '#93a7bd', 'left');
    text(ctx, value, 825, y, '700 15px system-ui, sans-serif', '#f4ead2', 'right');
  });
}

function drawOverlay(ctx, state) {
  if (state.screen === 'title') drawTitle(ctx);
  else if (state.screen === 'levelComplete') {
    drawStatsCard(ctx, state, 'Depth ' + state.lastLevelStats.level + ' Cleared',
      state.lastLevelStats.name + ' — the lantern burns on');
  } else if (state.screen === 'victory') {
    drawStatsCard(ctx, state, 'The Heart Is Lit',
      'All eight depths crossed. The Labyrinth lets you go.');
  } else if (state.screen === 'gameOver') {
    ctx.fillStyle = 'rgba(3,5,10,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panelCard(ctx, 390, 190, 500, 440);
    text(ctx, 'The Lantern Goes Out', 640, 268, '700 40px Georgia, serif', '#ff9d9d', 'center');
    text(ctx, 'The sentries of ' + state.config.name + ' keep their secret.',
      640, 316, 'italic 17px Georgia, serif', '#c4d2e2', 'center');
    text(ctx, 'Score ' + state.score + ' · Depth ' + (state.levelIndex + 1) + ' of ' + LEVELS.length
      + ' · ' + formatTime(state.totalTime), 640, 366,
      '700 18px system-ui, sans-serif', '#f4ead2', 'center');
    text(ctx, 'Same maze on retry: learn the route, beat the par.',
      640, 404, '500 15px system-ui, sans-serif', '#93a7bd', 'center');
  } else if (state.screen === 'paused') {
    ctx.fillStyle = 'rgba(3,5,10,0.5)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panelCard(ctx, 440, 250, 400, 290);
    text(ctx, 'Paused', 640, 322, '700 42px Georgia, serif', '#ffe9a8', 'center');
    text(ctx, 'The sentries wait. The clock waits too.',
      640, 362, 'italic 16px Georgia, serif', '#c4d2e2', 'center');
  }
}

export function drawGame(ctx, state) {
  const geo = mazeGeometry(state);
  drawBackdrop(ctx, state);
  drawMaze(ctx, state, geo);
  drawPanel(ctx, state);
  drawHud(ctx, state);
  roundRect(ctx, 28, 652, 868, 52, 14);
  ctx.fillStyle = 'rgba(8,14,24,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,197,116,0.3)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  text(ctx, '➤ ' + objective(state), 48, 670, '700 16.5px system-ui, sans-serif', '#ffe9a8', 'left');
  text(ctx, 'Arrows/WASD move · Shift dash · Space echo pulse · Click map to mark · P pause · R restart · M sound',
    48, 693, '500 13px system-ui, sans-serif', '#93a7bd', 'left');
  if (state.toast && state.time < state.toastUntil && state.screen === 'playing') {
    const alpha = Math.min(1, (state.toastUntil - state.time) / 0.5);
    ctx.globalAlpha = alpha;
    const w = Math.min(760, 40 + state.toast.length * 8.4);
    roundRect(ctx, 640 - w / 2, 100, w, 40, 12);
    ctx.fillStyle = 'rgba(5,9,17,0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.6)';
    ctx.stroke();
    text(ctx, state.toast, 640, 121, '700 16px system-ui, sans-serif', '#ffe9a8', 'center');
    ctx.globalAlpha = 1;
  }
  if (state.demo && state.screen === 'playing') {
    roundRect(ctx, 28, 88, 190, 34, 10);
    ctx.fillStyle = 'rgba(91,53,150,0.9)';
    ctx.fill();
    text(ctx, 'AUTOPILOT DEMO', 123, 106, '800 14px system-ui, sans-serif', '#f0e6ff', 'center');
  }
  drawOverlay(ctx, state);
  drawButtons(ctx, state);
}
