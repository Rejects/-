// 主入口：串联网络、规则、渲染、UI
import { createHost, joinGame } from './net.js';
import {
  createInitialState, rollDice, applyMove, getMovablePlanes, checkWin, skipTurn
} from './rules.js';
import { renderBoard } from './board.render.js';
import { COLORS, COLOR_NAME } from './board.js';

// ─── DOM ────────────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const lobby = $('lobby');
const gameView = $('game');
const roomCodeEl = $('room-code');
const playerList = $('player-list');
const playerCount = $('player-count');
const btnCreate = $('btn-create');
const btnJoin = $('btn-join');
const btnStart = $('btn-start');
const btnRoll = $('btn-roll');
const roomInput = $('room-input');
const nameInput = $('name-input');
const lobbyWaiting = $('lobby-waiting');
const lobbyActions = $('lobby-actions');
const lobbyError = $('lobby-error');
const turnInfo = $('turn-info');
const diceDisplay = $('dice-display');
const gamePlayers = $('game-players');
const planeSelect = $('plane-select');
const planeButtons = $('plane-buttons');
const gameEvents = $('game-events');
const canvas = $('board');

// ─── 状态 ────────────────────────────────────────────────────────────────────
let netHost = null;     // 房主 net 对象
let netGuest = null;    // 客人 net 对象
let gameState = null;   // 当前对局状态（主机=权威，客机=镜像）
let myColor = null;     // 我的颜色
let isHost = false;     // 我是不是房主
let playerName = '';    // 我的昵称
let allPlayers = [];    // [{color, name}, ...]
let rollDisabled = false;

// ─── 颜色映射 ────────────────────────────────────────────────────────────────
const COLOR_HEX = { red:'#E53935', green:'#43A047', yellow:'#FDD835', blue:'#1E88E5' };

// ─── 大厅 ────────────────────────────────────────────────────────────────────
btnCreate.addEventListener('click', () => {
  playerName = nameInput.value.trim() || '房主';
  isHost = true;
  myColor = 'red';
  netHost = createHost(eventHandler);
});

btnJoin.addEventListener('click', () => {
  const code = roomInput.value.trim().toUpperCase();
  const name = nameInput.value.trim() || '玩家';
  if (!code) { showError('请输入房间号'); return; }
  playerName = name;
  netGuest = joinGame(code, name, eventHandler);
});

btnStart.addEventListener('click', () => {
  if (netHost && allPlayers.length >= 2) {
    gameState = createInitialState(allPlayers);
    gameState.currentPlayer = allPlayers[0].color;
    netHost.broadcast('game_start', { state: gameState });
    switchToGame();
    updateGameUI();
  }
});

function eventHandler(event) {
  switch (event.type) {
    case 'room_created':
      lobbyActions.classList.add('hidden');
      lobbyWaiting.classList.remove('hidden');
      roomCodeEl.textContent = event.code;
      allPlayers = [{ color:'red', name: playerName }];
      updatePlayerList();
      break;

    case 'player_joined':
      // 仅房主收到
      allPlayers = netHost.getPlayers();
      updatePlayerList();
      if (allPlayers.length >= 2) btnStart.classList.remove('hidden');
      break;

    case 'player_list':
      // 客人收到
      allPlayers = event.players;
      updatePlayerList();
      break;

    case 'assigned':
      myColor = event.color;
      // 客人显示等待区
      lobbyActions.classList.add('hidden');
      showGuestWaiting(event.color);
      break;

    case 'game_start':
      gameState = event.state;
      switchToGame();
      updateGameUI();
      break;

    case 'state_update':
      gameState = event.state;
      updateGameUI();
      break;

    case 'game_over':
      gameState = gameState || {};
      gameState.phase = 'finished';
      gameState.winner = event.winner;
      updateGameUI();
      break;

    case 'remote_roll':
      handleRemoteRoll(event.color);
      break;

    case 'remote_move':
      handleRemoteMove(event.color, event.planeId);
      break;

    case 'error':
      showError(event.message);
      break;
  }
}

// ─── 切换到对局 ──────────────────────────────────────────────────────────────
function switchToGame() {
  lobby.classList.add('hidden');
  gameView.classList.remove('hidden');
}

// ─── 账号列表 ────────────────────────────────────────────────────────────────
function updatePlayerList() {
  playerList.innerHTML = '';
  playerCount.textContent = allPlayers.length;
  for (const p of allPlayers) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="color-dot" style="background:${COLOR_HEX[p.color] || '#555'}"></span>${p.name}`;
    playerList.appendChild(li);
  }
}

function showGuestWaiting(color) {
  lobbyWaiting.classList.remove('hidden');
  roomCodeEl.textContent = '已加入（' + (COLOR_NAME[color] || color) + '方）';
  document.querySelector('.room-hint').textContent = '等待房主开始游戏...';
  btnStart.classList.add('hidden');
}

// ─── 游戏 UI ─────────────────────────────────────────────────────────────────
function updateGameUI() {
  if (!gameState) return;

  // 画棋盘
  renderBoard(canvas, gameState);

  // 玩家信息
  renderPlayers();

  // 回合信息
  if (gameState.phase === 'finished') {
    const winner = allPlayers.find(p => p.color === gameState.winner);
    turnInfo.textContent = `🎉 ${winner ? winner.name : gameState.winner} 获胜！`;
    turnInfo.style.background = '#e94560';
    btnRoll.classList.add('hidden');
    diceDisplay.classList.add('hidden');
    planeSelect.classList.add('hidden');
    return;
  }

  const current = allPlayers.find(p => p.color === gameState.currentPlayer);
  if (!current) return;

  const isMyTurn = gameState.currentPlayer === myColor;
  turnInfo.textContent = `当前：${current.name}（${COLOR_NAME[current.color] || current.color}）`;
  turnInfo.style.background = '';

  // 骰子按钮
  if (isMyTurn) {
    if (!gameState.diceRolled) {
      // 等待掷骰
      btnRoll.classList.remove('hidden');
      diceDisplay.classList.add('hidden');
      planeSelect.classList.add('hidden');
      rollDisabled = false;
    } else {
      btnRoll.classList.add('hidden');
      // 显示骰子
      showDice(gameState.dice);
      // 显示可选择飞机
      showPlaneSelection();
    }
  } else {
    btnRoll.classList.add('hidden');
    planeSelect.classList.add('hidden');
    if (gameState.diceRolled) showDice(gameState.dice);
    else diceDisplay.classList.add('hidden');
  }

  // 事件日志
  renderEvents();
}

function showDice(dice) {
  const faces = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  diceDisplay.textContent = faces[dice] || dice;
  diceDisplay.classList.remove('hidden');
}

function showPlaneSelection() {
  const movable = gameState.movablePlanes;
  if (!movable || movable.length === 0) {
    // 无可移动飞机，自动过
    planeSelect.classList.add('hidden');
    return;
  }
  planeSelect.classList.remove('hidden');
  planeButtons.innerHTML = '';
  for (const id of movable) {
    const btn = document.createElement('button');
    btn.className = 'btn small';
    btn.textContent = `飞机 ${id + 1}`;
    btn.addEventListener('click', () => {
      if (isHost) {
        if (rollDisabled) return;
        rollDisabled = true;
        gameState = applyMove(gameState, myColor, id);
        netHost.broadcast('state_update', { state: gameState });
        updateGameUI();
        checkGameOver();
      } else {
        netGuest.send('move_plane', { planeId: id });
        planeSelect.classList.add('hidden');
      }
    });
    planeButtons.appendChild(btn);
  }
}

function renderPlayers() {
  gamePlayers.innerHTML = '';
  for (const p of allPlayers) {
    const div = document.createElement('div');
    div.className = 'game-player' + (p.color === gameState.currentPlayer ? ' active' : '');
    const doneCount = gameState.planes && gameState.planes[p.color]
      ? gameState.planes[p.color].filter(pl => pl.state === 'done').length : 0;
    div.innerHTML = `
      <span class="color-dot" style="background:${COLOR_HEX[p.color]}"></span>
      ${p.name}
      <span style="margin-left:auto;font-size:12px;color:#888;">${doneCount}/4</span>
    `;
    if (gameState.phase === 'finished' && gameState.winner === p.color) {
      div.querySelector('span:last-child').innerHTML += ' <span class="medal">🥇</span>';
    }
    gamePlayers.appendChild(div);
  }
}

function renderEvents() {
  if (!gameState.events || gameState.events.length === 0) return;
  gameEvents.innerHTML = '';
  // 只显示最近 5 条
  const recent = gameState.events.slice(-5);
  for (const e of recent) {
    const div = document.createElement('div');
    switch (e.type) {
      case 'roll': div.textContent = `${COLOR_NAME[e.color]} 掷出了 ${e.dice}`; break;
      case 'launch': div.textContent = `${COLOR_NAME[e.color]} 起飞!`; break;
      case 'move': div.textContent = `${COLOR_NAME[e.color]} 前进`; break;
      case 'jump_or_fly': div.textContent = `${COLOR_NAME[e.color]} 🚀 跳/飞!`; break;
      case 'capture': div.textContent = `${COLOR_NAME[e.color]} 🔥 撞回 ${COLOR_NAME[e.victimColor]}!`; break;
      case 'finish': div.textContent = `${COLOR_NAME[e.color]} 🏁 到家!`; break;
      case 'penalty_back': div.textContent = `${COLOR_NAME[e.color]} ⚠️ 三连六回库!`; break;
      case 'turn': div.textContent = `轮到 ${COLOR_NAME[e.color]}`; break;
      default: div.textContent = JSON.stringify(e);
    }
    gameEvents.appendChild(div);
  }
  gameEvents.scrollTop = gameEvents.scrollHeight;
}

// ─── 掷骰 ────────────────────────────────────────────────────────────────────
btnRoll.addEventListener('click', () => {
  if (gameState.phase === 'finished') return;
  if (gameState.currentPlayer !== myColor) return;
  if (rollDisabled) return;
  rollDisabled = true;

  if (isHost) {
    handleLocalRoll();
  } else {
    netGuest.send('roll_dice');
  }
});

function handleLocalRoll() {
  gameState = rollDice(gameState);
  netHost.broadcast('state_update', { state: gameState });
  updateGameUI();
  if (!checkNoMoveAutoPass()) {
    rollDisabled = false;
  }
}

function handleRemoteRoll(color) {
  gameState = rollDice(gameState);
  netHost.broadcast('state_update', { state: gameState });
  updateGameUI();
  checkNoMoveAutoPass();
}

function handleRemoteMove(color, planeId) {
  gameState = applyMove(gameState, color, planeId);
  netHost.broadcast('state_update', { state: gameState });
  updateGameUI();
  checkGameOver();
}

function checkNoMoveAutoPass() {
  if (gameState.diceRolled && gameState.movablePlanes && gameState.movablePlanes.length === 0) {
    setTimeout(() => {
      gameState = skipTurn(gameState);
      netHost.broadcast('state_update', { state: gameState });
      updateGameUI();
      rollDisabled = false;
      checkGameOver();
    }, 1200);
    return true;
  }
  return false;
}

function checkGameOver() {
  const winner = checkWin(gameState);
  if (winner) {
    gameState.phase = 'finished';
    gameState.winner = winner;
    netHost.broadcast('game_over', { winner });
    updateGameUI();
  }
}

// ─── 错误提示 ────────────────────────────────────────────────────────────────
function showError(msg) {
  lobbyError.textContent = msg;
  lobbyError.classList.remove('hidden');
  setTimeout(() => lobbyError.classList.add('hidden'), 4000);
}