(function (global) {
  'use strict';

  class NetClient {
    constructor() {
      this.ws = null;
      this.connected = false;
      this.selfId = null;
      this.room = null;
      this.handlers = {};
      this.connecting = false;
      this.resumeKey = null;
      this.reconnecting = false;
      this.pingSentAt = null;
      this.recoveryId = 0;
      setInterval(() => {
        if (!this.connected || !this.room || this.reconnecting) return;
        // Acknowledgements check both directions even if snapshots still arrive.
        if (this.pingSentAt === null) {
          if (this.send({ type: 'ping' })) this.pingSentAt = performance.now();
        } else if (performance.now() - this.pingSentAt > 7000 && !document.hidden) {
          this.disconnected(this.ws);
        }
      }, 3000);
    }

    on(event, fn) {
      if (!this.handlers[event]) this.handlers[event] = [];
      this.handlers[event].push(fn);
    }

    emit(event, payload) {
      const list = this.handlers[event];
      if (!list) return;
      for (const fn of list) fn(payload);
    }

    disconnected(ws) {
      if (!ws || this.ws !== ws) return;
      this.ws = null;
      this.connected = this.connecting = false;
      try { ws.close(); } catch {}
      if (this.reconnecting) return;
      this.emit('status', { connected: false });
      if (this.room?.state === 'playing' && this.resumeKey) {
        this.reconnect();
      } else {
        const wasInRoom = Boolean(this.room);
        this.room = this.resumeKey = null;
        if (wasInRoom) this.emit('room_lost');
      }
    }

    async reconnect() {
      const attempt = ++this.recoveryId;
      const active = () => this.reconnecting && attempt === this.recoveryId;
      this.reconnecting = true;
      const deadline = performance.now() + 22000;
      let delay = 300;
      while (active() && performance.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, delay));
        if (!active()) return;
        if (!await this.connect()) {
          delay = Math.min(2000, delay * 2);
          continue;
        }
        this.send({ type: 'resume_room', code: this.room.code, resumeKey: this.resumeKey });
        const until = performance.now() + 3000;
        while (active() && this.connected && performance.now() < until) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        if (!active()) return;
        this.disconnected(this.ws);
      }
      if (active()) this.loseRoom();
    }

    loseRoom() {
      this.room = this.resumeKey = null;
      this.reconnecting = false;
      this.disconnected(this.ws);
      this.emit('room_lost');
    }

    connect() {
      if (this.connected || this.connecting) return Promise.resolve(this.connected);
      if (location.protocol === 'file:') return Promise.resolve(false);

      this.connecting = true;
      return new Promise((resolve) => {
        try {
          const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
          const ws = new WebSocket(`${proto}//${location.host}/ws`);
          this.ws = ws;
          const timer = setTimeout(() => {
            this.disconnected(ws);
            resolve(false);
          }, this.reconnecting ? 4000 : 10000);

          ws.onopen = () => {
            clearTimeout(timer);
            if (ws !== this.ws) return;
            this.pingSentAt = null;
            this.connected = true;
            this.connecting = false;
            this.emit('status', { connected: true });
            resolve(true);
          };

          ws.onmessage = (ev) => {
            if (ws !== this.ws) return;
            let msg;
            try {
              msg = JSON.parse(ev.data);
            } catch (_) {
              return;
            }
            if (msg.type === 'pong') {
              this.pingSentAt = null;
              return;
            } else if (msg.type === 'welcome') {
              if (!this.reconnecting) this.selfId = msg.selfId;
            } else if (msg.type === 'room_joined') {
              this.resumeKey = msg.resumeKey;
              this.selfId = msg.selfId || this.selfId;
              this.room = msg.room;
            } else if (msg.type === 'room_resumed') {
              this.selfId = msg.selfId;
              this.room = msg.room;
              this.reconnecting = false;
            } else if (msg.type === 'resume_failed') {
              this.loseRoom();
              return;
            } else if (msg.type === 'room_update' || msg.type === 'game_start' || msg.type === 'stage_change' || msg.type === 'returned_lobby') {
              this.room = msg.room;
            } else if (msg.type === 'room_left') {
              this.room = this.resumeKey = null;
            }
            this.emit(msg.type, msg);
          };

          ws.onerror = ws.onclose = () => {
            clearTimeout(timer);
            this.disconnected(ws);
            resolve(false);
          };
        } catch (_) {
          this.connecting = false;
          resolve(false);
        }
      });
    }

    send(obj) {
      if (!this.connected || !this.ws || this.ws.readyState !== 1) return false;
      if (this.reconnecting && obj.type !== 'resume_room') return false;
      if (obj.type === 'leave_room') this.room = this.resumeKey = null;
      try {
        this.ws.send(JSON.stringify(obj));
        return true;
      } catch (_) {
        return false;
      }
    }

    relay(event, data, echo = false) {
      return this.send({ type: 'relay', seed: this.room?.seed, event, data, echo });
    }

    paused() {
      return this.reconnecting || this.room?.players.some(p => p.offline);
    }

    inRoom() {
      return Boolean(this.room && (this.connected || this.reconnecting));
    }

    isHost() {
      if (!this.inRoom()) return true;
      return this.room.hostId === this.selfId;
    }
  }

  global.Net = new NetClient();
})(window);
