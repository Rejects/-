// Canvas 棋盘渲染
import { PATH, HOME_PATH, HANGAR, COLORS, GRID, START_INDEX, JUMP_CELLS, FLY_CELLS, SAFE_CELLS, LINEAR } from './board.js';

const CELL = 38;               // 每格像素
const PAD = 30;                 // 边距
const COL = {                   // 颜色
  red:   { fill: '#E53935', dark: '#B71C1C', bg: '#FFEBEE' },
  green: { fill: '#43A047', dark: '#1B5E20', bg: '#E8F5E9' },
  yellow:{ fill: '#FDD835', dark: '#F57F17', bg: '#FFFDE7' },
  blue:  { fill: '#1E88E5', dark: '#0D47A1', bg: '#E3F2FD' },
};
const BG = '#16213e';
const PATH_COLOR = '#2a2a4e';
const PATH_STROKE = '#3a3a5c';

export function renderBoard(canvas, state) {
  const ctx = canvas.getContext('2d');
  const W = GRID * CELL + PAD * 2;
  const H = GRID * CELL + PAD * 2;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.scale(dpr, dpr);

  ctx.clearRect(0, 0, W, H);
  ctx.translate(PAD, PAD);

  // 背景
  ctx.fillStyle = BG;
  ctx.fillRect(-PAD, -PAD, W, H);

  // 网格底色
  for (let r = 0; r < GRID; r++) {
    for (let c = 0; c < GRID; c++) {
      const x = c * CELL, y = r * CELL;
      ctx.fillStyle = (r >= 6 && r <= 8 && c >= 6 && c <= 8) ? '#1a1a3e' : '#101030';
      ctx.fillRect(x, y, CELL, CELL);
      ctx.strokeStyle = '#1a1a30';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, CELL, CELL);
    }
  }

  // 各色区域底色
  drawYardBg(ctx, 0, 0, 6, 6, COL.red.bg);       // 红（左上）
  drawYardBg(ctx, 0, 9, 6, 6, COL.green.bg);     // 绿（右上）
  drawYardBg(ctx, 9, 9, 6, 6, COL.yellow.bg);    // 黄（右下）
  drawYardBg(ctx, 9, 0, 6, 6, COL.blue.bg);      // 蓝（左下）

  // 归航道
  for (const color of COLORS) {
    const home = HOME_PATH[color];
    for (let i = 0; i < home.length; i++) {
      const { r, c } = home[i];
      const x = c * CELL, y = r * CELL;
      const isLast = i === home.length - 1;
      ctx.fillStyle = isLast ? '#e94560' : COL[color].fill;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);
      ctx.globalAlpha = 1;
      // 终点三角标
      if (isLast) {
        ctx.fillStyle = '#e94560';
        ctx.beginPath();
        ctx.moveTo(x + CELL / 2, y + 4);
        ctx.lineTo(x + CELL - 4, y + CELL - 4);
        ctx.lineTo(x + 4, y + CELL - 4);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // 机库
  for (const color of COLORS) {
    const hangar = HANGAR[color];
    for (let i = 0; i < hangar.length; i++) {
      const { r, c } = hangar[i];
      const x = c * CELL, y = r * CELL;
      ctx.fillStyle = COL[color].fill;
      ctx.globalAlpha = 0.2;
      ctx.fillRect(x + 4, y + 4, CELL - 8, CELL - 8);
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = COL[color].fill;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 4, y + 4, CELL - 8, CELL - 8);
      ctx.globalAlpha = 1;
    }
  }

  // 主环路格
  for (let i = 0; i < PATH.length; i++) {
    const { r, c } = PATH[i];
    const x = c * CELL, y = r * CELL;
    ctx.fillStyle = PATH_COLOR;
    ctx.beginPath();
    ctx.arc(x + CELL / 2, y + CELL / 2, CELL * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PATH_STROKE;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 安全格（起点）高亮
    if (SAFE_CELLS.has(i)) {
      ctx.strokeStyle = '#e94560';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // 跳跃标志
    for (const color of COLORS) {
      if (JUMP_CELLS[color].includes(i)) {
        ctx.fillStyle = COL[color].fill;
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        ctx.arc(x + CELL / 2, y + CELL / 2, CELL * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        break;
      }
    }

    // 飞行标志
    for (const color of COLORS) {
      if (FLY_CELLS[color].includes(i)) {
        ctx.fillStyle = COL[color].fill;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.arc(x + CELL / 2, y + CELL / 2, CELL * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        drawFlyIcon(ctx, x + CELL / 2, y + CELL / 2, CELL * 0.25);
        break;
      }
    }
  }

  // 飞机
  if (state) drawPlanes(ctx, state);

  ctx.translate(-PAD, -PAD);
}

function drawYardBg(ctx, r0, c0, rLen, cLen, color) {
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.08;
  ctx.fillRect(c0 * CELL, r0 * CELL, cLen * CELL, rLen * CELL);
  ctx.globalAlpha = 1;
}

function drawFlyIcon(ctx, cx, cy, size) {
  ctx.fillStyle = '#fff';
  ctx.font = `${size * 1.2}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✈', cx, cy);
}

function drawPlanes(ctx, state) {
  const { planes } = state;
  for (const color of COLORS) {
    if (!planes[color]) continue;
    for (const p of planes[color]) {
      const pos = getPlaneRenderPos(p, color);
      if (!pos) continue;
      const { r, c, count } = pos;
      const x = c * CELL + CELL / 2;
      const y = r * CELL + CELL / 2;
      const radius = count > 1 ? CELL * 0.14 : CELL * 0.2;
      const offset = count > 1 ? 3 : 0;
      for (let i = 0; i < (count > 1 ? 2 : 1); i++) {
        const ox = i === 0 ? -offset : offset;
        const oy = i === 1 ? -offset : offset;
        drawPlaneToken(ctx, x + ox, y + oy, radius, color, p.id);
      }
    }
  }
}

function drawPlaneToken(ctx, x, y, radius, color, id) {
  // 机身（圆）
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = COL[color] ? COL[color].fill : '#888';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // 编号
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${radius * 1.0}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(id + 1, x, y + 0.5);
}

// 获取飞机渲染坐标（含同级合并）
function getPlaneRenderPos(plane, color) {
  if (plane.state === 'hangar') {
    const spots = HANGAR[color];
    if (!spots || plane.id >= spots.length) return null;
    return { r: spots[plane.id].r, c: spots[plane.id].c, count: 1 };
  }
  if (plane.state === 'done') return null; // 不显示已完成的飞机（到终点不显示了，或者显示在中心）
  if (plane.state === 'track') {
    const { r, c } = LINEAR[color][plane.progress];
    return { r, c, count: 1 };
  }
  return null;
}