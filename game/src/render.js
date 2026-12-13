// Rendering for Lumen Labyrinth: a lantern-lit stone maze on canvas.
// Explored corridors stay lit on the main view and fill the minimap;
// unexplored stone is a faint blueprint ghost, so the maze always reads
// at a glance while the map still has to be earned. The exit is a golden
// portal, gates wear their key's colour, and the HUD keeps the run
// timed and counted at all times: depth, time, par, steps and score.

import { cellHash } from './random.js';
import { LEVELS } from './levels.js';
import {
  exploredPercent, formatTime, objective, playerPos, sentryPos, visionRadius,
} from './game.js';

export const VIEW = { width: 1280, height: 720 };
export const MAZE_RECT = { x: 28, y: 88, w: 868, h: 548 };
export const PANEL_RECT = { x: 916, y: 88, w: 336, h: 548 };

export function mazeGeometry(state) {
  const size = Math.min(MAZE_RECT.w / state.maze.cols, MAZE_RECT.h / state.maze.rows);
  return {
    size,
    ox: MAZE_RECT.x + (MAZE_RECT.w - size * state.maze.cols) / 2,
    oy: MAZE_RECT.y + (MAZE_RECT.h - size * state.maze.rows) / 2,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function text(ctx, value, x, y, font, color, align) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

function cellCenter(geo, x, y) {
  return { x: geo.ox + (x + 0.5) * geo.size, y: geo.oy + (y + 0.5) * geo.size };
}

function isExplored(state, x, y) {
  return state.screen === 'title' || state.explored.has(x + ',' + y);
}

function drawBackdrop(ctx, state) {
  const theme = state.config.theme;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, theme.bg);
  grad.addColorStop(0.55, '#05080f');
  grad.addColorStop(1, '#03050a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  for (let i = 0; i < 90; i++) {
    const x = cellHash(i, 7, 3) * VIEW.width;
    const y = cellHash(i, 13, 5) * VIEW.height;
    const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(state.time * 1.4 + i * 1.93));
    ctx.fillStyle = 'rgba(255,233,168,' + (0.16 * twinkle).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(x, y, 1.1 + cellHash(i, 3, 9) * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFloors(ctx, state, geo) {
  const theme = state.config.theme;
  const pos = playerPos(state);
  const vision = visionRadius(state);
  for (let y = 0; y < state.maze.rows; y++) {
    for (let x = 0; x < state.maze.cols; x++) {
      const px = geo.ox + x * geo.size;
      const py = geo.oy + y * geo.size;
      const explored = isExplored(state, x, y);
      ctx.globalAlpha = explored ? 1 : 0.34;
      ctx.fillStyle = (x + y) % 2 === 0 ? theme.floorA : theme.floorB;
      ctx.fillRect(px, py, geo.size + 0.5, geo.size + 0.5);
      if (explored) {
        const dist = Math.hypot(x - pos.x, y - pos.y);
        const warm = Math.max(0, 1 - dist / (vision + 1.2));
        if (warm > 0.02) {
          ctx.fillStyle = 'rgba(255,190,92,' + (warm * 0.20).toFixed(3) + ')';
          ctx.fillRect(px, py, geo.size + 0.5, geo.size + 0.5);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        const sx = px + cellHash(x, y, 1) * geo.size * 0.8;
        const sy = py + cellHash(x, y, 2) * geo.size * 0.8;
        ctx.fillRect(sx, sy, 2.2, 2.2);
      }
    }
  }
  ctx.globalAlpha = 1;
}

function wallSegment(ctx, state, geo, x1, y1, x2, y2, explored) {
  const theme = state.config.theme;
  const thick = Math.max(5, geo.size * 0.26);
  ctx.globalAlpha = explored ? 1 : 0.30;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = thick;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1 + thick * 0.22);
  ctx.lineTo(x2, y2 + thick * 0.22);
  ctx.stroke();
  ctx.strokeStyle = theme.wall;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = theme.wallTop;
  ctx.lineWidth = Math.max(2, thick * 0.34);
  ctx.beginPath();
  ctx.moveTo(x1, y1 - thick * 0.24);
  ctx.lineTo(x2, y2 - thick * 0.24);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawWalls(ctx, state, geo) {
  for (let y = 0; y < state.maze.rows; y++) {
    for (let x = 0; x < state.maze.cols; x++) {
      const cell = state.maze.cells[y][x];
      const px = geo.ox + x * geo.size;
      const py = geo.oy + y * geo.size;
      const here = isExplored(state, x, y);
      if (cell.walls.n) {
        wallSegment(ctx, state, geo, px, py, px + geo.size, py,
          here || isExplored(state, x, y - 1));
      }
      if (cell.walls.w) {
        wallSegment(ctx, state, geo, px, py, px, py + geo.size,
          here || isExplored(state, x - 1, y));
      }
      if (x === state.maze.cols - 1 && cell.walls.e) {
        wallSegment(ctx, state, geo, px + geo.size, py, px + geo.size, py + geo.size, here);
      }
      if (y === state.maze.rows - 1 && cell.walls.s) {
        wallSegment(ctx, state, geo, px, py + geo.size, px + geo.size, py + geo.size, here);
      }
    }
  }
}

function drawKeyShape(ctx, cx, cy, scale, color, angle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle || -0.6);
  ctx.strokeStyle = color.main;
  ctx.fillStyle = color.main;
  ctx.lineWidth = 3.4 * scale;
  ctx.beginPath();
  ctx.arc(-6 * scale, 0, 5.2 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1 * scale, 0);
  ctx.lineTo(11 * scale, 0);
  ctx.stroke();
  ctx.fillRect(6.5 * scale, 0, 3 * scale, 6 * scale);
  ctx.fillRect(10 * scale, 0, 3 * scale, 8 * scale);
  ctx.restore();
}

function drawGate(ctx, state, geo, gate) {
  const a = cellCenter(geo, gate.x, gate.y);
  const horizontal = gate.dir === 'E' || gate.dir === 'W';
  const edgeX = a.x + (gate.dir === 'E' ? geo.size / 2 : gate.dir === 'W' ? -geo.size / 2 : 0);
  const edgeY = a.y + (gate.dir === 'S' ? geo.size / 2 : gate.dir === 'N' ? -geo.size / 2 : 0);
  const explored = isExplored(state, gate.x, gate.y);
  ctx.globalAlpha = explored ? 1 : 0.35;
  if (!gate.open) {
    ctx.fillStyle = gate.color.glow;
    ctx.beginPath();
    ctx.arc(edgeX, edgeY, geo.size * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = gate.color.main;
    ctx.lineWidth = Math.max(3, geo.size * 0.1);
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(edgeX + i * geo.size * 0.16, edgeY - geo.size * 0.46);
        ctx.lineTo(edgeX + i * geo.size * 0.16, edgeY + geo.size * 0.46);
      } else {
        ctx.moveTo(edgeX - geo.size * 0.46, edgeY + i * geo.size * 0.16);
        ctx.lineTo(edgeX + geo.size * 0.46, edgeY + i * geo.size * 0.16);
      }
      ctx.stroke();
    }
    ctx.fillStyle = gate.color.dark;
    ctx.beginPath();
    ctx.arc(edgeX, edgeY, geo.size * 0.21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = gate.color.main;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(edgeX, edgeY - geo.size * 0.04, geo.size * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(edgeX - geo.size * 0.03, edgeY, geo.size * 0.06, geo.size * 0.11);
  } else {
    ctx.strokeStyle = gate.color.main;
    ctx.globalAlpha = explored ? 0.5 : 0.2;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    if (horizontal) {
      ctx.moveTo(edgeX, edgeY - geo.size * 0.46);
      ctx.lineTo(edgeX, edgeY + geo.size * 0.46);
    } else {
      ctx.moveTo(edgeX - geo.size * 0.46, edgeY);
      ctx.lineTo(edgeX + geo.size * 0.46, edgeY);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
}

function drawExit(ctx, state, geo) {
  const exit = state.maze.exit;
  const c = cellCenter(geo, exit.x, exit.y);
  const explored = isExplored(state, exit.x, exit.y);
  const pulse = 0.5 + 0.5 * Math.sin(state.time * 2.6);
  ctx.globalAlpha = explored ? 1 : 0.42;
  const glow = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, geo.size * (1.15 + pulse * 0.25));
  glow.addColorStop(0, 'rgba(255,209,102,0.85)');
  glow.addColorStop(0.45, 'rgba(255,176,46,0.34)');
  glow.addColorStop(1, 'rgba(255,176,46,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c.x, c.y, geo.size * 1.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = Math.max(3, geo.size * 0.1);
  ctx.beginPath();
  ctx.arc(c.x, c.y + geo.size * 0.34, geo.size * 0.36, Math.PI, 0);
  ctx.lineTo(c.x + geo.size * 0.36, c.y + geo.size * 0.42);
  ctx.moveTo(c.x - geo.size * 0.36, c.y - geo.size * 0.02);
  ctx.lineTo(c.x - geo.size * 0.36, c.y + geo.size * 0.42);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = 'rgba(255,240,200,' + (0.75 - i * 0.2) + ')';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(c.x, c.y + geo.size * 0.08, geo.size * (0.1 + i * 0.09),
      state.time * (1.4 + i * 0.5), state.time * (1.4 + i * 0.5) + Math.PI * 1.35);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - geo.size * 0.62);
  ctx.lineTo(c.x + geo.size * 0.34, c.y - geo.size * 0.5);
  ctx.lineTo(c.x, c.y - geo.size * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - geo.size * 0.64);
  ctx.lineTo(c.x, c.y - geo.size * 0.3);
  ctx.stroke();
  if (geo.size >= 26) {
    text(ctx, 'EXIT', c.x, c.y + geo.size * 0.62,
      '700 ' + Math.max(10, geo.size * 0.3) + 'px system-ui, sans-serif', '#ffe9a8', 'center');
  }
  ctx.globalAlpha = 1;
}

function drawItems(ctx, state, geo) {
  for (const key of state.maze.keys) {
    if (key.taken || !isExplored(state, key.x, key.y)) continue;
    const c = cellCenter(geo, key.x, key.y);
    const bob = Math.sin(state.time * 3 + key.x) * geo.size * 0.06;
    ctx.fillStyle = key.color.glow;
    ctx.beginPath();
    ctx.arc(c.x, c.y + bob, geo.size * 0.42, 0, Math.PI * 2);
    ctx.fill();
    drawKeyShape(ctx, c.x, c.y + bob, geo.size / 34, key.color, -0.6);
  }
  for (const item of state.maze.items) {
    if (item.taken || !isExplored(state, item.x, item.y)) continue;
    const c = cellCenter(geo, item.x, item.y);
    const bob = Math.sin(state.time * 3.4 + item.x * 1.3 + item.y) * geo.size * 0.05;
    const s = geo.size;
    if (item.kind === 'shard') {
      ctx.fillStyle = 'rgba(125,243,255,0.28)';
      ctx.beginPath();
      ctx.arc(c.x, c.y + bob, s * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7df3ff';
      ctx.beginPath();
      ctx.moveTo(c.x, c.y + bob - s * 0.24);
      ctx.lineTo(c.x + s * 0.15, c.y + bob);
      ctx.lineTo(c.x, c.y + bob + s * 0.24);
      ctx.lineTo(c.x - s * 0.15, c.y + bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e8fdff';
      ctx.beginPath();
      ctx.arc(c.x, c.y + bob, s * 0.05, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.kind === 'hourglass') {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(c.x - s * 0.16, c.y + bob - s * 0.24);
      ctx.lineTo(c.x + s * 0.16, c.y + bob - s * 0.24);
      ctx.lineTo(c.x - s * 0.16, c.y + bob + s * 0.24);
      ctx.lineTo(c.x + s * 0.16, c.y + bob + s * 0.24);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(c.x, c.y + bob + s * 0.13, s * 0.07, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.kind === 'oil') {
      ctx.fillStyle = '#ffb02e';
      roundRect(ctx, c.x - s * 0.13, c.y + bob - s * 0.1, s * 0.26, s * 0.34, s * 0.08);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(c.x - s * 0.05, c.y + bob - s * 0.24, s * 0.1, s * 0.14);
    } else if (item.kind === 'heart') {
      ctx.fillStyle = '#ff7d9c';
      ctx.beginPath();
      ctx.moveTo(c.x, c.y + bob + s * 0.24);
      ctx.bezierCurveTo(c.x - s * 0.34, c.y + bob - s * 0.02, c.x - s * 0.18, c.y + bob - s * 0.3, c.x, c.y + bob - s * 0.12);
      ctx.bezierCurveTo(c.x + s * 0.18, c.y + bob - s * 0.3, c.x + s * 0.34, c.y + bob - s * 0.02, c.x, c.y + bob + s * 0.24);
      ctx.fill();
    }
  }
}

function drawHint(ctx, state, geo) {
  if (!state.hintPath || state.time > state.hintUntil) return;
  const fade = Math.min(1, (state.hintUntil - state.time) / 0.8);
  state.hintPath.forEach((cell, i) => {
    if (i === 0) return;
    const c = cellCenter(geo, cell.x, cell.y);
    ctx.fillStyle = 'rgba(183,139,255,' + (0.75 * fade).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(3, geo.size * 0.11), 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawPlayer(ctx, state, geo) {
  const pos = playerPos(state);
  const c = cellCenter(geo, pos.x, pos.y);
  const s = geo.size;
  const bob = state.player.moving ? Math.abs(Math.sin(state.time * 13)) * s * 0.07 : Math.sin(state.time * 2.4) * s * 0.03;
  const blink = state.time < state.invulnerableUntil && Math.floor(state.time * 10) % 2 === 0;
  ctx.globalAlpha = blink ? 0.45 : 1;
  const glow = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, s * 1.5);
  glow.addColorStop(0, 'rgba(255,205,110,0.55)');
  glow.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c.x, c.y, s * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + s * 0.38, s * 0.3, s * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  const face = state.player.face;
  // Scarf trailing behind the direction of travel.
  ctx.strokeStyle = '#ff8a5c';
  ctx.lineWidth = Math.max(3, s * 0.13);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(c.x - face * s * 0.1, c.y - s * 0.12 - bob);
  ctx.quadraticCurveTo(
    c.x - face * s * 0.42, c.y - s * 0.2 - bob + Math.sin(state.time * 7) * s * 0.06,
    c.x - face * s * 0.52, c.y + s * 0.02 - bob,
  );
  ctx.stroke();
  // Cloak.
  ctx.fillStyle = '#2ec4b6';
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - s * 0.44 - bob);
  ctx.quadraticCurveTo(c.x + s * 0.34, c.y - s * 0.3 - bob, c.x + s * 0.3, c.y + s * 0.36 - bob);
  ctx.quadraticCurveTo(c.x, c.y + s * 0.46 - bob, c.x - s * 0.3, c.y + s * 0.36 - bob);
  ctx.quadraticCurveTo(c.x - s * 0.34, c.y - s * 0.3 - bob, c.x, c.y - s * 0.44 - bob);
  ctx.fill();
  ctx.fillStyle = '#25a99b';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + s * 0.18 - bob, s * 0.24, s * 0.2, 0, 0, Math.PI);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#ffe3c2';
  ctx.beginPath();
  ctx.arc(c.x + face * s * 0.04, c.y - s * 0.2 - bob, s * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1b7f74';
  ctx.lineWidth = Math.max(3, s * 0.11);
  ctx.beginPath();
  ctx.arc(c.x, c.y - s * 0.2 - bob, s * 0.25, Math.PI * 0.95, Math.PI * 2.05);
  ctx.stroke();
  ctx.fillStyle = '#263238';
  ctx.beginPath();
  ctx.arc(c.x + face * s * 0.1, c.y - s * 0.2 - bob, Math.max(1.8, s * 0.045), 0, Math.PI * 2);
  ctx.arc(c.x - face * s * 0.05, c.y - s * 0.2 - bob, Math.max(1.8, s * 0.045), 0, Math.PI * 2);
  ctx.fill();
  // Lantern in hand.
  const lx = c.x + face * s * 0.38;
  const ly = c.y + s * 0.08 - bob + Math.sin(state.time * 6) * s * 0.03;
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(c.x + face * s * 0.2, c.y - s * 0.02 - bob);
  ctx.lineTo(lx, ly - s * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ffcf6e';
  roundRect(ctx, lx - s * 0.11, ly - s * 0.13, s * 0.22, s * 0.28, s * 0.05);
  ctx.fill();
  ctx.strokeStyle = '#8a5a2b';
  ctx.stroke();
  ctx.fillStyle = '#fff7dd';
  ctx.beginPath();
  ctx.arc(lx, ly, s * 0.055, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawSentry(ctx, state, geo, sentry) {
  const pos = sentryPos(sentry);
  if (!isExplored(state, Math.round(pos.x), Math.round(pos.y))) return;
  const c = cellCenter(geo, pos.x, pos.y);
  const s = geo.size;
  const bob = Math.sin(state.time * 5 + sentry.phase) * s * 0.04;
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + s * 0.4, s * 0.32, s * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = sentry.alert ? '#8e2447' : '#5d2a52';
  roundRect(ctx, c.x - s * 0.32, c.y - s * 0.34 + bob, s * 0.64, s * 0.72, s * 0.16);
  ctx.fill();
  ctx.strokeStyle = sentry.alert ? '#ff5d8f' : '#a34a86';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // Horns.
  ctx.fillStyle = '#e8dcc8';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(c.x + side * s * 0.24, c.y - s * 0.3 + bob);
    ctx.lineTo(c.x + side * s * 0.44, c.y - s * 0.52 + bob);
    ctx.lineTo(c.x + side * s * 0.12, c.y - s * 0.38 + bob);
    ctx.closePath();
    ctx.fill();
  }
  // The one watching eye.
  const posP = playerPos(state);
  const lookX = Math.max(-1, Math.min(1, posP.x - pos.x)) * s * 0.07;
  const lookY = Math.max(-1, Math.min(1, posP.y - pos.y)) * s * 0.05;
  ctx.fillStyle = '#fff3f6';
  ctx.beginPath();
  ctx.arc(c.x, c.y - s * 0.08 + bob, s * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = sentry.alert ? '#ff2e63' : '#c44a86';
  ctx.beginPath();
  ctx.arc(c.x + lookX, c.y - s * 0.08 + bob + lookY, s * 0.085, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b0a18';
  ctx.beginPath();
  ctx.arc(c.x + lookX, c.y - s * 0.08 + bob + lookY, s * 0.04, 0, Math.PI * 2);
  ctx.fill();
  // Grille mouth.
  ctx.strokeStyle = 'rgba(255,214,230,0.8)';
  ctx.lineWidth = 2;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(c.x + i * s * 0.11, c.y + s * 0.16 + bob);
    ctx.lineTo(c.x + i * s * 0.11, c.y + s * 0.28 + bob);
    ctx.stroke();
  }
  if (sentry.alert) {
    text(ctx, '!', c.x, c.y - s * 0.62 + bob,
      '800 ' + Math.max(14, s * 0.42) + 'px system-ui, sans-serif', '#ff5d8f', 'center');
  }
}

function drawParticles(ctx, state, geo) {
  for (const particle of state.particles) {
    const c = cellCenter(geo, particle.x, particle.y);
    const alpha = 1 - particle.life / particle.maxLife;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(1.6, particle.size * geo.size), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const floaterItem of state.floaters) {
    const c = cellCenter(geo, floaterItem.x, floaterItem.y);
    ctx.globalAlpha = Math.max(0, 1 - floaterItem.life / 1.25);
    text(ctx, floaterItem.text, c.x, c.y - floaterItem.life * 34,
      '800 17px system-ui, sans-serif', floaterItem.color, 'center');
  }
  ctx.globalAlpha = 1;
}

function drawMaze(ctx, state, geo) {
  ctx.save();
  roundRect(ctx, MAZE_RECT.x - 8, MAZE_RECT.y - 8, MAZE_RECT.w + 16, MAZE_RECT.h + 16, 18);
  ctx.fillStyle = 'rgba(8,14,24,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,197,116,0.35)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.clip();
  drawFloors(ctx, state, geo);
  drawHint(ctx, state, geo);
  drawExit(ctx, state, geo);
  drawItems(ctx, state, geo);
  drawWalls(ctx, state, geo);
  for (const gate of state.maze.gates) drawGate(ctx, state, geo, gate);
  if (state.waypoint) {
    const c = cellCenter(geo, state.waypoint.x, state.waypoint.y);
    ctx.strokeStyle = '#7df3ff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(c.x, c.y, geo.size * (0.3 + 0.08 * Math.sin(state.time * 5)), 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const sentry of state.sentries) drawSentry(ctx, state, geo, sentry);
  drawPlayer(ctx, state, geo);
  drawParticles(ctx, state, geo);
  // Lantern falloff: the far corners of the depth stay in the dark.
  if (state.screen !== 'title') {
    const pos = playerPos(state);
    const c = cellCenter(geo, pos.x, pos.y);
    const radius = visionRadius(state) * geo.size * 1.55;
    const shade = ctx.createRadialGradient(c.x, c.y, radius * 0.42, c.x, c.y, radius);
    shade.addColorStop(0, 'rgba(2,4,10,0)');
    shade.addColorStop(1, 'rgba(2,4,10,0.52)');
    ctx.fillStyle = shade;
    ctx.fillRect(MAZE_RECT.x - 8, MAZE_RECT.y - 8, MAZE_RECT.w + 16, MAZE_RECT.h + 16);
  }
  ctx.restore();
}

export { roundRect, text, drawKeyShape, drawMaze, drawBackdrop, isExplored };

