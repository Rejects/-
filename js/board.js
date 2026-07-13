// 棋盘数据：15×15 网格，十字形主环路 + 4 色归航道 + 4 色机库 + 跳跃/飞行格。
// 坐标统一用 { r, c }（r=行 0..14 自上而下，c=列 0..14 自左而右）。
// 主环路 PATH 为 56 格的正交闭环（相邻格均上下左右相邻），按顺时针排列。

export const GRID = 15;
export const COLORS = ['red', 'green', 'yellow', 'blue'];

export const COLOR_NAME = {
  red: '红',
  green: '绿',
  yellow: '黄',
  blue: '蓝',
};

// 主环路 56 格
export const PATH = [
  { r: 6, c: 0 }, { r: 6, c: 1 }, { r: 6, c: 2 }, { r: 6, c: 3 }, { r: 6, c: 4 }, { r: 6, c: 5 }, // 0..5
  { r: 5, c: 5 }, { r: 5, c: 6 }, { r: 4, c: 6 }, { r: 3, c: 6 }, { r: 2, c: 6 }, { r: 1, c: 6 }, { r: 0, c: 6 }, // 6..12
  { r: 0, c: 7 }, { r: 0, c: 8 }, // 13..14
  { r: 1, c: 8 }, { r: 2, c: 8 }, { r: 3, c: 8 }, { r: 4, c: 8 }, { r: 5, c: 8 }, { r: 5, c: 9 }, // 15..20
  { r: 6, c: 9 }, { r: 6, c: 10 }, { r: 6, c: 11 }, { r: 6, c: 12 }, { r: 6, c: 13 }, { r: 6, c: 14 }, // 21..26
  { r: 7, c: 14 }, { r: 8, c: 14 }, // 27..28
  { r: 8, c: 13 }, { r: 8, c: 12 }, { r: 8, c: 11 }, { r: 8, c: 10 }, { r: 8, c: 9 }, { r: 9, c: 9 }, // 29..34
  { r: 9, c: 8 }, { r: 10, c: 8 }, { r: 11, c: 8 }, { r: 12, c: 8 }, { r: 13, c: 8 }, { r: 14, c: 8 }, // 35..40
  { r: 14, c: 7 }, { r: 14, c: 6 }, // 41..42
  { r: 13, c: 6 }, { r: 12, c: 6 }, { r: 11, c: 6 }, { r: 10, c: 6 }, { r: 9, c: 6 }, { r: 9, c: 5 }, // 43..48
  { r: 8, c: 5 }, { r: 8, c: 4 }, { r: 8, c: 3 }, { r: 8, c: 2 }, { r: 8, c: 1 }, { r: 8, c: 0 }, // 49..54
  { r: 7, c: 0 }, // 55
];

// 各色起点（起飞落点）在 PATH 中的索引
export const START_INDEX = { red: 1, green: 15, yellow: 29, blue: 43 };

// 各色归航入口：走完一圈后，在此格的下一步转入归航道（即归航前最后一格环路格）
export const HOME_ENTRY = { red: 55, green: 13, yellow: 27, blue: 41 };

// 各色归航道 5 格（末格为终点，进入中心）
export const HOME_PATH = {
  red:    [ { r: 7, c: 1 }, { r: 7, c: 2 }, { r: 7, c: 3 }, { r: 7, c: 4 }, { r: 7, c: 5 } ],
  green:  [ { r: 1, c: 7 }, { r: 2, c: 7 }, { r: 3, c: 7 }, { r: 4, c: 7 }, { r: 5, c: 7 } ],
  yellow: [ { r: 7, c: 13 }, { r: 7, c: 12 }, { r: 7, c: 11 }, { r: 7, c: 10 }, { r: 7, c: 9 } ],
  blue:   [ { r: 13, c: 7 }, { r: 12, c: 7 }, { r: 11, c: 7 }, { r: 10, c: 7 }, { r: 9, c: 7 } ],
};

// 各色机库 4 个停机位
export const HANGAR = {
  red:    [ { r: 1, c: 1 }, { r: 1, c: 4 }, { r: 4, c: 1 }, { r: 4, c: 4 } ],
  green:  [ { r: 1, c: 10 }, { r: 1, c: 13 }, { r: 4, c: 10 }, { r: 4, c: 13 } ],
  yellow: [ { r: 10, c: 10 }, { r: 10, c: 13 }, { r: 13, c: 10 }, { r: 13, c: 13 } ],
  blue:   [ { r: 10, c: 1 }, { r: 10, c: 4 }, { r: 13, c: 1 }, { r: 13, c: 4 } ],
};

// 落己方同色格 → 前进 4（跳跃）
export const JUMP_CELLS = { red: [1], green: [15], yellow: [29], blue: [43] };
// 落飞行格（己方同色，带飞机标） → 前进 12（飞行捷径）
export const FLY_CELLS = { red: [5], green: [19], yellow: [33], blue: [47] };
// 起点格为安全格，不发生撞子
export const SAFE_CELLS = new Set([1, 15, 29, 43]);

// 给某色生成线性跑道：0..53 为从起点起沿环路走 54 格（含起点、止于归航入口），
// 54..58 为归航道 5 格（58 = 终点）。共 59 格。
export function buildLinear(color) {
  const start = START_INDEX[color];
  const cells = [];
  for (let k = 0; k < 54; k++) cells.push(PATH[(start + k) % PATH.length]);
  for (const h of HOME_PATH[color]) cells.push(h);
  return cells; // length 59
}

export const LINEAR = {};
for (const color of COLORS) LINEAR[color] = buildLinear(color);

// 终点 progress
export const FINISH = 58;
