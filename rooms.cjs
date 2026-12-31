'use strict';

const RunRules = require('./public/js/run-rules.js');
const MAX_PLAYERS = 4;

// One hub per local server or Cloudflare Durable Object.
function createHub(inviteOnly, randomIndex) {
  const ROOM_CODE_LENGTH = inviteOnly ? 8 : 4;
  const rooms = new Map(); // code -> Room
  const clients = new Map(); // id -> Client

  let nextClientId = 1;

  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let attempt = 0; attempt < 100; attempt++) {
      code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += chars[randomIndex(chars.length)];
      if (!rooms.has(code)) return code;
    }
    throw new Error('Unable to allocate room code');
  }

  function sendJson(client, obj) {
    if (!client || client.closed) return;
    try {
      client.send(JSON.stringify(obj));
    } catch {
      cleanupClient(client);
    }
  }

  function broadcastRoom(room, obj, excludeId = null) {
    for (const member of room.players) {
      if (member.id !== excludeId) sendJson(member, obj);
    }
  }

  function serializeRoom(room) {
    return {
      code: room.code,
      hostId: room.hostId,
      state: room.state,
      stage: room.stage,
      tier: room.tier,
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
    return {
      ...RunRules.difficulty(room.tier, room.stage, room.players, room.bots.length),
      objective: RunRules.objectiveFor(room.runSeed, room.stage),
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
      client.close();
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

  function getOpenRooms() {
    if (inviteOnly) return [];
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
    if (inviteOnly) return;
    const update = { type: 'rooms_list', rooms: getOpenRooms() };
    for (const client of clients.values()) {
      if (!client.roomCode) sendJson(client, update);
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
          tier: 'normal',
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

      case 'set_tier': {
        const room = rooms.get(client.roomCode);
        if (!room || room.hostId !== client.id || room.state !== 'lobby') return;
        if (typeof msg.tier !== 'string' || !Object.hasOwn(RunRules.tiers, msg.tier)) return;
        room.tier = msg.tier;
        broadcastRoom(room, { type: 'room_update', room: serializeRoom(room) });
        break;
      }
      case 'start_game': {
        const room = rooms.get(client.roomCode);
        if (!room || room.hostId !== client.id) return;
        room.stage = 1;
        room.runSeed = Math.floor(Math.random() * 1e9);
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
        if (room.state !== 'playing' || room.stage >= RunRules.stages) return;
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

  function connect(send, close) {
    const client = {
      id: `p${nextClientId++}`,
      send, close,
      closed: false,
      alive: true,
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
    };

    clients.set(client.id, client);
    sendJson(client, { type: 'welcome', selfId: client.id });

    return client;
  }

  return { connect, cleanupClient, handleMessage, getOpenRooms, clients, rooms };
}

module.exports = { createHub, MAX_PLAYERS };
