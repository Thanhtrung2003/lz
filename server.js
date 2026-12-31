'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { createHub, MAX_PLAYERS } = require('./rooms.cjs');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_URL = parsePublicUrl(process.env.PUBLIC_URL);
const INVITE_ONLY = process.env.INVITE_ONLY === undefined
  ? Boolean(PUBLIC_URL) : process.env.INVITE_ONLY === 'true';
const { connect, clients, rooms, getOpenRooms, handleMessage, cleanupClient } = createHub(INVITE_ONLY, crypto.randomInt, crypto.randomUUID);
const MAX_CLIENTS = 256;

function parsePublicUrl(value) {
  if (!value) return null;
  const url = new URL(value);
  if (!['https:', 'http:'].includes(url.protocol) || url.pathname !== '/' ||
      url.search || url.hash || url.username || url.password) {
    throw new Error('PUBLIC_URL must be an origin such as https://game.example.com');
  }
  return url.origin;
}
const PUBLIC_DIR = path.join(__dirname, 'public');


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

// ---------------- HTTP Server ----------------
const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");

  if (urlPath === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, players: clients.size }));
    return;
  }

  if (urlPath === '/api/info') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({
      ok: true, publicUrl: PUBLIC_URL, maxPlayers: MAX_PLAYERS, inviteOnly: INVITE_ONLY,
      lanUrls: PUBLIC_URL || HOST !== '0.0.0.0' ? [] : getLanUrls(), openRooms: getOpenRooms(),
    }));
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
server.on('upgrade', (req, socket, head) => {
  const key = req.headers['sec-websocket-key'];
  const endpoint = req.url.split('?')[0];
  if (clients.size >= MAX_CLIENTS || !['/', '/ws'].includes(endpoint) ||
      (PUBLIC_URL && req.headers.origin !== PUBLIC_URL) ||
      req.headers.upgrade?.toLowerCase() !== 'websocket' ||
      req.headers['sec-websocket-version'] !== '13' || !key) {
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

  const client = connect(text => {
    if (socket.destroyed || socket.writableLength > 1024 * 1024) throw new Error('Disconnected');
    socket.write(encodeWsFrame(text));
  }, () => socket.destroy());
  client.socket = socket;
  client.buffer = Buffer.alloc(0);

  function receive(chunk) {
    if (client.closed) return;
    client.buffer = Buffer.concat([client.buffer, chunk]);
    if (client.buffer.length > 256 * 1024) {
      cleanupClient(client);
      return;
    }
    const { frames, remaining } = decodeWsFrames(client.buffer);
    client.buffer = remaining;

    for (const frame of frames) {
      if (frame.opcode === 0xA) {
        client.alive = true;
        continue;
      }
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
  }

  socket.on('data', receive);
  socket.on('close', () => cleanupClient(client));
  socket.on('error', () => cleanupClient(client));
  if (head.length) receive(head);
});

// Keepalive ping every 25s
setInterval(() => {
  const ping = encodeControlFrame(0x9);
  for (const c of clients.values()) {
    if (!c.closed && c.socket && !c.socket.destroyed) {
      if (!c.alive) {
        cleanupClient(c);
        continue;
      }
      c.alive = false;
      try { c.socket.write(ping); } catch (_) { cleanupClient(c); }
    }
  }
}, 25000);

server.listen(PORT, HOST, () => {
  console.log('Crestfall Dungeon listening on %s:%d', HOST, PORT);
  if (PUBLIC_URL) console.log('Game:', PUBLIC_URL);
  else if (HOST === '0.0.0.0') console.log('Local: http://localhost:' + PORT, ...getLanUrls());
  console.log('Rooms:', INVITE_ONLY ? 'invite only' : 'listed', '| Max players:', MAX_PLAYERS);
});
