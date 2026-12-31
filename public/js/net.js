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

    connect() {
      if (this.connected || this.connecting) return Promise.resolve(this.connected);
      if (location.protocol === 'file:') return Promise.resolve(false);

      this.connecting = true;
      return new Promise((resolve) => {
        try {
          const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
          const ws = new WebSocket(`${proto}//${location.host}/ws`);
          const timer = setTimeout(() => {
            if (!this.connected) {
              this.connecting = false;
              try { ws.close(); } catch (_) {}
              resolve(false);
            }
          }, 10000);

          ws.onopen = () => {
            clearTimeout(timer);
            this.ws = ws;
            this.connected = true;
            this.connecting = false;
            this.emit('status', { connected: true });
            resolve(true);
          };

          ws.onmessage = (ev) => {
            let msg;
            try {
              msg = JSON.parse(ev.data);
            } catch (_) {
              return;
            }
            if (msg.type === 'welcome') {
              this.selfId = msg.selfId;
            } else if (msg.type === 'room_joined') {
              this.selfId = msg.selfId || this.selfId;
              this.room = msg.room;
            } else if (msg.type === 'room_update' || msg.type === 'game_start' || msg.type === 'stage_change' || msg.type === 'returned_lobby') {
              this.room = msg.room;
            } else if (msg.type === 'room_left') {
              this.room = null;
            }
            this.emit(msg.type, msg);
          };

          ws.onclose = () => {
            clearTimeout(timer);
            this.connected = false;
            this.connecting = false;
            this.ws = null;
            this.room = null;
            resolve(false);
            this.emit('status', { connected: false });
          };

          ws.onerror = () => {
            clearTimeout(timer);
            this.connected = false;
            this.connecting = false;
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
      try {
        this.ws.send(JSON.stringify(obj));
        return true;
      } catch (_) {
        return false;
      }
    }

    relay(event, data, echo = false) {
      return this.send({ type: 'relay', event, data, echo });
    }

    inRoom() {
      return Boolean(this.room && this.connected);
    }

    isHost() {
      if (!this.inRoom()) return true;
      return this.room.hostId === this.selfId;
    }
  }

  global.Net = new NetClient();
})(window);
