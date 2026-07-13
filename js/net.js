// PeerJS 网络封装：房主（权威）←→ 客人（状态镜像）
// 房主持有 GameState，客人只发指令、收状态更新。

// 生成 4 字符房间码
function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

// ─── 房主（Host） ──────────────────────────────────────────────────────────

export function createHost(onEvent) {
  // onEvent({ type, ...payload }) 由 app 层处理
  let peer = null;
  let roomCode = '';
  const conns = {}; // { color: DataConnection, ... }
  let hostColor = 'red';

  function start() {
    roomCode = generateCode();
    peer = new Peer(roomCode);

    peer.on('open', (id) => {
      onEvent({ type: 'room_created', code: id });
    });

    peer.on('connection', (conn) => {
      conn.on('data', (data) => {
        const msg = typeof data === 'string' ? JSON.parse(data) : data;
        handleMessage(conn, msg);
      });
      // 启动后由 guest 先发 hello
    });

    peer.on('error', (err) => {
      // PeerID 冲突等
      if (err.type === 'unavailable-id') {
        // 重试
        peer.destroy();
        start();
      } else {
        onEvent({ type: 'error', message: err.message || err.toString() });
      }
    });
  }

  function handleMessage(conn, msg) {
    switch (msg.type) {
      case 'hello':
        conn._name = msg.name || '玩家';
        // 分配颜色
        const assigned = assignColor(conn, conn._name);
        if (assigned) {
          conn.send(JSON.stringify({ type: 'assign', color: assigned.color, index: assigned.index }));
          broadcastPlayerList();
          onEvent({ type: 'player_joined', ...assigned });
        } else {
          conn.send(JSON.stringify({ type: 'error', message: '房间已满' }));
        }
        break;
      case 'roll_dice':
        onEvent({ type: 'remote_roll', color: msg.color });
        break;
      case 'move_plane':
        onEvent({ type: 'remote_move', color: msg.color, planeId: msg.planeId });
        break;
    }
  }

  function assignColor(conn, name) {
    const order = ['red', 'green', 'yellow', 'blue'];
    for (const c of order) {
      if (!conns[c]) {
        conns[c] = conn;
        return { color: c, name, index: order.indexOf(c) };
      }
    }
    return null;
  }

  function broadcastPlayerList() {
    const list = [{ color: 'red', name: '房主' }];
    for (const [color, c] of Object.entries(conns)) {
      list.push({ color, name: c._name || '玩家' });
    }
    broadcast('player_list', { players: list });
    onEvent({ type: 'player_list', players: list });
  }

  function broadcast(type, payload) {
    const msg = JSON.stringify({ type, payload });
    for (const conn of Object.values(conns)) {
      try { conn.send(msg); } catch (e) { /* ignore disconnected */ }
    }
  }

  // 获取所有玩家（含房主）
  function getPlayers() {
    const list = [{ color: 'red', name: '房主' }];
    for (const [color, c] of Object.entries(conns)) {
      list.push({ color, name: c._name || '玩家' });
    }
    return list;
  }

  // 向所有连接广播（含用 callback 回传给房主自身）
  start();

  return {
    get roomCode() { return roomCode; },
    get hostColor() { return hostColor; },
    get players() { return getPlayers(); },
    broadcast,
    getPlayers,
    /** 房主发消息给某个客人 */
    sendTo(color, type, payload) {
      const conn = conns[color];
      if (conn) conn.send(JSON.stringify({ type, payload }));
    },
    /** 断开清理 */
    close() { if (peer) peer.destroy(); },
  };
}

// ─── 客人（Guest） ──────────────────────────────────────────────────────────

export function joinGame(roomCode, playerName, onEvent) {
  let peer = null;
  const conns = {};
  let myColor = null;
  let myIndex = -1;

  function start() {
    peer = new Peer();

    peer.on('open', () => {
      const conn = peer.connect(roomCode);
      conn.on('open', () => {
        conns['host'] = conn;
        conn.send(JSON.stringify({ type: 'hello', name: playerName }));
      });
      conn.on('data', (data) => {
        const msg = typeof data === 'string' ? JSON.parse(data) : data;
        handleMessage(msg);
      });
    });

    peer.on('error', (err) => {
      onEvent({ type: 'error', message: '连接失败: ' + (err.message || err) });
    });
  }

  function handleMessage(msg) {
    switch (msg.type) {
      case 'assign':
        myColor = msg.color;
        myIndex = msg.index;
        onEvent({ type: 'assigned', color: msg.color, index: msg.index });
        break;
      case 'player_list':
        onEvent({ type: 'player_list', players: msg.payload.players });
        break;
      case 'state_update':
        onEvent({ type: 'state_update', state: msg.payload.state });
        break;
      case 'game_start':
        onEvent({ type: 'game_start', state: msg.payload.state });
        break;
      case 'game_over':
        onEvent({ type: 'game_over', winner: msg.payload.winner });
        break;
      case 'error':
        onEvent({ type: 'error', message: msg.message });
        break;
    }
  }

  function send(type, payload) {
    const conn = conns['host'];
    if (conn) {
      conn.send(JSON.stringify({ type, color: myColor, ...payload }));
    }
  }

  start();

  return {
    get myColor() { return myColor; },
    send,
    close() { if (peer) peer.destroy(); },
  };
}