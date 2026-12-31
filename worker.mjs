import rooms from './rooms.cjs';

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') return Response.json({ ok: true });
    if (url.pathname === '/api/info') {
      return Response.json({
        ok: true, publicUrl: url.origin, maxPlayers: rooms.MAX_PLAYERS,
        inviteOnly: true, lanUrls: [], openRooms: [],
      }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (url.pathname !== '/ws') return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('WebSocket required', { status: 426 });
    }
    if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
    return env.LOBBY.getByName('friends').fetch(request);
  },
};

// A single lobby lets friends on different networks find each other by room code.
export class GameLobby {
  constructor() {
    this.hub = rooms.createHub(true, size => crypto.getRandomValues(new Uint32Array(1))[0] % size);
  }

  fetch() {
    const hub = this.hub;
    if (hub.clients.size >= 256) return new Response('Lobby full', { status: 503 });
    const [browser, socket] = Object.values(new WebSocketPair());
    socket.accept();
    const player = hub.connect(text => socket.send(text), () => socket.close());
    const disconnect = () => hub.cleanupClient(player);
    socket.addEventListener('close', disconnect);
    socket.addEventListener('error', disconnect);
    socket.addEventListener('message', ({ data }) => {
      if (player.closed) return;
      if (typeof data !== 'string' || data.length > 262144) return disconnect();
      let message;
      try { message = JSON.parse(data); } catch { return disconnect(); }
      hub.handleMessage(player, message);
      // Release idle sockets after leaving or entering an invalid invite code.
      if (!player.roomCode && ['leave_room', 'join_room'].includes(message?.type)) disconnect();
    });
    return new Response(null, { status: 101, webSocket: browser });
  }
}
