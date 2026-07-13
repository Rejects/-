// 规则引擎：纯函数，不依赖 DOM。所有状态变换返回新状态，不修改入参。
import { START_INDEX, PATH, HOME_ENTRY, JUMP_CELLS, FLY_CELLS, SAFE_CELLS, LINEAR, FINISH } from './board.js';

// ─── 状态创建 ───────────────────────────────────────────────────────────────

export function createInitialState(players) {
  // players: [{color, name}, ...]
  const planes = {};
  for (const { color } of players) {
    planes[color] = [];
    for (let i = 0; i < 4; i++) {
      planes[color].push({ color, id: i, state: 'hangar', progress: -1 });
    }
  }
  return {
    players,
    planes,
    phase: 'playing',     // 'playing' | 'finished'
    // 当前回合
    currentPlayer: players[0].color,
    dice: 0,
    diceRolled: false,
    sixStreak: 0,          // 连掷 6 计数
    movablePlanes: null,   // 当前可移动的飞机 id 列表，null 表示尚未掷骰
    winner: null,
    // 动画事件日志（用于前端播放）
    events: [],
  };
}

// ─── 辅助函数 ───────────────────────────────────────────────────────────────

function cloneState(s) {
  return JSON.parse(JSON.stringify(s));
}

// 某色所有飞机是否全部到达终点
function allHome(color, planes) {
  return planes[color].every(p => p.state === 'done');
}

// 某色在环路上的对手飞机（同格检测用，不含 home/done 和 hangar）
function opponentsOnLoop(color, planes, loopIndex) {
  const result = [];
  for (const other of Object.keys(planes)) {
    if (other === color) continue;
    for (const p of planes[other]) {
      if (p.state !== 'track') continue;
      const pi = planeLoopIndex(p, other);
      if (pi === loopIndex) result.push(p);
    }
  }
  return result;
}

// 将 progress 转为环路索引（仅对 'track' 且 progress ≤ 53 有效）
export function planeLoopIndex(plane, color) {
  if (plane.state !== 'track' || plane.progress > 53) return null;
  return (START_INDEX[color] + plane.progress) % PATH.length;
}

// 某色地上是否还有可移动的飞机（不判断 dice）
function anyMovable(color, planes, dice) {
  const list = getMovablePlanes(color, planes, dice);
  return list.length > 0;
}

// ─── 获取可移动飞机 ─────────────────────────────────────────────────────────

export function getMovablePlanes(color, planes, dice) {
  const list = [];
  for (const p of planes[color]) {
    if (p.state === 'done') continue;
    if (p.state === 'hangar') {
      if (dice === 6) list.push(p.id);
      continue;
    }
    // state === 'track'
    const np = p.progress + dice;
    if (np <= FINISH) list.push(p.id);
    // 注：归航中精确定位到终点才允许，否则不可选
  }
  return list;
}

// ─── 掷骰 ───────────────────────────────────────────────────────────────────

export function rollDice(state) {
  const s = cloneState(state);
  s.dice = Math.floor(Math.random() * 6) + 1;
  s.diceRolled = true;
  s.movablePlanes = getMovablePlanes(s.currentPlayer, s.planes, s.dice);
  s.events = [{ type: 'roll', color: s.currentPlayer, dice: s.dice }];
  return s;
}

// ─── 移动飞机 ───────────────────────────────────────────────────────────────

export function applyMove(state, color, planeId) {
  const s = cloneState(state);
  const dice = s.dice;
  const plane = s.planes[color].find(p => p.id === planeId);
  if (!plane) return s;

  s.events = [];

  if (plane.state === 'hangar') {
    // 起飞：移到 progress 0（起点格）
    plane.state = 'track';
    plane.progress = 0;
    s.events.push({ type: 'launch', color, planeId });
    // 起点格触发跳跃和飞行链
    const result = resolveSpecial(color, plane.progress);
    if (result !== plane.progress) {
      plane.progress = result;
      s.events.push({ type: 'jump_or_fly', color, planeId, progress: plane.progress });
    }
  } else {
    // 前进
    const np = plane.progress + dice;
    plane.progress = np;
    s.events.push({ type: 'move', color, planeId, progress: plane.progress });
    // 落地检查特殊格
    const result = resolveSpecial(color, plane.progress);
    if (result !== plane.progress) {
      plane.progress = result;
      s.events.push({ type: 'jump_or_fly', color, planeId, progress: plane.progress });
    }
  }

  // 检查是否到达终点
  if (plane.progress === FINISH) {
    plane.state = 'done';
    plane.progress = FINISH;
    s.events.push({ type: 'finish', color, planeId });
  }

  // 撞子（仅环路上）
  if (plane.state === 'track' && plane.progress <= 53) {
    const li = planeLoopIndex(plane, color);
    if (li !== null && !SAFE_CELLS.has(li)) {
      const victims = opponentsOnLoop(color, s.planes, li);
      for (const v of victims) {
        v.state = 'hangar';
        v.progress = -1;
        s.events.push({ type: 'capture', color, victimColor: v.color, victimId: v.id });
      }
    }
  }

  // 回合推进
  advanceTurn(s, color, dice);
  return s;
}

// ─── 特殊格解析 ─────────────────────────────────────────────────────────────

function resolveSpecial(color, progress) {
  let p = progress;
  let guard = 0;
  while (p <= 53 && guard++ < 10) {
    const li = (START_INDEX[color] + p) % PATH.length;
    if (FLY_CELLS[color].includes(li)) {
      p += 12;
      continue;
    }
    if (JUMP_CELLS[color].includes(li)) {
      p += 4;
      continue;
    }
    break;
  }
  if (p > FINISH) p = FINISH;
  return p;
}

// ─── 回合推进 ───────────────────────────────────────────────────────────────

function advanceTurn(s, color, dice) {
  if (dice === 6) {
    s.sixStreak++;
    // 三连六惩罚：刚移动的飞机回机库
    if (s.sixStreak >= 3) {
      const lastEvent = s.events.find(e => e.type === 'launch' || e.type === 'move' || e.type === 'jump_or_fly');
      if (lastEvent) {
        const plane = s.planes[color].find(p => p.id === lastEvent.planeId);
        if (plane && plane.state !== 'done') {
          plane.state = 'hangar';
          plane.progress = -1;
          s.events.push({ type: 'penalty_back', color, planeId: lastEvent.planeId });
        }
      }
      s.sixStreak = 0;
      // 三连六后切换到下家
      nextPlayer(s);
    }
    // 否则继续掷骰（不换玩家）
    s.diceRolled = false;
    s.dice = 0;
    s.movablePlanes = null;
    return;
  }

  // 非 6，换下家
  s.sixStreak = 0;
  nextPlayer(s);
}

// 跳过当前玩家回合（无可移动飞机时自动调用）
export function skipTurn(state) {
  const s = cloneState(state);
  s.sixStreak = 0;
  nextPlayer(s);
  s.events = s.events || [];
  return s;
}

function nextPlayer(s) {
  // 跳过已完成的玩家
  const active = s.players.filter(p => !allHome(p.color, s.planes));
  if (active.length === 0) {
    s.phase = 'finished';
    return;
  }
  // 无活跃玩家则结束
  const curIdx = active.findIndex(p => p.color === s.currentPlayer);
  const nextIdx = (curIdx + 1) % active.length;
  s.currentPlayer = active[nextIdx].color;
  s.diceRolled = false;
  s.dice = 0;
  s.movablePlanes = null;
  s.events.push({ type: 'turn', color: s.currentPlayer });
}

// 检查胜负
export function checkWin(state) {
  for (const { color } of state.players) {
    if (allHome(color, state.planes)) return color;
  }
  return null;
}