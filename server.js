'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_PLAYERS = 4;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
};

// ---------------- Minimal RFC 6455 WebSocket helpers ----------------
function encodeWsFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81; // FIN + text frame
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function encodeControlFrame(opcode, payloadBuf = Buffer.alloc(0)) {
  const header = Buffer.alloc(2);
  header[0] = 0x80 | (opcode & 0x0f);
  header[1] = payloadBuf.length;
  return Buffer.concat([header, payloadBuf]);
}

function decodeWsFrames(buffer) {
  const frames = [];
  let offset = 0;
  while (offset + 2 <= buffer.length) {
    const b0 = buffer[offset];
    const b1 = buffer[offset + 1];
    const fin = (b0 & 0x80) !== 0;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let headerLen = 2;

    if (payloadLen === 126) {
      if (offset + 4 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(offset + 2);
      headerLen = 4;
    } else if (payloadLen === 127) {
      if (offset + 10 > buffer.length) break;
      payloadLen = Number(buffer.readBigUInt64BE(offset + 2));
      headerLen = 10;
    }

    const maskLen = masked ? 4 : 0;
    const totalLen = headerLen + maskLen + payloadLen;
    if (offset + totalLen > buffer.length) break;

    let payload = buffer.subarray(offset + headerLen + maskLen, offset + totalLen);
    if (masked) {
      const mask = buffer.subarray(offset + headerLen, offset + headerLen + 4);
      const unmasked = Buffer.allocUnsafe(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        unmasked[i] = payload[i] ^ mask[i & 3];
      }
      payload = unmasked;
    }

    frames.push({ fin, opcode, payload });
    offset += totalLen;
  }
  return { frames, remaining: buffer.subarray(offset) };
}

// ---------------- Room Management ----------------
const rooms = new Map(); // code -> Room
const clients = new Map(); // id -> Client

let nextClientId = 1;

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let attempt = 0; attempt < 100; attempt++) {
    code = '';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

function sendJson(client, obj) {
  if (!client || client.closed || !client.socket || client.socket.destroyed) return;
  try {
    client.socket.write(encodeWsFrame(JSON.stringify(obj)));
  } catch (_) {
    cleanupClient(client);
  }
}

function broadcastRoom(room, obj, excludeId = null) {
  if (!room) return;
  const raw = encodeWsFrame(JSON.stringify(obj));
  for (const member of room.players) {
    if (excludeId && member.id === excludeId) continue;
    if (member.closed || !member.socket || member.socket.destroyed) continue;
    try {
      member.socket.write(raw);
    } catch (_) {
      // cleaned up on close event
    }
  }
}

function serializeRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    state: room.state,
    stage: room.stage,
    seed: room.seed,
    difficulty: room.difficulty,
    maxPlayers: MAX_PLAYERS,
    bots: room.bots,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      classId: p.classId,
      level: p.level,
      gearScore: p.gearScore,
      element: p.element,
      maxHp: p.maxHp,
      maxMp: p.maxMp,
      ready: p.ready,
      slot: p.slot,
      isHost: p.id === room.hostId,
    })),
  };
}

function computeRoomDifficulty(room) {
  const count = Math.max(1, room.players.length + room.bots.length);
  let totalLvl = 0;
  let totalGear = 0;
  for (const p of room.players) {
    totalLvl += p.level || 1;
    totalGear += p.gearScore || 10;
  }
  for (const b of room.bots) {
    totalLvl += Math.max(1, Math.round(totalLvl / Math.max(1, room.players.length)));
    totalGear += Math.max(10, Math.round(totalGear / Math.max(1, room.players.length)));
  }
  const avgLevel = totalLvl / count;
  const avgGear = totalGear / count;
  return {
    avgLevel: Number(avgLevel.toFixed(1)),
    avgGear: Math.round(avgGear),
    playerCount: count,
    factor: Number((1 + (room.stage - 1) * 0.35 + (avgLevel - 1) * 0.14 + Math.max(0, avgGear - 16) * 0.014 + (count - 1) * 0.24).toFixed(2)),
  };
}

function assignSlots(room) {
  const used = new Set();
  for (const p of room.players) {
    if (p.slot >= 0 && p.slot < MAX_PLAYERS && !used.has(p.slot)) {
      used.add(p.slot);
    } else {
      for (let i = 0; i < MAX_PLAYERS; i++) {
        if (!used.has(i)) {
          p.slot = i;
          used.add(i);
          break;
        }
      }
    }
  }
  // Ensure bots don't exceed MAX_PLAYERS
  const maxBots = Math.max(0, MAX_PLAYERS - room.players.length);
  if (room.bots.length > maxBots) {
    room.bots = room.bots.slice(0, maxBots);
  }
}

function leaveCurrentRoom(client) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.players = room.players.filter((p) => p.id !== client.id);
  if (room.players.length === 0) {
    rooms.delete(room.code);
    broadcastRoomsList();
    return;
  }

  if (room.hostId === client.id) {
    room.hostId = room.players[0].id;
  }
  assignSlots(room);
  broadcastRoom(room, { type: 'room_update', room: serializeRoom(room), leftId: client.id });
  broadcastRoomsList();
}

function cleanupClient(client) {
  if (client.closed) return;
  client.closed = true;
  leaveCurrentRoom(client);
  clients.delete(client.id);
  try {
    client.socket.destroy();
  } catch (_) {}
}

function sanitizeProfile(data, client) {
  const validClasses = ['knight', 'warrior', 'ranger', 'mage'];
  const validElements = ['none', 'fire', 'water', 'earth', 'nature'];
  if (typeof data.name === 'string') {
    client.name = data.name.trim().slice(0, 18) || `Hiệp Sĩ ${client.id}`;
  }
  if (validClasses.includes(data.classId)) client.classId = data.classId;
  if (typeof data.level === 'number' && Number.isFinite(data.level)) {
    client.level = Math.max(1, Math.min(99, Math.floor(data.level)));
  }
  if (typeof data.gearScore === 'number' && Number.isFinite(data.gearScore)) {
    client.gearScore = Math.max(0, Math.min(9999, Math.round(data.gearScore)));
  }
  if (validElements.includes(data.element)) client.element = data.element;
  if (typeof data.maxHp === 'number' && Number.isFinite(data.maxHp)) {
    client.maxHp = Math.max(50, Math.min(9999, Math.round(data.maxHp)));
  }
  if (typeof data.maxMp === 'number' && Number.isFinite(data.maxMp)) {
    client.maxMp = Math.max(50, Math.min(9999, Math.round(data.maxMp)));
  }
  if (typeof data.ready === 'boolean') client.ready = data.ready;
}

function getLanUrls() {
  const urls = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    const isVirtual = /warp|tun|tap|vmware|vbox|wsl|hyper-v|docker|vethernet/i.test(name);
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push({
          url: `http://${net.address}:${PORT}`,
          score: isVirtual ? 3 : net.address.startsWith('192.168.') ? 0 : net.address.startsWith('10.') ? 1 : 2,
        });
      }
    }
  }
  urls.sort((a, b) => a.score - b.score);
  return urls.map((x) => x.url);
}

function getOpenRooms() {
  const openRooms = [];
  for (const r of rooms.values()) {
    if (r.state === 'lobby' && r.players.length < MAX_PLAYERS) {
      openRooms.push({
        code: r.code,
        count: r.players.length,
        maxPlayers: MAX_PLAYERS,
        hostName: r.players.find((p) => p.id === r.hostId)?.name || 'Host',
      });
    }
  }
  return openRooms;
}

function broadcastRoomsList() {
  const raw = encodeWsFrame(JSON.stringify({ type: 'rooms_list', rooms: getOpenRooms() }));
  for (const c of clients.values()) {
    if (c.closed || c.roomCode || !c.socket || c.socket.destroyed) continue;
    try { c.socket.write(raw); } catch (_) {}
  }
}

function handleMessage(client, msg) {
  if (!msg || typeof msg.type !== 'string') return;

  switch (msg.type) {
    case 'create_room': {
      leaveCurrentRoom(client);
      sanitizeProfile(msg.profile || {}, client);
      client.ready = true;
      client.slot = 0;
      const code = generateRoomCode();
      const room = {
        code,
        hostId: client.id,
        state: 'lobby',
        stage: 1,
        seed: Math.floor(Math.random() * 1e9),
        difficulty: null,
        players: [client],
        bots: [],
      };
      rooms.set(code, room);
      client.roomCode = code;
      sendJson(client, { type: 'room_joined', selfId: client.id, room: serializeRoom(room) });
      broadcastRoomsList();
      break;
    }

    case 'join_room': {
      const code = String(msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        sendJson(client, { type: 'error', message: `Không tìm thấy phòng "${code}".` });
        return;
      }
      if (room.players.length >= MAX_PLAYERS) {
        sendJson(client, { type: 'error', message: `Phòng "${code}" đã đầy (tối đa ${MAX_PLAYERS} người).` });
        return;
      }
      if (room.state !== 'lobby') {
        sendJson(client, { type: 'error', message: `Phòng "${code}" đang trong trận đấu.` });
        return;
      }
      leaveCurrentRoom(client);
      sanitizeProfile(msg.profile || {}, client);
      client.ready = true;
      client.slot = -1;
      room.players.push(client);
      assignSlots(room);
      client.roomCode = code;
      sendJson(client, { type: 'room_joined', selfId: client.id, room: serializeRoom(room) });
      broadcastRoom(room, { type: 'room_update', room: serializeRoom(room) }, client.id);
      broadcastRoomsList();
      break;
    }

    case 'leave_room': {
      leaveCurrentRoom(client);
      sendJson(client, { type: 'room_left' });
      break;
    }

    case 'update_profile': {
      sanitizeProfile(msg.profile || {}, client);
      const room = rooms.get(client.roomCode);
      if (room) {
        broadcastRoom(room, { type: 'room_update', room: serializeRoom(room) });
      }
      break;
    }

    case 'set_bots': {
      const room = rooms.get(client.roomCode);
      if (!room || room.hostId !== client.id || room.state !== 'lobby') return;
      const validClasses = ['knight', 'warrior', 'ranger', 'mage'];
      const list = Array.isArray(msg.bots) ? msg.bots : [];
      const maxBots = Math.max(0, MAX_PLAYERS - room.players.length);
      room.bots = list.slice(0, maxBots).map((b, i) => ({
        id: `bot_${i + 1}`,
        name: typeof b.name === 'string' ? b.name.slice(0, 14) : `Đồng đội ${i + 1}`,
        classId: validClasses.includes(b.classId) ? b.classId : validClasses[i % 4],
      }));
      broadcastRoom(room, { type: 'room_update', room: serializeRoom(room) });
      break;
    }

    case 'start_game': {
      const room = rooms.get(client.roomCode);
      if (!room || room.hostId !== client.id) return;
      room.stage = 1;
      room.state = 'playing';
      room.seed = Math.floor(Math.random() * 1e9);
      room.difficulty = computeRoomDifficulty(room);
      broadcastRoom(room, {
        type: 'game_start',
        room: serializeRoom(room),
      });
      broadcastRoomsList();
      break;
    }

    case 'next_stage': {
      const room = rooms.get(client.roomCode);
      if (!room || room.hostId !== client.id) return;
      room.stage += 1;
      room.seed = Math.floor(Math.random() * 1e9);
      room.difficulty = computeRoomDifficulty(room);
      broadcastRoom(room, {
        type: 'stage_change',
        room: serializeRoom(room),
      });
      break;
    }

    case 'return_lobby': {
      const room = rooms.get(client.roomCode);
      if (!room || room.hostId !== client.id) return;
      room.state = 'lobby';
      room.stage = 1;
      room.difficulty = null;
      broadcastRoom(room, { type: 'returned_lobby', room: serializeRoom(room) });
      broadcastRoomsList();
      break;
    }

    case 'relay': {
      const room = rooms.get(client.roomCode);
      if (!room) return;
      broadcastRoom(room, {
        type: 'relay',
        fromId: client.id,
        event: msg.event,
        data: msg.data,
      }, msg.echo ? null : client.id);
      break;
    }

    case 'chat': {
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const text = String(msg.text || '').trim().slice(0, 120);
      if (!text) return;
      broadcastRoom(room, {
        type: 'chat',
        fromId: client.id,
        name: client.name,
        text,
      });
      break;
    }

    case 'list_rooms': {
      sendJson(client, { type: 'rooms_list', rooms: getOpenRooms() });
      break;
    }
  }
}

// ---------------- HTTP Server ----------------
const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, players: clients.size }));
    return;
  }

  if (urlPath === '/api/info') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: true, port: PORT, maxPlayers: MAX_PLAYERS, lanUrls: getLanUrls(), openRooms: getOpenRooms() }));
    return;
  }

  let filePath = urlPath === '/' ? '/index.html' : urlPath;
  const safePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, safePath);

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
      } else {
        res.writeHead(500);
        res.end('Server error');
      }
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(content);
  });
});

// ---------------- WebSocket Upgrade ----------------
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const acceptKey = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${acceptKey}`,
      '\r\n',
    ].join('\r\n')
  );

  const client = {
    id: `p${nextClientId++}`,
    socket,
    closed: false,
    roomCode: null,
    name: `Hiệp Sĩ ${nextClientId - 1}`,
    classId: 'knight',
    level: 1,
    gearScore: 10,
    element: 'none',
    maxHp: 100,
    maxMp: 100,
    ready: true,
    slot: 0,
    buffer: Buffer.alloc(0),
  };

  clients.set(client.id, client);
  sendJson(client, { type: 'welcome', selfId: client.id });

  socket.on('data', (chunk) => {
    if (client.closed) return;
    client.buffer = Buffer.concat([client.buffer, chunk]);
    if (client.buffer.length > 2 * 1024 * 1024) {
      cleanupClient(client);
      return;
    }
    const { frames, remaining } = decodeWsFrames(client.buffer);
    client.buffer = remaining;

    for (const frame of frames) {
      if (frame.opcode === 0x8) {
        cleanupClient(client);
        return;
      }
      if (frame.opcode === 0x9) {
        try { socket.write(encodeControlFrame(0xA, frame.payload)); } catch (_) {}
        continue;
      }
      if (frame.opcode === 0x1) {
        try {
          const parsed = JSON.parse(frame.payload.toString('utf8'));
          handleMessage(client, parsed);
        } catch (_) {}
      }
    }
  });

  socket.on('close', () => cleanupClient(client));
  socket.on('error', () => cleanupClient(client));
});

// Keepalive ping every 25s
setInterval(() => {
  const ping = encodeControlFrame(0x9);
  for (const c of clients.values()) {
    if (!c.closed && c.socket && !c.socket.destroyed) {
      try { c.socket.write(ping); } catch (_) { cleanupClient(c); }
    }
  }
}, 25000);

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('╔══════════════════════════════════════════════════╗');
  console.log('║        CRESTFALL DUNGEON — LOCAL SERVER          ║');
  console.log('╠══════════════════════════════════════════════════╣');
  console.log(`║  Local:   http://localhost:${PORT}                  ║`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`║  LAN:     http://${net.address}:${PORT}   ║`);
      }
    }
  }
  console.log('║  Co-op:   Tối đa 4 người chơi / phòng           ║');
  console.log('╚══════════════════════════════════════════════════╝');
  console.log('');
});
