(function () {
  'use strict';

  const {
    RARITIES, RARITY_ORDER, ELEMENTS, SETS, SLOTS, SLOT_KEYS,
    CLASSES, CLASS_KEYS, LOADOUT_PRESETS, ENEMIES, BOSSES,
    TILE_SIZE, VIEW_W, VIEW_H, MAX_PLAYERS, xpForLevel,
  } = window.GameData;

  const Rules = window.RunRules;
  function escapeText(value) {
    return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  }
  const Sound = window.Sound;
  const Sprites = window.Sprites;
  const DungeonGen = window.DungeonGen;
  const Items = window.Items;
  const SkillSystem = window.SkillSystem;

  // Draw on the ground beneath the caster. Area attacks stay at their impact point.
  function drawCast(ctx, pl, sp, lowFx) {
    const fx = pl.castFx;
    const t = fx.age / 0.45;
    const reach = 1 - (1 - t) ** 3;
    const second = fx.slot === 2;
    const tau = Math.PI * 2;
    ctx.save();
    ctx.translate(fx.x, fx.y);
    ctx.globalAlpha = 1 - t * t;
    ctx.fillStyle = ctx.strokeStyle = fx.color;
    ctx.lineWidth = 1;
    const arc = (radius, start, length) => {
      ctx.beginPath();
      ctx.arc(0, 0, radius, start, start + length);
      ctx.stroke();
    };
    if (!lowFx) {
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 32);
      glow.addColorStop(0, fx.color);
      glow.addColorStop(1, 'transparent');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= 0.55;
      ctx.fillStyle = glow;
      ctx.fillRect(-32, -32, 64, 64);
      ctx.restore();
    }
    ctx.rotate(fx.angle);
    if (pl.classId === 'mage') {
      if (!second) ctx.translate(15, 0);
      const r = second ? 14 + 45 * reach : 7 + 7 * reach;
      arc(r, 0, tau);
      ctx.rotate(t * 1.6);
      for (let i = 0; i < 6; i++) {
        ctx.rotate(tau / 6);
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.lineTo(-r / 2, r * Math.sqrt(3) / 2);
        ctx.stroke();
        ctx.fillRect(r - 2, -2, 4, 4);
      }
    } else if (pl.classId === 'ranger') {
      if (second && sp && !lowFx) {
        ctx.save();
        ctx.rotate(-fx.angle);
        ctx.globalAlpha *= 0.38;
        for (let i = 0; i < 3; i++) {
          const f = i / 3;
          ctx.drawImage(sp, Math.round((pl.x - fx.x) * f) - 9, Math.round((pl.y - fx.y) * f) - 11, 18, 18);
        }
        ctx.restore();
      }
      for (let i = -2; i <= 2; i++) {
        ctx.save();
        if (second) ctx.translate(0, i * 4);
        else ctx.rotate(i * 0.22);
        ctx.fillRect(8 + reach * 30, -1, 14 - Math.abs(i) * 3, 2);
        ctx.restore();
      }
    } else if (pl.classId === 'knight') {
      if (second) {
        ctx.rotate(-fx.angle);
        ctx.translate(0, -8 * reach);
        ctx.beginPath();
        ctx.moveTo(-13, -12);
        ctx.lineTo(13, -12);
        ctx.lineTo(11, 5);
        ctx.lineTo(0, 14);
        ctx.lineTo(-11, 5);
        ctx.closePath();
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillRect(-2, -9, 4, 13);
        ctx.fillRect(-6, -6, 12, 4);
      } else {
        ctx.lineWidth = 3;
        arc(18 + 21 * reach, -1.2, 2.4);
        ctx.strokeStyle = '#fffbe8';
        ctx.lineWidth = 1;
        arc(20 + 21 * reach, -0.9, 1.8);
      }
    } else if (second) {
      ctx.rotate(t * tau);
      for (let i = 0; i < 3; i++) {
        ctx.rotate(tau / 3);
        ctx.lineWidth = 3;
        arc(18 + reach * 12, 0, 1.6);
      }
    } else {
      for (let i = 0; i < 10; i++) {
        ctx.rotate(tau / 10);
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(16 + 9 * reach, 3);
        ctx.lineTo(18 + (22 + i % 3 * 4) * reach, -2);
        ctx.stroke();
        ctx.fillRect(14 + 30 * reach, -3, 4, 4);
      }
    }
    ctx.restore();
  }
  const Net = window.Net;

  const $ = (id) => document.getElementById(id);

  // ---------------- Game Controller ----------------
  const game = {
    canvas: $('gameCanvas'),
    ctx: $('gameCanvas').getContext('2d'),
    minimapCanvas: $('minimapCanvas'),
    minimapCtx: $('minimapCanvas').getContext('2d'),
    previewCanvas: $('heroPreviewCanvas'),
    previewCtx: $('heroPreviewCanvas').getContext('2d'),

    net: Net,
    mode: 'title', // title | lobby | playing | ended
    isSolo: true,
    lowFx: false,
    showInvModal: false,

    profile: Items.loadProfile(),
    selectedItemUid: null,
    selectedItemSource: 'inv', // inv | eq

    // Co-op / Squad state
    localBots: [],
    stage: 1,
    seed: Math.floor(Math.random() * 1e9),
    selectedTier: 'normal',
    difficulty: { tier: 'normal', factor: 1, avgLevel: 1, avgGear: 36, playerCount: 1 },

    // World state
    dungeon: null,
    players: [],
    localPlayer: null,
    enemies: [],
    projectiles: [],
    slashes: [],
    rings: [],
    hazards: [],
    particles: [],
    ambientMotes: [],
    texts: [],
    chests: [],
    lootItems: [],
    orbs: [],
    seals: [],
    breakables: [],
    portal: null,
    bossAwakened: false,
    bossDefeated: false,
    sealBuffs: { dmgMult: 1, mpRegenMult: 1, speedBonus: 0, critBonus: 0 },

    // Run stats
    runKills: 0,
    runLoot: 0,
    runGold: 0,
    runXp: 0,

    // Camera & timing
    camX: 0,
    camY: 0,
    shakeTime: 0,
    shakeMag: 0,
    time: 0,
    lastFrame: null,
    fpsFrames: 0,
    fpsTimer: 0,
    fps: 60,
    syncTimer: 0,
    enemySyncTimer: 0,
    campfireTick: 0,
    entityIdCounter: 1,

    // Input
    keys: {},
    mouseScreenX: 0,
    mouseScreenY: 0,
    mouseWorldX: 0,
    mouseWorldY: 0,
    mouseDown: false,

    configureResolution() {
      const scale = this.lowFx ? 2 : 4;
      this.canvas.width = VIEW_W * scale;
      this.canvas.height = VIEW_H * scale;
      this.ctx.setTransform(scale, 0, 0, scale, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
    },

    init() {
      this.ctx.imageSmoothingEnabled = false;
      this.configureResolution();
      this.previewCtx.canvas.width = this.previewCtx.canvas.height = 192;
      this.previewCtx.scale(4, 4);
      this.minimapCtx.imageSmoothingEnabled = false;
      this.previewCtx.imageSmoothingEnabled = false;

      $('playerNameInput').value = this.profile.name || 'Hiệp Sĩ';

      // Create subtle ambient floating motes (dust/embers/spores)
      this.ambientMotes = Array.from({ length: 24 }, () => ({
        x: Math.random() * VIEW_W,
        y: Math.random() * VIEW_H,
        vx: (Math.random() - 0.5) * 10,
        vy: -4 - Math.random() * 10,
        size: Math.random() < 0.3 ? 2 : 1,
        alpha: 0.25 + Math.random() * 0.45,
      }));

      this.buildTitleBackdrop();
      this.bindUI();
      this.bindInput();
      this.bindNet();
      this.renderRarityLegend();

      // Private lobbies only need a live socket once someone creates or joins a room.
      this.fetchServerInfo().then(async () => {
        const code = (new URLSearchParams(location.search).get('room') || '').trim().toUpperCase();
        if (/^([A-Z0-9]{4}|[A-Z0-9]{8})$/.test(code) && this.mode === 'title') {
          $('joinCodeInput').value = code;
          $('btnJoinRoom').click();
        } else if (!this.serverInfo?.inviteOnly && this.serverInfo && await Net.connect()) {
          Net.send({ type: 'list_rooms' });
        }
      });

      requestAnimationFrame((t) => this.loop(t));
    },

    async fetchServerInfo() {
      try {
        const info = await fetch('/api/info').then((r) => r.json());
        if (info && info.ok) {
          this.serverInfo = info;
          $('netStatusLine').textContent = info.inviteOnly
            ? '🟢 Online • Mời bạn bè bằng mã hoặc liên kết riêng'
            : '🟢 Online • ' + this.inviteOrigin();
          if (Net.room && this.mode === 'lobby') {
            $('inviteUrlText').textContent = 'Link mời: ' + this.getInviteUrl(Net.room.code);
          }
          if (Array.isArray(info.openRooms)) this.renderOpenRooms(info.openRooms);
        }
      } catch (_) {
        $('netStatusLine').textContent = '🟡 Chưa kết nối máy chủ • Vẫn có thể chơi đơn';
      }
    },

    inviteOrigin() {
      if (this.serverInfo?.publicUrl) return this.serverInfo.publicUrl;
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
      return (local && this.serverInfo?.lanUrls?.[0]) || location.origin;
    },

    getInviteUrl(code) {
      const url = new URL('/', this.inviteOrigin());
      url.searchParams.set('room', code);
      return url.href;
    },

    async copyInvite(value) {
      try {
        await navigator.clipboard.writeText(value);
        this.toast('Đã sao chép! Gửi cho bạn bè để vào phòng.', 'gold');
      } catch {
        window.prompt('Sao chép để mời bạn bè', value);
      }
    },

    renderOpenRooms(list) {
      const wrap = $('openRoomsWrap');
      const box = $('openRoomsList');
      if (!wrap || !box) return;
      if (!list || list.length === 0) {
        wrap.classList.add('hidden');
        return;
      }
      wrap.classList.remove('hidden');
      box.innerHTML = '';
      for (const r of list) {
        const row = document.createElement('div');
        row.className = 'open-room-row';
        row.innerHTML = `<span><b>${r.code}</b> • Chủ phòng: ${escapeText(r.hostName)} (${r.count}/${r.maxPlayers})</span>`;
        const btn = document.createElement('button');
        btn.className = 'px-btn small blue';
        btn.textContent = 'Vào ngay';
        btn.onclick = () => {
          $('joinCodeInput').value = r.code;
          $('btnJoinRoom').click();
        };
        row.appendChild(btn);
        box.appendChild(row);
      }
    },

    buildTitleBackdrop() {
      this.dungeon = DungeonGen.generateDungeon(1, 424242);
      this.seals = this.dungeon.seals.map((s) => ({ ...s }));
      this.breakables = this.dungeon.breakables.map((b) => ({ ...b }));
      this.chests = [];
      this.lootItems = [];
      this.orbs = [];
      this.portal = null;
      this.camX = this.dungeon.spawnRoom.cx - VIEW_W / 2;
      this.camY = this.dungeon.spawnRoom.cy - VIEW_H / 2;
    },

    // ---------------- UI Helpers ----------------
    toast(text, kind = '') {
      const box = $('toastContainer');
      const el = document.createElement('div');
      el.className = `toast ${kind}`;
      el.textContent = text;
      box.appendChild(el);
      setTimeout(() => el.remove(), 2700);
    },

    addChatLine(name, text, sys = false) {
      const log = $('lobbyChatLog');
      if (!log) return;
      const div = document.createElement('div');
      if (sys) {
        div.style.color = '#fde047';
        div.textContent = text;
      } else {
        const b = document.createElement('b');
        b.textContent = `${name}: `;
        div.appendChild(b);
        div.appendChild(document.createTextNode(text));
      }
      log.appendChild(div);
      log.scrollTop = log.scrollHeight;
    },

    computeLocalStats() {
      const base = Items.computePlayerStats(this.profile.classId, this.profile.level, this.profile.equipped);
      if (this.mode === 'playing') {
        base.atk = Math.round(base.atk * this.sealBuffs.dmgMult);
        base.speed = Math.min(165, base.speed + this.sealBuffs.speedBonus);
        base.crit = Math.min(85, base.crit + this.sealBuffs.critBonus);
      }
      return base;
    },

    getDifficultySummary(stage = this.stage) {
      if (Net.inRoom()) return Rules.difficulty(Net.room.tier || 'normal', stage, Net.room.players, Net.room.bots.length);
      const stats = Items.computePlayerStats(this.profile.classId, this.profile.level, this.profile.equipped);
      return Rules.difficulty(this.selectedTier, stage,
        [{ level: this.profile.level, gearScore: stats.gearScore }], this.localBots.length);
    },

    pushProfileToNet() {
      if (!Net.inRoom()) return;
      const st = Items.computePlayerStats(this.profile.classId, this.profile.level, this.profile.equipped);
      Net.send({
        type: 'update_profile',
        profile: {
          name: this.profile.name,
          classId: this.profile.classId,
          level: this.profile.level,
          gearScore: st.gearScore,
          element: st.activeElement,
          maxHp: st.maxHp,
          maxMp: st.maxMp,
          ready: true,
        },
      });
    },

    showScreen(name) {
      this.mode = name;
      $('titleScreen').classList.toggle('hidden', name !== 'title');
      $('lobbyScreen').classList.toggle('hidden', name !== 'lobby');
      $('hudOverlay').classList.toggle('hidden', name !== 'playing');
      $('invModal').classList.add('hidden');
      $('endModal').classList.add('hidden');
      this.showInvModal = false;
      if (name === 'lobby') {
        this.renderLobby();
        this.pushProfileToNet();
      }
      if (name === 'title') {
        this.buildTitleBackdrop();
      }
    },

    // ---------------- UI Binding ----------------
    bindUI() {
      const picker = $('runTier');
      for (const [id, tier] of Object.entries(Rules.tiers)) picker.add(new Option(tier.name, id));
      picker.addEventListener('change', () => {
        if (this.mode !== 'lobby' || !Net.isHost()) return;
        if (Net.inRoom()) Net.send({ type: 'set_tier', tier: picker.value });
        else {
          this.selectedTier = picker.value;
          this.renderLobby();
        }
      });
      const syncName = () => {
        const val = $('playerNameInput').value.trim().slice(0, 16) || 'Hiệp Sĩ';
        this.profile.name = val;
        Items.saveProfile(this.profile);
      };

      $('btnSoloPlay').addEventListener('click', () => {
        Sound.unlock();
        syncName();
        this.isSolo = true;
        if (Net.inRoom()) Net.send({ type: 'leave_room' });
        this.stage = 1;
        this.showScreen('lobby');
      });

      $('btnCreateRoom').addEventListener('click', async () => {
        Sound.unlock();
        syncName();
        const ok = await Net.connect();
        if (!ok) {
          this.toast('Không kết nối được máy chủ. Hãy thử lại!', 'warn');
          Sound.play('error');
          return;
        }
        const st = Items.computePlayerStats(this.profile.classId, this.profile.level, this.profile.equipped);
        Net.send({
          type: 'create_room',
          profile: {
            name: this.profile.name, classId: this.profile.classId, level: this.profile.level,
            gearScore: st.gearScore, element: st.activeElement, maxHp: st.maxHp, maxMp: st.maxMp,
          },
        });
      });

      $('btnJoinRoom').addEventListener('click', async () => {
        Sound.unlock();
        syncName();
        const code = $('joinCodeInput').value.trim().toUpperCase();
        if (![4, 8].includes(code.length)) {
          this.toast('Hãy nhập mã phòng gồm 4 hoặc 8 ký tự', 'warn');
          return;
        }
        const ok = await Net.connect();
        if (!ok) {
          this.toast('Không kết nối được máy chủ. Hãy thử lại!', 'warn');
          return;
        }
        const st = Items.computePlayerStats(this.profile.classId, this.profile.level, this.profile.equipped);
        Net.send({
          type: 'join_room',
          code,
          profile: {
            name: this.profile.name, classId: this.profile.classId, level: this.profile.level,
            gearScore: st.gearScore, element: st.activeElement, maxHp: st.maxHp, maxMp: st.maxMp,
          },
        });
      });

      $('btnLobbyBack').addEventListener('click', () => {
        if (Net.inRoom()) Net.send({ type: 'leave_room' });
        this.isSolo = true;
        this.showScreen('title');
      });

      $('btnCopyCode').addEventListener('click', () => {
        if (!Net.room) return;
        this.copyInvite(Net.room.code);
      });

      $('btnCopyInvite').addEventListener('click', () => {
        if (Net.room) this.copyInvite(this.getInviteUrl(Net.room.code));
      });

      $('btnRefreshRooms').addEventListener('click', () => {
        if (Net.connected) Net.send({ type: 'list_rooms' });
        this.fetchServerInfo();
      });

      $('joinCodeInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') $('btnJoinRoom').click();
      });

      $('btnAddBot').addEventListener('click', () => {
        const names = ['Arthur', 'Lyra', 'Garrick', 'Elara'];
        const clsCycle = ['knight', 'ranger', 'mage', 'warrior'];
        if (Net.inRoom()) {
          if (!Net.isHost()) return;
          const maxBots = Math.max(0, MAX_PLAYERS - Net.room.players.length);
          if (Net.room.bots.length >= maxBots) return;
          const idx = Net.room.bots.length;
          const bots = [...Net.room.bots, { name: `Bot ${names[idx % 4]}`, classId: clsCycle[(idx + 1) % 4] }];
          Net.send({ type: 'set_bots', bots });
        } else {
          if (this.localBots.length >= MAX_PLAYERS - 1) return;
          const idx = this.localBots.length;
          this.localBots.push({ id: `bot_${idx + 1}`, name: `Bot ${names[idx % 4]}`, classId: clsCycle[(idx + 1) % 4] });
          this.renderLobby();
        }
      });

      $('btnRemoveBot').addEventListener('click', () => {
        if (Net.inRoom()) {
          if (!Net.isHost() || Net.room.bots.length === 0) return;
          Net.send({ type: 'set_bots', bots: Net.room.bots.slice(0, -1) });
        } else {
          this.localBots.pop();
          this.renderLobby();
        }
      });

      $('btnStartDungeon').addEventListener('click', () => {
        Sound.unlock();
        if (Net.inRoom()) {
          if (!Net.isHost()) {
            this.toast('Chờ chủ phòng bắt đầu trận!', 'warn');
            return;
          }
          Net.send({ type: 'start_game' });
        } else {
          this.stage = 1;
          this.seed = Math.floor(Math.random() * 1e9);
          this.difficulty = this.getDifficultySummary();
          this.startRun(this.stage, this.seed, this.difficulty);
        }
      });

      $('btnResetDemoSave').addEventListener('click', () => {
        if (!confirm('Reset nhân vật về Lv.1 và kho đồ mặc định?')) return;
        this.profile = Items.defaultProfile();
        Items.saveProfile(this.profile);
        this.selectedItemUid = null;
        this.renderLobby();
        this.pushProfileToNet();
        this.toast('Đã reset dữ liệu demo!', 'gold');
      });

      $('lobbyChatForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const inp = $('lobbyChatInput');
        const txt = inp.value.trim();
        if (!txt || !Net.inRoom()) return;
        Net.send({ type: 'chat', text: txt });
        inp.value = '';
      });

      $('btnLowFx').addEventListener('click', () => {
        this.lowFx = !this.lowFx;
        this.configureResolution();
        $('btnLowFx').classList.toggle('active', this.lowFx);
        this.toast(this.lowFx ? 'Chế độ Siêu Nhẹ: BẬT' : 'Chế độ Siêu Nhẹ: TẮT');
      });
      $('btnMute').addEventListener('click', () => {
        Sound.muted = !Sound.muted;
        $('btnMute').textContent = Sound.muted ? '🔇' : '🔊';
      });
      $('btnHudInv').addEventListener('click', () => this.toggleInvModal());
      $('btnCloseInvModal').addEventListener('click', () => this.toggleInvModal(false));
      const backToLobby = () => {
        if (Net.inRoom() && Net.isHost()) Net.send({ type: 'return_lobby' });
        else {
          if (Net.inRoom()) Net.send({ type: 'leave_room' });
          this.showScreen('lobby');
        }
      };
      $('btnHudLobby').addEventListener('click', backToLobby);

      $('btnEndNext').addEventListener('click', () => {
        if (this.stage >= Rules.stages || !this.bossDefeated) return;
        if (Net.inRoom()) {
          if (Net.isHost()) Net.send({ type: 'next_stage' });
        } else {
          this.stage += 1;
          this.seed = Math.floor(Math.random() * 1e9);
          this.difficulty = this.getDifficultySummary();
          this.startRun(this.stage, this.seed, this.difficulty);
        }
      });
      $('btnEndRetry').addEventListener('click', () => {
        if (Net.inRoom()) {
          if (Net.isHost()) Net.send({ type: 'start_game' });
          else this.toast('Chờ chủ phòng chơi lại!', 'warn');
        } else {
          this.stage = 1;
          this.seed = Math.floor(Math.random() * 1e9);
          this.difficulty = this.getDifficultySummary();
          this.startRun(this.stage, this.seed, this.difficulty);
        }
      });
      $('btnEndLobby').addEventListener('click', backToLobby);
    },

    bindInput() {
      window.addEventListener('blur', () => {
        this.keys = {};
        this.mouseDown = false;
      });
      window.addEventListener('keydown', (e) => {
        if (Net.paused()) return;
        if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
        const k = e.key.toLowerCase();
        this.keys[k] = true;

        if (this.mode === 'playing') {
          if (k === 'tab' || k === 'i') {
            e.preventDefault();
            this.toggleInvModal();
          } else if (k === 'm') {
            Sound.muted = !Sound.muted;
            $('btnMute').textContent = Sound.muted ? '🔇' : '🔊';
          } else if (k === 'q' && !this.showInvModal) {
            this.tryCastSkill(1);
          } else if ((k === ' ' || k === 'shift') && !this.showInvModal) {
            e.preventDefault();
            this.tryCastSkill(2);
          } else if (k === 'e' && !this.showInvModal) {
            this.tryInteract();
          }
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.key.toLowerCase()] = false;
      });

      this.canvas.addEventListener('mousemove', (e) => {
        const rect = this.canvas.getBoundingClientRect();
        this.mouseScreenX = ((e.clientX - rect.left) / rect.width) * VIEW_W;
        this.mouseScreenY = ((e.clientY - rect.top) / rect.height) * VIEW_H;
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (this.mode !== 'playing' || this.showInvModal || Net.paused()) return;
        Sound.unlock();
        if (e.button === 0) this.mouseDown = true;
        if (e.button === 2) this.tryCastSkill(1);
      });

      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) this.mouseDown = false;
      });

      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    },

    bindNet() {
      Net.on('room_joined', (msg) => {
        this.isSolo = false;
        this.toast(`Đã vào phòng ${msg.room.code}!`, 'good');
        this.showScreen('lobby');
        this.addChatLine('', `Đã kết nối phòng ${msg.room.code} (tối đa 4 người).`, true);
      });
      Net.on('rooms_list', (msg) => {
        this.renderOpenRooms(msg.rooms || []);
      });
      Net.on('room_update', (msg) => {
        if (this.mode === 'lobby') this.renderLobby();
        if (this.mode === 'playing' && msg.leftId) {
          this.players = this.players.filter(p => p.id !== msg.leftId);
          this.toast('Một đồng đội đã rời trận.', 'warn');
        }
      });
      Net.on('room_resumed', ({ room }) => {
        if (room.state === 'lobby') this.showScreen('lobby');
        else if (this.seed !== room.seed) this.startRun(room.stage, room.seed, room.difficulty);
        this.syncTimer = this.enemySyncTimer = 1;
        this.toast('Đã kết nối lại với phòng!', 'good');
      });
      Net.on('room_lost', () => {
        this.showScreen('title');
        this.toast('Không thể kết nối lại. Hãy tạo phòng hoặc nhập mã mới.', 'warn');
      });
      Net.on('error', (msg) => {
        this.toast(msg.message || 'Lỗi kết nối', 'warn');
        Sound.play('error');
      });
      Net.on('chat', (msg) => this.addChatLine(msg.name, msg.text, false));
      Net.on('game_start', (msg) => {
        this.stage = msg.room.stage || 1;
        this.seed = msg.room.seed;
        this.difficulty = msg.room.difficulty || this.getDifficultySummary();
        this.startRun(this.stage, this.seed, this.difficulty);
      });
      Net.on('stage_change', (msg) => {
        this.stage = msg.room.stage;
        this.seed = msg.room.seed;
        this.difficulty = msg.room.difficulty || this.getDifficultySummary();
        this.startRun(this.stage, this.seed, this.difficulty);
      });
      Net.on('returned_lobby', msg => {
        this.showScreen('lobby');
        if (msg.leftId) this.toast('Chủ phòng đã mất kết nối. Hãy bắt đầu ván mới.', 'warn');
      });

      Net.on('relay', (msg) => {
        if (this.mode !== 'playing' || (msg.seed !== undefined && msg.seed !== this.seed)) return;
        const { fromId, event, data } = msg;
        const peer = this.players.find((p) => p.id === fromId);

        if (event === 'player_state' && peer && !peer.isLocal) {
          this.applyPeerState(peer, data);
          if (fromId === Net.room.hostId && Array.isArray(data.bots)) {
            for (const state of data.bots) {
              const bot = this.players.find(p => p.isBot && p.id === state.id);
              if (bot) this.applyPeerState(bot, state);
            }
          }
          if (data.visual) peer.visual = data.visual;
          if (data.weaponRarity) peer.weaponRarity = data.weaponRarity;
        } else if (event === 'player_attack' && peer && !peer.isLocal) {
          this.performWeaponAttack(peer, data.angle, true);
        } else if (event === 'player_skill' && peer && !peer.isLocal) {
          peer.activeElement = data.element || peer.activeElement;
          SkillSystem.castSkill(this, peer, data.slotNum, data.angle);
        } else if (event === 'enemy_sync' && !Net.isHost()) {
          this.applyEnemySnapshot(data);
        } else if (event === 'enemy_hit' && Net.isHost()) {
          const e = this.enemies.find((en) => en.id === data.enemyId);
          if (e) this.damageEnemy(e, data.dmg, data.element, fromId, data.isCrit, true);
        } else if (event === 'seal_sync' && !Net.isHost()) {
          const s = this.seals.find((x) => x.id === data.id);
          if (s) {
            s.progress = data.progress;
            if (!s.activated && data.activated) {
              s.activated = true;
              this.applySealReward(s, false);
            }
          }
        } else if (event === 'hunt_progress' && fromId === Net.room.hostId) {
          this.stageKills = data.count;
        } else if (event === 'boss_awake' && !Net.isHost()) {
          this.bossAwakened = true;
          this.toast('⚔ Hoàn thành nhiệm vụ! Trùm đã thức tỉnh!', 'warn');
        } else if (event === 'break_prop') {
          const b = this.breakables.find((x) => x.id === data.id);
          if (b && !b.broken) {
            b.broken = true;
            this.spawnBurst(b.x, b.y, '#b45309', 8);
          }
        } else if (event === 'chest_open') {
          const ch = this.chests.find((c) => c.id === data.chestId);
          if (ch && !ch.opened) {
            ch.opened = true;
            this.spawnBurst(ch.x, ch.y, RARITIES[ch.rarity].bg, 14);
            Sound.play('chest');
            if (data.item) this.spawnGroundItem(ch.x, ch.y + 12, data.item, false);
          }
        } else if (event === 'chest_spawn' && !Net.isHost()) {
          this.chests.push(data.chest);
        } else if (event === 'loot_spawn' && !Net.isHost()) {
          this.spawnGroundItem(data.x, data.y, data.item, false);
        } else if (event === 'loot_pickup') {
          this.lootItems = this.lootItems.filter((li) => li.item.uid !== data.uid);
        } else if (event === 'portal_spawn') {
          this.portal = { x: data.x, y: data.y, r: 16 };
          this.bossDefeated = true;
        }
      });
    },

    // ---------------- Lobby Rendering ----------------
    renderRarityLegend(tier = this.selectedTier) {
      const row = $('rarityLegendRow');
      row.innerHTML = '';
      for (const rid of RARITY_ORDER) {
        const r = RARITIES[rid];
        const chip = document.createElement('span');
        chip.className = 'rar-chip';
        chip.style.background = r.bg;
        chip.style.color = r.text;
        chip.style.borderColor = r.border;
        chip.textContent = `${r.name} (${Rules.tiers[tier].rates[r.order]}%)`;
        row.appendChild(chip);
      }
    },

    renderLobby() {
      const st = Items.computePlayerStats(this.profile.classId, this.profile.level, this.profile.equipped);
      const cls = CLASSES[this.profile.classId];
      const el = ELEMENTS[st.activeElement] || ELEMENTS.none;

      $('lobbyModeBadge').textContent = Net.inRoom() ? `CO-OP (${Net.room.players.length}/4)` : 'SOLO';
      $('lobbyModeBadge').className = `badge ${Net.inRoom() ? 'coop' : ''}`;
      $('lhLevel').textContent = this.profile.level;
      $('lhGold').textContent = this.profile.gold;

      const inRoom = Net.inRoom();
      $('roomCodeBox').classList.toggle('hidden', !inRoom);
      $('lobbyChatBox').classList.toggle('hidden', !inRoom);
      if (inRoom) {
        $('roomCodeText').textContent = Net.room.code;
        $('inviteUrlText').textContent = `Link mời: ${this.getInviteUrl(Net.room.code)}`;
      }

      $('previewClassName').textContent = `${this.profile.name} • ${cls.name}`;
      $('previewWeaponLabel').textContent = `Vũ khí: ${cls.weaponLabel} • ${cls.specialtyLabel}`;
      const elBadge = $('previewElementBadge');
      elBadge.textContent = `${el.icon} Thuộc tính: ${el.name}`;
      elBadge.style.borderColor = el.color;
      elBadge.style.color = el.color;

      const setBadge = $('previewSetBadge');
      if (setBadge) {
        if (st.awakenedSet) {
          setBadge.textContent = `★ ${st.awakenedSet.def.icon} ${st.awakenedSet.def.name} (4/4 THỨC TỈNH)`;
          setBadge.style.borderColor = st.awakenedSet.def.color;
          setBadge.style.color = st.awakenedSet.def.color;
        } else if (st.activeSet) {
          setBadge.textContent = `${st.activeSet.def.icon} ${st.activeSet.def.name} (${st.activeSet.count}/4)`;
          setBadge.style.borderColor = st.activeSet.def.color;
          setBadge.style.color = st.activeSet.def.color;
        } else {
          setBadge.textContent = 'Chưa kích hoạt Set (mặc ≥2 món cùng bộ)';
          setBadge.style.borderColor = '#475569';
          setBadge.style.color = '#94a3b8';
        }
      }

      const cg = $('classGrid');
      cg.innerHTML = '';
      for (const cid of CLASS_KEYS) {
        const c = CLASSES[cid];
        const card = document.createElement('button');
        card.className = `class-card ${this.profile.classId === cid ? 'selected' : ''}`;
        card.innerHTML = `
          <div class="cc-head" style="color:${c.color}"><span>${c.name}</span><span>${c.weaponType === 'sword' ? '⚔' : c.weaponType === 'axe' ? '🪓' : c.weaponType === 'bow' ? '🏹' : '🪄'}</span></div>
          <div class="cc-spec">${c.specialtyLabel}</div>
          <div class="cc-desc">${c.desc}</div>
        `;
        card.onclick = () => {
          Sound.play('equip');
          this.switchClass(cid);
        };
        cg.appendChild(card);
      }

      const pg = $('presetGrid');
      pg.innerHTML = '';
      for (const p of LOADOUT_PRESETS) {
        const btn = document.createElement('button');
        btn.className = `preset-btn ${this.profile.presetId === p.id ? 'selected' : ''}`;
        btn.innerHTML = `<b>${p.name}</b><span>${p.desc}</span>`;
        btn.onclick = () => {
          Sound.play('equip');
          this.applyStarterPreset(p.id);
        };
        pg.appendChild(btn);
      }

      const skWrap = $('lobbySkillCards');
      skWrap.innerHTML = '';
      for (const sNum of [1, 2]) {
        const sk = SkillSystem.getSkillMeta(this.profile.classId, sNum, st.activeElement);
        const keyLabel = sNum === 1 ? 'Q / Chuột phải' : 'Space / Shift';
        const div = document.createElement('div');
        div.className = 'lsk-card';
        div.style.borderLeftColor = el.color;
        div.innerHTML = `
          <div class="lsk-top">
            <span>${el.icon} [${keyLabel}] ${sk.name}</span>
            <span style="color:#93c5fd">${sk.mp} MP • ${sk.cd}s</span>
          </div>
          <div class="lsk-desc">${sk.desc}</div>
        `;
        skWrap.appendChild(div);
      }

      const sq = $('squadSlots');
      sq.innerHTML = '';
      const members = [];
      if (inRoom) {
        for (const p of Net.room.players) members.push({ ...p, kind: 'player', isSelf: p.id === Net.selfId });
        for (const b of Net.room.bots) members.push({ ...b, kind: 'bot', level: this.profile.level, element: 'none' });
      } else {
        members.push({
          id: 'self', name: this.profile.name, classId: this.profile.classId,
          level: this.profile.level, gearScore: st.gearScore, element: st.activeElement,
          kind: 'player', isSelf: true, isHost: true,
        });
        for (const b of this.localBots) members.push({ ...b, kind: 'bot', level: this.profile.level, element: 'none' });
      }

      for (let i = 0; i < MAX_PLAYERS; i++) {
        const m = members[i];
        const card = document.createElement('div');
        if (m) {
          const mc = CLASSES[m.classId] || CLASSES.knight;
          const mel = ELEMENTS[m.element || 'none'] || ELEMENTS.none;
          card.className = `squad-slot filled ${m.isSelf ? 'self' : ''}`;
          card.innerHTML = `
            <div class="sq-name" style="color:${mc.color}">${m.isHost ? '👑 ' : m.kind === 'bot' ? '🤖 ' : ''}${escapeText(m.name)}</div>
            <div class="sq-meta">${mc.name} • Lv.${m.level || 1} • ${mel.icon} ${mel.name}</div>
            <div class="sq-meta">${m.kind === 'bot' ? 'Đồng đội AI' : `LC: ${m.gearScore || 0}`}</div>
          `;
        } else {
          card.className = 'squad-slot';
          card.innerHTML = `<div class="sq-empty">Slot ${i + 1} trống</div>`;
        }
        sq.appendChild(card);
      }

      const canHost = !inRoom || Net.isHost();
      $('btnAddBot').disabled = !canHost || members.length >= MAX_PLAYERS;
      $('btnRemoveBot').disabled = !canHost || (inRoom ? Net.room.bots.length === 0 : this.localBots.length === 0);
      $('btnStartDungeon').disabled = !canHost;
      $('btnStartDungeon').textContent = canHost ? '🏰 BẮT ĐẦU VÁN' : '⏳ Chờ chủ phòng bắt đầu...';

      const diff = this.getDifficultySummary(1);
      $('runTier').value = diff.tier;
      $('runTier').disabled = !canHost;
      $('lobbyDiffLabel').textContent = 'Sức mạnh quái ×' + diff.factor.toFixed(2);
      this.renderRarityLegend(diff.tier);

      $('statHp').textContent = st.maxHp;
      $('statHpBreak').textContent = `${st.baseHp}+${Math.max(0, st.maxHp - st.baseHp)}`;
      $('statMp').textContent = st.maxMp;
      $('statMpBreak').textContent = `${st.baseMp}+${Math.max(0, st.maxMp - st.baseMp)}`;
      $('statAtk').textContent = st.atk;
      $('statDef').textContent = st.def;
      $('statSpd').textContent = st.speed;
      $('statCrit').textContent = `${st.crit}%`;

      const needXp = xpForLevel(this.profile.level);
      $('xpLevelText').textContent = `Lv.${this.profile.level}`;
      $('xpValText').textContent = `${this.profile.xp} / ${needXp} XP`;
      $('gearScoreText').textContent = st.gearScore;
      $('xpFill').style.width = `${Math.min(100, (this.profile.xp / needXp) * 100)}%`;

      this.renderGearPanels('equippedGrid', 'inventoryGrid', 'itemInspector', false);
      $('invCount').textContent = this.profile.inventory.length;
    },

    switchClass(classId) {
      if (this.profile.classId === classId) return;
      this.profile.classId = classId;
      const newStarter = Items.makeStarterGear(classId, this.profile.presetId || 'standard');
      for (const slot of SLOT_KEYS) {
        const cur = this.profile.equipped[slot];
        if (!cur || cur.uid.startsWith('start_')) {
          this.profile.equipped[slot] = newStarter[slot];
        } else if (slot === 'weapon' && cur.weaponType !== CLASSES[classId].weaponType) {
          this.profile.inventory.unshift(cur);
          this.profile.equipped.weapon = newStarter.weapon;
        }
      }
      Items.saveProfile(this.profile);
      this.renderLobby();
      this.pushProfileToNet();
    },

    applyStarterPreset(presetId) {
      this.profile.presetId = presetId;
      const newStarter = Items.makeStarterGear(this.profile.classId, presetId);
      for (const slot of SLOT_KEYS) {
        const cur = this.profile.equipped[slot];
        if (cur && !cur.uid.startsWith('start_')) {
          this.profile.inventory.unshift(cur);
        }
        this.profile.equipped[slot] = newStarter[slot];
      }
      Items.saveProfile(this.profile);
      this.renderLobby();
      this.pushProfileToNet();
    },

    renderGearPanels(eqId, invId, insId, isModal) {
      const eqEl = $(eqId);
      const invEl = $(invId);
      const insEl = $(insId);
      eqEl.innerHTML = '';
      invEl.innerHTML = '';

      for (const slot of SLOT_KEYS) {
        const item = this.profile.equipped[slot];
        const tile = this.makeItemTile(item, slot, true);
        tile.onclick = () => {
          if (!item) return;
          this.selectedItemUid = item.uid;
          this.selectedItemSource = 'eq';
          if (isModal) this.renderGearPanels(eqId, invId, insId, true);
          else this.renderLobby();
        };
        eqEl.appendChild(tile);
      }

      for (const item of this.profile.inventory) {
        const tile = this.makeItemTile(item, item.slot, false);
        tile.onclick = () => {
          this.selectedItemUid = item.uid;
          this.selectedItemSource = 'inv';
          if (isModal) this.renderGearPanels(eqId, invId, insId, true);
          else this.renderLobby();
        };
        invEl.appendChild(tile);
      }

      let selItem = null;
      if (this.selectedItemSource === 'inv') {
        selItem = this.profile.inventory.find((i) => i.uid === this.selectedItemUid);
      } else {
        for (const s of SLOT_KEYS) {
          if (this.profile.equipped[s]?.uid === this.selectedItemUid) {
            selItem = this.profile.equipped[s];
            break;
          }
        }
      }

      if (!selItem) {
        insEl.classList.add('hidden');
        return;
      }
      insEl.classList.remove('hidden');
      const r = RARITIES[selItem.rarity] || RARITIES.common;
      const el = ELEMENTS[selItem.element || 'none'] || ELEMENTS.none;
      const classMatch = selItem.classTag === this.profile.classId;
      const stParts = [];
      if (selItem.stats.hp) stParts.push(`+${selItem.stats.hp} HP`);
      if (selItem.stats.mp) stParts.push(`+${selItem.stats.mp} Mana`);
      if (selItem.stats.atk) stParts.push(`+${selItem.stats.atk} Công`);
      if (selItem.stats.def) stParts.push(`+${selItem.stats.def} Thủ`);
      if (selItem.stats.speed) stParts.push(`+${selItem.stats.speed} Tốc`);
      if (selItem.stats.crit) stParts.push(`+${selItem.stats.crit}% CM`);

      const setInfo = selItem.setId && SETS[selItem.setId] ? SETS[selItem.setId] : null;
      const setCount = setInfo ? ((this.computeLocalStats().setCounts?.[selItem.setId]) || 0) : 0;
      insEl.style.borderColor = r.bg;
      insEl.innerHTML = `
        <div class="ins-head">
          <div class="ins-name" style="color:${selItem.rarity === 'common' ? '#f8fafc' : r.bg}">${escapeText(selItem.name)}</div>
          <span class="rar-chip" style="background:${r.bg};color:${r.text};border-color:${r.border}">${r.name}</span>
        </div>
        <div class="ins-meta">
          <span>Loại: <b>${SLOTS[selItem.slot].name}</b></span>
          <span>Hệ: <b style="color:${el.color}">${el.icon} ${el.name}</b></span>
          <span>Lực chiến: <b>${selItem.powerScore}</b></span>
        </div>
        <div class="ins-stats">Chỉ số: ${stParts.join(' • ') || 'Không có'}</div>
        ${setInfo ? `<div class="ins-bonus" style="color:${setInfo.color}">${setInfo.icon} ${setInfo.name} (${setCount}/4) — 2 món: ${setInfo.bonus2Label} • 4 món: ${setInfo.bonus4Label}</div>` : ''}
        <div class="ins-bonus ${classMatch ? '' : 'off'}">
          ${classMatch ? '★ Khớp Class' : `Dành riêng ${CLASSES[selItem.classTag].name}`}: ${selItem.classBonusLabel}
        </div>
        <div class="ins-actions"></div>
      `;

      const acts = insEl.querySelector('.ins-actions');
      if (this.selectedItemSource === 'inv') {
        const equipBtn = document.createElement('button');
        equipBtn.className = 'px-btn small primary';
        equipBtn.textContent = 'Trang bị';
        equipBtn.onclick = () => this.equipFromInventory(selItem.uid);
        acts.appendChild(equipBtn);

        const sellBtn = document.createElement('button');
        sellBtn.className = 'px-btn small gold';
        sellBtn.textContent = `Bán (+${selItem.sellValue} vàng)`;
        sellBtn.onclick = () => this.sellFromInventory(selItem.uid);
        acts.appendChild(sellBtn);
      } else {
        const tag = document.createElement('span');
        tag.style.color = '#86efac';
        tag.style.fontSize = '11px';
        tag.textContent = '✓ Đang trang bị trên người';
        acts.appendChild(tag);
      }
    },

    makeItemTile(item, slot, isEquipped) {
      const div = document.createElement('div');
      if (!item) {
        div.className = `item-tile ${isEquipped ? 'equipped-slot' : ''}`;
        div.innerHTML = `<span class="slot-lbl">${SLOTS[slot].name}</span>`;
        return div;
      }
      const r = RARITIES[item.rarity] || RARITIES.common;
      const el = ELEMENTS[item.element || 'none'] || ELEMENTS.none;
      const selected = item.uid === this.selectedItemUid;
      div.className = `item-tile ${isEquipped ? 'equipped-slot' : ''} ${item.rarity === 'common' ? 'common-bg' : ''} ${selected ? 'selected' : ''}`;
      div.style.background = r.bg;
      div.style.borderColor = selected ? '#fde047' : r.border;
      div.style.color = r.text;

      const img = document.createElement('img');
      img.src = Sprites.getItemIconDataUrl(item);
      div.appendChild(img);

      if (isEquipped) {
        const lbl = document.createElement('span');
        lbl.className = 'slot-lbl';
        lbl.textContent = SLOTS[slot].name;
        div.appendChild(lbl);
      }
      if (item.element && item.element !== 'none') {
        const ed = document.createElement('span');
        ed.className = 'el-dot';
        ed.textContent = el.icon;
        div.appendChild(ed);
      }
      return div;
    },

    equipFromInventory(uid) {
      const idx = this.profile.inventory.findIndex((i) => i.uid === uid);
      if (idx === -1) return;
      const item = this.profile.inventory[idx];
      const prev = this.profile.equipped[item.slot];
      this.profile.equipped[item.slot] = item;
      this.profile.inventory.splice(idx, 1);
      if (prev) this.profile.inventory.unshift(prev);
      Items.saveProfile(this.profile);
      Sound.play('equip');
      this.toast(`Đã mặc ${item.name}`, 'good');

      if (this.localPlayer) {
        const st = this.computeLocalStats();
        const hpRatio = this.localPlayer.hp / this.localPlayer.maxHp;
        const mpRatio = this.localPlayer.mp / this.localPlayer.maxMp;
        this.localPlayer.stats = st;
        this.localPlayer.maxHp = st.maxHp;
        this.localPlayer.maxMp = st.maxMp;
        this.localPlayer.hp = Math.max(1, Math.min(st.maxHp, Math.round(st.maxHp * hpRatio)));
        this.localPlayer.mp = Math.max(0, Math.min(st.maxMp, Math.round(st.maxMp * mpRatio)));
        this.localPlayer.activeElement = st.activeElement;
        this.refreshHud();
      }
      this.selectedItemSource = 'eq';
      this.pushProfileToNet();
      if (this.showInvModal) this.renderInvModal();
      else this.renderLobby();
    },

    sellFromInventory(uid) {
      const idx = this.profile.inventory.findIndex((i) => i.uid === uid);
      if (idx === -1) return;
      const [item] = this.profile.inventory.splice(idx, 1);
      this.profile.gold += item.sellValue;
      Items.saveProfile(this.profile);
      Sound.play('pickup');
      this.toast(`Đã bán ${item.name} (+${item.sellValue} vàng)`, 'gold');
      this.selectedItemUid = null;
      if (this.showInvModal) this.renderInvModal();
      else this.renderLobby();
    },

    toggleInvModal(force) {
      const next = typeof force === 'boolean' ? force : !this.showInvModal;
      this.showInvModal = next;
      $('invModal').classList.toggle('hidden', !next);
      if (next) this.renderInvModal();
    },

    renderInvModal() {
      const st = this.computeLocalStats();
      $('modalLevel').textContent = this.profile.level;
      $('modalStatsLine').textContent = `HP: ${st.maxHp} (${st.baseHp}+${Math.max(0, st.maxHp - st.baseHp)}) • Mana: ${st.maxMp} (${st.baseMp}+${Math.max(0, st.maxMp - st.baseMp)}) • Công: ${st.atk} • Thủ: ${st.def} • Tốc: ${st.speed} • CM: ${st.crit}% • Hệ: ${ELEMENTS[st.activeElement].name}`;
      this.renderGearPanels('modalEquippedGrid', 'modalInventoryGrid', 'modalItemInspector', true);
    },

    // ---------------- Start Dungeon Run ----------------
    startRun(stage, seed, difficulty) {
      this.stage = stage;
      this.seed = seed;
      this.syncTimer = this.enemySyncTimer = 1;
      this.difficulty = difficulty?.tier ? difficulty : this.getDifficultySummary();
      this.dungeon = DungeonGen.generateDungeon(stage, seed);

      this.enemies = [];
      this.projectiles = [];
      this.slashes = [];
      this.rings = [];
      this.hazards = [];
      this.particles = [];
      this.texts = [];
      this.lootItems = [];
      this.orbs = [];
      this.portal = null;
      this.bossAwakened = false;
      this.bossDefeated = false;
      this.sealBuffs = { dmgMult: 1, mpRegenMult: 1, speedBonus: 0, critBonus: 0 };

      this.seals = this.dungeon.seals.map((s) => ({ ...s }));
      this.breakables = this.dungeon.breakables.map((b) => ({ ...b }));

      if (stage === 1) {
        this.runSeed = seed;
        this.runKills = 0;
        this.runLoot = 0;
        this.runGold = 0;
        this.runXp = 0;
      }

      this.chests = this.dungeon.chestSpawns.map((cs) => ({
        ...cs,
        rarity: Items.rollRarity(this.difficulty.tier, cs.rngVal),
      }));

      this.players = [];
      const spawn = this.dungeon.spawnRoom;
      const offsets = [[0, 26], [-24, 18], [24, 18], [0, -28]];

      const makeEntity = (id, name, classId, isLocal, isBot, slot, level, stats) => ({
        id, name, classId, isLocal, isBot, slot, level, stats,
        x: spawn.cx + offsets[slot % 4][0],
        y: spawn.cy + offsets[slot % 4][1],
        tx: spawn.cx + offsets[slot % 4][0],
        ty: spawn.cy + offsets[slot % 4][1],
        radius: 6,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        mp: stats.maxMp,
        maxMp: stats.maxMp,
        activeElement: stats.activeElement || 'none',
        aimAngle: 0,
        atkCd: 0,
        comboStep: 0,
        comboReset: 0,
        swingAnim: 0,
        cd: { 1: 0, 2: 0 },
        invuln: 0,
        shieldTimer: 0,
        shieldPower: 0,
        spinTimer: 0,
        spinTick: 0,
        spinElement: 'none',
        dashTimer: 0,
        dashVx: 0,
        dashVy: 0,
        speedBoostTimer: 0,
        moving: false,
        down: false,
        aiSkillCd: 2.5,
      });

      const localStats = Items.computePlayerStats(this.profile.classId, this.profile.level, this.profile.equipped);
      if (Net.inRoom()) {
        Net.room.players.forEach((p, idx) => {
          const isMe = p.id === Net.selfId;
          const st = isMe
            ? localStats
            : {
                maxHp: p.maxHp || 100, maxMp: p.maxMp || 100, baseHp: 100, baseMp: 100,
                atk: 14 + (p.level - 1) * 2, def: 3, speed: 86, crit: 12,
                gearScore: p.gearScore || 10, activeElement: p.element || 'none',
              };
          const ent = makeEntity(p.id, p.name, p.classId, isMe, false, idx, p.level || 1, st);
          this.players.push(ent);
          if (isMe) this.localPlayer = ent;
        });
        Net.room.bots.forEach((b, i) => {
          const idx = Net.room.players.length + i;
          const st = this.makeBotStats(b.classId, this.difficulty.avgLevel);
          this.players.push(makeEntity(b.id, b.name, b.classId, false, true, idx, Math.round(this.difficulty.avgLevel), st));
        });
      } else {
        const me = makeEntity('self', this.profile.name, this.profile.classId, true, false, 0, this.profile.level, localStats);
        this.players.push(me);
        this.localPlayer = me;
        this.localBots.forEach((b, i) => {
          const st = this.makeBotStats(b.classId, this.profile.level);
          this.players.push(makeEntity(b.id, b.name, b.classId, false, true, i + 1, this.profile.level, st));
        });
      }

      // Populate patrolling guardians around the open citadel (NOT locked behind doors!)
      if (Net.isHost()) {
        for (const r of this.dungeon.rooms) {
          const count = this.guardCount(r);
          this.spawnMonstersInRoom(r, count);
        }
      }

      this.setupObjective(this.difficulty.objective || Rules.objectiveFor(this.runSeed, stage));
      this.camX = this.localPlayer.x - VIEW_W / 2;
      this.camY = this.localPlayer.y - VIEW_H / 2;

      this.showScreen('playing');
      this.refreshHud();
      this.toast('Triệu hồi trùm • ' + this.objectiveText(), 'gold');
    },

    setupObjective(kind) {
      this.stageKills = 0;
      const guards = this.dungeon.rooms.reduce((sum, r) => sum + this.guardCount(r), 0);
      const tasks = {
        seals: { seals: this.seals.length },
        hunt: { kills: Math.min(guards, 6 + this.stage) },
        treasure: { chests: Math.min(2, this.chests.length) },
        ritual: { seals: 1, kills: Math.min(guards, 5) },
      };
      this.objective = tasks[kind];
      if (!this.chests.length && kind === 'treasure') this.objective = tasks.hunt;
    },

    guardCount(room) {
      if (room.type === 'spawn' || room.type === 'boss') return 0;
      return room.type === 'seal' ? 3 : room.type === 'treasure' ? 1 : 2;
    },

    objectiveSteps() {
      const labels = { kills: 'Hạ quái', seals: 'Kích hoạt ấn', chests: 'Mở rương' };
      const steps = [];
      for (const [kind, target] of Object.entries(this.objective)) {
        const count = kind === 'kills' ? this.stageKills : kind === 'seals'
          ? this.seals.filter(s => s.activated).length : this.chests.filter(c => c.opened).length;
        if (count < target) steps.push({ kind, text: labels[kind] + ' ' + count + '/' + target });
      }
      return steps;
    },

    objectiveText() {
      return this.objectiveSteps().map(step => step.text).join(' • ') || 'Đang gọi trùm…';
    },

    makeBotStats(classId, level) {
      const cls = CLASSES[classId] || CLASSES.knight;
      return {
        maxHp: Math.round((cls.baseHp + (level - 1) * 10) * 1.1),
        maxMp: cls.baseMp + (level - 1) * 8,
        atk: Math.round((cls.baseAtk + (level - 1) * 2) * 0.85),
        def: cls.baseDef + 2,
        speed: cls.baseSpeed - 4,
        crit: cls.baseCrit,
        activeElement: 'none',
      };
    },

    // ---------------- Combat & Effects ----------------
    screenShake(mag = 2.5, dur = 0.14) {
      if (this.lowFx) return;
      this.shakeMag = Math.max(this.shakeMag, mag);
      this.shakeTime = Math.max(this.shakeTime, dur);
    },

    addText(x, y, text, color = '#ffffff', big = false) {
      this.texts.push({ x, y, vy: -28, text: String(text), color, life: 0.85, maxLife: 0.85, big });
    },

    spawnBurst(x, y, color, count = 6) {
      const n = this.lowFx ? Math.max(2, Math.floor(count / 2)) : count;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 25 + Math.random() * 68;
        this.particles.push({
          x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
          color, size: Math.random() < 0.4 ? 3 : 2,
          life: 0.25 + Math.random() * 0.3, maxLife: 0.55,
        });
      }
    },

    addRingEffect(x, y, maxR, color, dur = 0.35) {
      this.rings.push({ x, y, r: 4, maxR, color, life: dur, maxLife: dur });
    },

    spawnProjectile(proj) {
      this.projectiles.push({ id: this.entityIdCounter++, hitSet: new Set(), ...proj });
    },

    nudgePlayer(p, dx, dy) {
      // Smooth axis-separated step with automatic wall un-stuck safety
      const steps = 3;
      for (let i = 0; i < steps; i++) {
        const nx = p.x + dx / steps;
        const ny = p.y + dy / steps;
        if (!this.dungeon.isCircleBlocked(nx, p.y, p.radius)) p.x = nx;
        if (!this.dungeon.isCircleBlocked(p.x, ny, p.radius)) p.y = ny;
      }
      this.dungeon.pushOutOfWall(p);
    },

    healPlayer(p, amount) {
      if (!p || p.down || amount <= 0) return;
      const before = p.hp;
      p.hp = Math.min(p.maxHp, p.hp + amount);
      const gained = Math.round(p.hp - before);
      if (gained > 0) {
        this.addText(p.x, p.y - 10, `+${gained}`, '#4ade80');
        this.spawnBurst(p.x, p.y, '#4ade80', 4);
      }
    },

    smashBreakable(b) {
      if (b.broken) return;
      b.broken = true;
      this.spawnBurst(b.x, b.y, b.kind === 'barrel' ? '#92400e' : '#ca8a04', 9);
      Sound.play('hit');
      if (Net.inRoom()) Net.relay('break_prop', { id: b.id });
      const roll = Math.random();
      if (roll < 0.35) {
        this.orbs.push({ x: b.x, y: b.y, kind: Math.random() < 0.5 ? 'hp' : 'mp', val: 14, life: 18 });
      } else if (roll < 0.72) {
        const g = 3 + Math.floor(Math.random() * 5) + this.stage;
        this.grantXpAndGold(2, g);
        this.addText(b.x, b.y - 6, `+${g}g`, '#fde047');
      }
    },

    performWeaponAttack(p, angle, fromNet = false) {
      const cls = CLASSES[p.classId];
      const el = p.activeElement || 'none';
      const elCol = el === 'none' ? cls.accent : ELEMENTS[el].color;

      p.swingAnim = 0.16;

      // 3-hit melee combo cadence!
      let comboMult = 1;
      let isFinisher = false;
      if (cls.attackKind === 'melee_slash' || cls.attackKind === 'melee_cleave') {
        p.comboStep = ((p.comboStep || 0) % 3) + 1;
        p.comboReset = 1.05;
        if (p.comboStep === 3) {
          comboMult = 1.38;
          isFinisher = true;
        }
      }

      if (!fromNet && p.isLocal) {
        p.atkCd = cls.attackCooldown * (isFinisher ? 1.15 : 1);
        Sound.play(cls.weaponType === 'axe' ? 'axe' : cls.weaponType === 'bow' ? 'bow' : cls.weaponType === 'staff' ? 'magic' : 'slash');
        if (Net.inRoom()) Net.relay('player_attack', { angle });
      }

      if (cls.attackKind === 'melee_slash' || cls.attackKind === 'melee_cleave') {
        const range = cls.attackRange + (isFinisher ? 8 : 0);
        const arc = cls.attackArc + (isFinisher ? 0.65 : 0);
        this.slashes.push({ x: p.x, y: p.y, angle, arc, range, color: isFinisher ? '#fde047' : elCol, life: 0.16, maxLife: 0.16 });
        if (isFinisher) this.screenShake(1.6, 0.08);

        if (p.isLocal || (Net.isHost() && p.isBot)) {
          // Smash barrels/crates
          for (const b of this.breakables) {
            if (!b.broken && Math.hypot(b.x - p.x, b.y - p.y) <= range + 8) this.smashBreakable(b);
          }
          for (const e of this.enemies) {
            const dx = e.x - p.x;
            const dy = e.y - p.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= range + e.radius) {
              const ea = Math.atan2(dy, dx);
              let diff = ea - angle;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              if (Math.abs(diff) <= arc / 2 + 0.3) {
                const isCrit = Math.random() * 100 < p.stats.crit;
                const dmg = Math.round(p.stats.atk * comboMult * (isCrit ? 1.7 : 1));
                this.tryDamageEnemy(e, dmg, el, p.id, isCrit || isFinisher);
                if (p.isLocal) p.mp = Math.min(p.maxMp, p.mp + 3);
              }
            }
          }
        }
      } else {
        const spd = cls.weaponType === 'bow' ? 235 : 180;
        this.spawnProjectile({
          ownerId: p.id, friendly: true,
          x: p.x + Math.cos(angle) * 9, y: p.y + Math.sin(angle) * 9,
          vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd,
          dmg: p.stats.atk, radius: cls.weaponType === 'bow' ? 3 : 5,
          life: 1.05, pierce: 1, color: elCol, element: el,
          shape: cls.weaponType === 'bow' ? 'arrow' : 'orb',
        });
      }
    },

    tryCastSkill(slotNum) {
      const p = this.localPlayer;
      if (!p || p.down) return;
      const angle = Math.atan2(this.mouseWorldY - p.y, this.mouseWorldX - p.x);
      SkillSystem.castSkill(this, p, slotNum, angle);
    },

    aoeDamageEnemies(x, y, radius, dmg, element, ownerId, healPerHit = 0, knockback = false) {
      let hits = 0;
      for (const b of this.breakables) {
        if (!b.broken && Math.hypot(b.x - x, b.y - y) <= radius) this.smashBreakable(b);
      }
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        const dx = e.x - x;
        const dy = e.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist <= radius + e.radius) {
          hits++;
          this.tryDamageEnemy(e, dmg, element, ownerId, false);
          if (knockback && dist > 1) {
            const nx = e.x + (dx / dist) * 18;
            const ny = e.y + (dy / dist) * 18;
            if (!this.dungeon.isCircleBlocked(nx, ny, e.radius)) {
              e.x = nx;
              e.y = ny;
            }
          }
        }
      }
      if (healPerHit > 0 && hits > 0) {
        const pl = this.players.find((p) => p.id === ownerId);
        if (pl) this.healPlayer(pl, hits * healPerHit);
      }
    },

    tryDamageEnemy(enemy, dmg, element, ownerId, isCrit) {
      if (!enemy || enemy.hp <= 0) return;
      if (Net.inRoom() && !Net.isHost()) {
        this.addText(enemy.x, enemy.y - enemy.radius, dmg, isCrit ? '#fde047' : '#ffffff', isCrit);
        this.spawnBurst(enemy.x, enemy.y, isCrit ? '#fde047' : '#f8fafc', 3);
        enemy.flash = 0.08;
        Net.relay('enemy_hit', { enemyId: enemy.id, dmg, element, isCrit });
        Sound.play(isCrit ? 'crit' : 'hit');
        return;
      }
      this.damageEnemy(enemy, dmg, element, ownerId, isCrit, false);
    },

    damageEnemy(enemy, dmg, element, ownerId, isCrit, fromNet = false) {
      if (!enemy || enemy.hp <= 0) return;
      let finalDmg = dmg;
      // Armored Skeleton Knight blocks 35% physical/frontal damage!
      if (enemy.type === 'skeleton_knight' && (!element || element === 'none')) {
        finalDmg = Math.max(1, Math.round(dmg * 0.65));
      }
      enemy.hp -= finalDmg;
      enemy.flash = 0.1;

      if (!fromNet) Sound.play(isCrit ? 'crit' : 'hit');
      const col = isCrit ? '#fde047' : (element && element !== 'none' ? ELEMENTS[element].color : '#ffffff');
      this.addText(enemy.x + (Math.random() - 0.5) * 6, enemy.y - enemy.radius - 2, isCrit ? `${finalDmg}!` : finalDmg, col, isCrit);
      if (isCrit) this.screenShake(1.5, 0.08);
      if (element && element !== 'none') SkillSystem.applyElementalStatus(enemy, element, finalDmg, this, ownerId);
      // Pyro Set 2/4 bonus: basic hits always ignite!
      const owner = ownerId ? this.players.find((pl) => pl.id === ownerId) : null;
      if (owner?.stats?.activeSet?.id === 'pyro' && (!element || element === 'none')) {
        SkillSystem.applyElementalStatus(enemy, 'fire', finalDmg, this, ownerId);
      }

      if (enemy.hp <= 0) this.handleEnemyDeath(enemy);
    },

    handleEnemyDeath(e) {
      if (e.deathHandled) return;
      e.deathHandled = true;
      this.spawnBurst(e.x, e.y, e.color || '#f87171', e.isBoss ? 30 : 10);
      this.runKills++;
      if (!e.isBoss && Net.isHost() && !this.bossAwakened && this.objective.kills) {
        this.stageKills++;
        if (Net.inRoom()) Net.relay('hunt_progress', { count: this.stageKills });
      }
      this.grantXpAndGold(e.xp || 15, e.gold || 6);

      if (Math.random() < (e.isBoss ? 1 : 0.36)) {
        const orbKind = Math.random() < 0.55 ? 'mp' : 'hp';
        this.orbs.push({ x: e.x + 4, y: e.y, kind: orbKind, val: orbKind === 'hp' ? 14 : 18, life: 18 });
      }

      if (e.isBoss) {
        this.bossDefeated = true;
        Sound.play('boss_die');
        this.screenShake(5, 0.38);
        this.toast(`🏆 Đã hạ gục ${e.name}! Trang bị huyền bí rơi ra!`, 'gold');

        const dropCount = 2 + (Math.random() < 0.55 ? 1 : 0);
        for (let i = 0; i < dropCount; i++) {
          const rarity = Items.rollRarity(this.difficulty.tier);
          const item = Items.generateItem({
            rarity, stage: this.stage, tier: this.difficulty.tier,
            classTag: i === 0 ? this.profile.classId : null,
          });
          const a = (Math.PI * 2 * i) / dropCount;
          this.spawnGroundItem(e.x + Math.cos(a) * 22, e.y + Math.sin(a) * 14, item, true);
        }

        const r = this.dungeon.bossRoom;
        this.portal = { x: r.cx, y: r.cy - 20, r: 16 };
        if (Net.inRoom() && Net.isHost()) Net.relay('portal_spawn', { x: this.portal.x, y: this.portal.y });
      } else {
        Sound.play('enemy_die');
      }
    },

    grantXpAndGold(xp, gold) {
      this.profile.xp += xp;
      this.profile.gold += gold;
      this.runXp += xp;
      this.runGold += gold;
      let leveled = false;
      while (this.profile.xp >= xpForLevel(this.profile.level)) {
        this.profile.xp -= xpForLevel(this.profile.level);
        this.profile.level += 1;
        leveled = true;
      }
      if (leveled) {
        Sound.play('levelup');
        this.toast(`⬆ LÊN CẤP Lv.${this.profile.level}! Chỉ số nhân vật đã tăng!`, 'gold');
        if (this.localPlayer) {
          const st = this.computeLocalStats();
          this.localPlayer.level = this.profile.level;
          this.localPlayer.stats = st;
          this.localPlayer.maxHp = st.maxHp;
          this.localPlayer.maxMp = st.maxMp;
          this.localPlayer.hp = st.maxHp;
          this.localPlayer.mp = st.maxMp;
          this.spawnBurst(this.localPlayer.x, this.localPlayer.y, '#fde047', 22);
        }
        this.pushProfileToNet();
      }
      Items.saveProfile(this.profile);
    },

    spawnGroundItem(x, y, item, broadcast = true) {
      this.lootItems.push({ x, y, bob: Math.random() * Math.PI * 2, item });
      this.spawnBurst(x, y, RARITIES[item.rarity].bg, 8);
      if (broadcast && Net.inRoom() && Net.isHost()) Net.relay('loot_spawn', { x, y, item });
    },

    spawnMonstersInRoom(room, count) {
      const biome = this.dungeon.biome;
      const diffMult = this.difficulty.factor;
      for (let i = 0; i < count; i++) {
        const type = biome.enemies[Math.floor(Math.random() * biome.enemies.length)];
        const tpl = ENEMIES[type];
        let sx = room.cx;
        let sy = room.cy;
        for (let t = 0; t < 20; t++) {
          const rx = room.px + 28 + Math.random() * (room.pw - 56);
          const ry = room.py + 28 + Math.random() * (room.ph - 56);
          if (!this.dungeon.isCircleBlocked(rx, ry, tpl.radius + 3)) {
            sx = rx;
            sy = ry;
            break;
          }
        }
        this.enemies.push({
          id: this.entityIdCounter++,
          roomId: room.id,
          type,
          name: tpl.name,
          isBoss: false,
          x: sx, y: sy,
          radius: tpl.radius,
          hp: Math.round(tpl.hp * diffMult),
          maxHp: Math.round(tpl.hp * diffMult),
          dmg: Math.max(4, Math.round(tpl.dmg * (0.85 + diffMult * 0.22))),
          speed: tpl.speed,
          ai: tpl.ai,
          range: tpl.range || 120,
          cdBase: tpl.cd || 2.2,
          cd: 0.7 + Math.random() * 1.1,
          projColor: tpl.projColor || '#f87171',
          color: tpl.color,
          xp: Math.round(tpl.xp * (0.9 + this.stage * 0.15)),
          gold: Math.round(tpl.gold * (0.9 + this.stage * 0.15)),
          flash: 0,
          primeElement: null, primeTimer: 0,
          burnTimer: 0, burnDmg: 0,
          slowTimer: 0, freezeTimer: 0,
          stunTimer: 0, poisonTimer: 0, poisonDmg: 0, rootTimer: 0,
          dotTick: 0,
        });
        this.spawnBurst(sx, sy, '#e2e8f0', 4);
      }
    },

    spawnBoss() {
      if (this.bossAwakened) return;
      this.bossAwakened = true;
      const room = this.dungeon.bossRoom;
      const bossKey = this.dungeon.biome.boss;
      const tpl = BOSSES[bossKey] || BOSSES.skeleton_king;
      const diffMult = this.difficulty.factor;
      this.enemies.push({
        id: this.entityIdCounter++,
        roomId: room.id,
        type: bossKey,
        name: tpl.name,
        title: tpl.title,
        isBoss: true,
        x: room.cx, y: room.cy,
        radius: tpl.radius,
        hp: Math.round(tpl.hp * diffMult),
        maxHp: Math.round(tpl.hp * diffMult),
        dmg: Math.max(10, Math.round(tpl.dmg * (0.8 + diffMult * 0.24))),
        speed: tpl.speed,
        ai: 'boss',
        cd: 1.5,
        phase: 0,
        summoned: false,
        color: tpl.color,
        accent: tpl.accent,
        element: tpl.element,
        xp: Math.round(tpl.xp * (0.95 + this.stage * 0.2)),
        gold: Math.round(tpl.gold * (0.95 + this.stage * 0.2)),
        flash: 0,
        stagger: 0, ccImmuneTimer: 0, enraged: false,
        strafeDir: 1, strafeSwapTimer: 2.2,
        dashTimer: 0, dashVx: 0, dashVy: 0,
        telegraphTimer: 0, telegraphAngle: 0,
        primeElement: null, primeTimer: 0,
        burnTimer: 0, burnDmg: 0,
        slowTimer: 0, freezeTimer: 0,
        stunTimer: 0, poisonTimer: 0, poisonDmg: 0, rootTimer: 0,
        dotTick: 0,
      });
      Sound.play('door');
      this.screenShake(4.5, 0.35);
      this.toast(`⚔ Hoàn thành nhiệm vụ! TRÙM ${tpl.name} đã thức tỉnh!`, 'warn');
      if (Net.inRoom() && Net.isHost()) Net.relay('boss_awake', {});
    },

    applySealReward(seal, isHostSide = true) {
      Sound.play('levelup');
      this.addRingEffect(seal.x, seal.y, 70, ELEMENTS[seal.element].color, 0.5);
      this.spawnBurst(seal.x, seal.y, ELEMENTS[seal.element].color, 20);
      this.grantXpAndGold(45 + this.stage * 15, 22 + this.stage * 8);

      // Apply squad stage buff!
      if (seal.buffName.includes('Sát thương')) this.sealBuffs.dmgMult += 0.15;
      else if (seal.buffName.includes('Mana')) this.sealBuffs.mpRegenMult += 0.2;
      else {
        this.sealBuffs.speedBonus += 12;
        this.sealBuffs.critBonus += 10;
      }

      if (this.localPlayer) {
        const st = this.computeLocalStats();
        this.localPlayer.stats = st;
        this.healPlayer(this.localPlayer, 35);
        this.localPlayer.mp = Math.min(this.localPlayer.maxMp, this.localPlayer.mp + 45);
      }

      this.toast(`✦ Ấn Ký ${ELEMENTS[seal.element].name} hoàn tất! Nhận Buff: ${seal.buffName}`, 'gold');

      // 55% chance to materialize a bonus colored chest beside completed Seal!
      if (isHostSide && Math.random() < 0.55) {
        const rr = Items.rollRarity(this.difficulty.tier);
        const ch = {
          id: `seal_ch_${seal.id}`,
          roomId: seal.roomId,
          x: seal.x + 26,
          y: seal.y + 18,
          opened: false,
          rarity: rr,
        };
        this.chests.push(ch);
        this.toast(`Xuất hiện Rương ${RARITIES[rr].name} thưởng!`, 'gold');
        if (Net.inRoom()) Net.relay('chest_spawn', { chest: ch });
      }
    },

    // ---------------- Interact (Chests, Loot, Portal) ----------------
    getNearestInteractable() {
      const p = this.localPlayer;
      if (!p || p.down) return null;
      const loot = this.lootItems.find(li => Math.hypot(li.x - p.x, li.y - p.y) <= 28);
      if (loot && this.profile.inventory.length < 24) return { kind: 'loot', obj: loot };
      for (const ch of this.chests) {
        if (!ch.opened && Math.hypot(ch.x - p.x, ch.y - p.y) <= 30) return { kind: 'chest', obj: ch };
      }
      if (this.portal && Math.hypot(this.portal.x - p.x, this.portal.y - p.y) <= 30) {
        return { kind: 'portal', obj: this.portal };
      }
      return loot ? { kind: 'loot', obj: loot } : null;
    },

    tryInteract() {
      const target = this.getNearestInteractable();
      if (!target) return;

      if (target.kind === 'loot') {
        const li = target.obj;
        if (this.profile.inventory.length >= 24) {
          this.toast('Kho đồ đầy (24/24)! Hãy bán bớt đồ cũ.', 'warn');
          Sound.play('error');
          return;
        }
        this.profile.inventory.unshift(li.item);
        Items.saveProfile(this.profile);
        this.runLoot++;
        this.lootItems = this.lootItems.filter((x) => x.item.uid !== li.item.uid);
        Sound.play('pickup');
        this.toast(`Nhặt được [${RARITIES[li.item.rarity].name}] ${li.item.name}`, 'good');
        if (Net.inRoom()) Net.relay('loot_pickup', { uid: li.item.uid });
      } else if (target.kind === 'chest') {
        const ch = target.obj;
        ch.opened = true;
        Sound.play('chest');
        const r = RARITIES[ch.rarity];
        this.spawnBurst(ch.x, ch.y, r.bg, 16);
        const item = Items.generateItem({ rarity: ch.rarity, stage: this.stage, tier: this.difficulty.tier });
        this.spawnGroundItem(ch.x, ch.y + 14, item, false);
        this.toast(`Mở Rương ${r.name} → Rớt đồ ${r.name}!`, 'gold');
        if (Net.inRoom()) Net.relay('chest_open', { chestId: ch.id, item });
      } else if (target.kind === 'portal') {
        Sound.play('portal');
        if (this.stage < Rules.stages && this.stage + 1 > (this.profile.highestStage || 1)) {
          this.profile.highestStage = this.stage + 1;
          Items.saveProfile(this.profile);
        }
        this.showEndModal(true);
      }
    },

    showEndModal(victory) {
      if (!Net.inRoom()) this.mode = 'ended';
      const finished = victory && this.stage === Rules.stages;
      $('endModal').classList.remove('hidden');
      $('endTitle').textContent = finished ? '🏆 CHINH PHỤC HẦM NGỤC!' : victory ? `🎉 HOÀN THÀNH MÀN ${this.stage}!` : '💀 BẠN ĐÃ GỤC NGÃ';
      $('endTitle').style.color = victory ? '#fde047' : '#f87171';
      $('endSubtitle').textContent = finished
        ? 'Hoàn thành 4 màn ở độ khó ' + Rules.tiers[this.difficulty.tier].name + '!' : victory
        ? `Cánh cổng sang Màn ${this.stage + 1} (${window.GameData.BIOMES[this.stage % window.GameData.BIOMES.length].name}) đã mở!`
        : 'Đừng lo — toàn bộ XP, vàng và trang bị đã nhặt vẫn được lưu lại!';
      $('endStats').innerHTML = `
        <div>Quái đã hạ: <b>${this.runKills}</b></div>
        <div>Trang bị nhặt: <b>${this.runLoot}</b></div>
        <div>Vàng thu được: <b>+${this.runGold}</b></div>
        <div>XP thu được: <b>+${this.runXp}</b></div>
      `;
      $('btnEndNext').classList.toggle('hidden', finished || !victory || !Net.isHost());
    },

    applyPeerState(peer, data) {
      if (!Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
      peer.tx = data.x;
      peer.ty = data.y;
      peer.aimAngle = data.aimAngle;
      peer.hp = data.hp;
      peer.maxHp = data.maxHp;
      peer.mp = data.mp;
      peer.maxMp = data.maxMp;
      peer.down = data.down;
      peer.shieldTimer = data.shieldTimer || 0;
      peer.activeElement = data.element || 'none';
      peer.moving = data.moving;
      peer.lastSync = performance.now();
    },

    playerState(p) {
      return {
        id: p.id, x: p.x, y: p.y, aimAngle: p.aimAngle,
        hp: p.hp, maxHp: p.maxHp, mp: p.mp, maxMp: p.maxMp,
        down: p.down, shieldTimer: p.shieldTimer, element: p.activeElement, moving: p.moving,
      };
    },

    applyEnemySnapshot(list) {
      const incomingIds = new Set();
      for (const s of list) {
        incomingIds.add(s.id);
        let e = this.enemies.find((x) => x.id === s.id);
        if (!e) {
          this.enemies.push({ ...s, flash: 0, burnTimer: 0, slowTimer: 0, freezeTimer: 0, stunTimer: 0, poisonTimer: 0, rootTimer: 0 });
        } else {
          e.x += (s.x - e.x) * 0.45;
          e.y += (s.y - e.y) * 0.45;
          e.hp = s.hp;
          e.maxHp = s.maxHp;
          e.burnTimer = s.burnTimer;
          e.slowTimer = s.slowTimer;
          e.stunTimer = s.stunTimer;
          e.poisonTimer = s.poisonTimer;
        }
      }
      this.enemies = this.enemies.filter((e) => incomingIds.has(e.id));
    },

    // ---------------- Main Loop ----------------
    loop(now) {
      // Use the animation frame clock from the first callback onward.
      const dt = Math.max(0, Math.min(0.05, (now - (this.lastFrame ?? now)) / 1000));
      this.lastFrame = now;
      this.time += dt;

      this.fpsFrames++;
      this.fpsTimer += dt;
      if (this.fpsTimer >= 0.5) {
        this.fps = Math.round(this.fpsFrames / this.fpsTimer);
        this.fpsFrames = 0;
        this.fpsTimer = 0;
        const badge = $('fpsBadge');
        if (badge) badge.textContent = `${this.fps} FPS`;
      }

      // Update ambient floating motes
      for (const m of this.ambientMotes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y < 0) { m.y = VIEW_H; m.x = Math.random() * VIEW_W; }
        if (m.x < 0) m.x = VIEW_W;
        if (m.x > VIEW_W) m.x = 0;
      }

      const notice = $('syncNotice');
      const paused = this.mode === 'playing' && Net.paused();
      notice.classList.toggle('hidden', !paused);
      if (paused) {
        notice.textContent = Net.reconnecting ? 'Mất kết nối • Đang vào lại phòng…'
          : 'Tạm dừng • Đang chờ đồng đội kết nối lại…';
        this.mouseDown = false;
      } else if (this.mode === 'title' || this.mode === 'lobby') {
        this.camX = this.dungeon.spawnRoom.cx - VIEW_W / 2 + Math.sin(this.time * 0.32) * 28;
        this.camY = this.dungeon.spawnRoom.cy - VIEW_H / 2 + Math.cos(this.time * 0.24) * 16;
        this.renderWorld();
        if (this.mode === 'lobby') this.renderHeroPreview();
      } else if (this.mode === 'playing') {
        this.update(dt);
        this.renderWorld();
        this.renderMinimap();
        this.refreshHud();
      }

      requestAnimationFrame((t) => this.loop(t));
    },

    renderHeroPreview() {
      const ctx = this.previewCtx;
      ctx.clearRect(0, 0, 48, 48);
      const st = Items.computePlayerStats(this.profile.classId, this.profile.level, this.profile.equipped);
      const el = ELEMENTS[st.activeElement] || ELEMENTS.none;
      if (st.activeElement !== 'none' || st.awakenedSet) {
        ctx.fillStyle = (st.awakenedSet ? st.awakenedSet.def.color : el.color) + '44';
        ctx.beginPath();
        ctx.arc(24, 26, 17 + Math.sin(this.time * 4) * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      const vis = Sprites.getHeroVisualFromEquipped(this.profile.classId, this.profile.equipped);
      const frame = Math.floor(this.time * 3) % 2;
      const sp = Sprites.getHeroSprite(this.profile.classId, vis, frame, false);
      const bob = Math.round(Math.sin(this.time * 4.5) * 1);
      if (sp) ctx.drawImage(sp, 6, 8 + bob, 34, 34);
      // Draw actual equipped weapon right beside preview hero!
      const wp = this.profile.equipped?.weapon;
      const wType = wp?.weaponType || CLASSES[this.profile.classId].weaponType;
      const wCan = Sprites.getWeaponHoldCanvas(wType, wp?.element || 'none', wp?.rarity || 'common');
      ctx.drawImage(wCan, 28, 16 + bob, 16, 16);
    },

    update(dt) {
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
      const p = this.localPlayer;
      if (!p) return;

      this.mouseWorldX = this.camX + this.mouseScreenX;
      this.mouseWorldY = this.camY + this.mouseScreenY;

      p.moving = false;
      if (!p.down && !this.showInvModal) {
        let mx = 0;
        let my = 0;
        if (this.keys['w'] || this.keys['arrowup']) my -= 1;
        if (this.keys['s'] || this.keys['arrowdown']) my += 1;
        if (this.keys['a'] || this.keys['arrowleft']) mx -= 1;
        if (this.keys['d'] || this.keys['arrowright']) mx += 1;
        p.moving = mx !== 0 || my !== 0;

        if (p.dashTimer > 0) {
          p.dashTimer -= dt;
          this.nudgePlayer(p, p.dashVx * dt, p.dashVy * dt);
        } else if (p.moving) {
          const len = Math.hypot(mx, my);
          const spd = p.stats.speed * (p.speedBoostTimer > 0 ? 1.35 : 1);
          this.nudgePlayer(p, (mx / len) * spd * dt, (my / len) * spd * dt);
        }

        p.aimAngle = Math.atan2(this.mouseWorldY - p.y, this.mouseWorldX - p.x);
        if (this.mouseDown && p.atkCd <= 0) this.performWeaponAttack(p, p.aimAngle);
      }

      // Mark visited rooms for minimap
      const curRoom = this.dungeon.getRoomAt(p.x, p.y);
      if (curRoom) curRoom.visited = true;

      // Campfire healing in Hub room!
      this.campfireTick -= dt;
      if (this.campfireTick <= 0) {
        this.campfireTick = 0.5;
        const cf = this.dungeon.campfire;
        for (const pl of this.players) {
          if (!pl.down && Math.hypot(pl.x - cf.x, pl.y - cf.y) <= cf.radius) {
            if (pl.hp < pl.maxHp) this.healPlayer(pl, 5);
            pl.mp = Math.min(pl.maxMp, pl.mp + 7);
          }
        }
      }

      // Player timers & regen
      for (const pl of this.players) {
        if (pl.atkCd > 0) pl.atkCd -= dt;
        if (pl.swingAnim > 0) pl.swingAnim -= dt;
        if (pl.castFx && (pl.down || (pl.castFx.age += dt) >= 0.45)) pl.castFx = null;
        if (pl.comboReset > 0) {
          pl.comboReset -= dt;
          if (pl.comboReset <= 0) pl.comboStep = 0;
        }
        if (pl.cd[1] > 0) pl.cd[1] = Math.max(0, pl.cd[1] - dt);
        if (pl.cd[2] > 0) pl.cd[2] = Math.max(0, pl.cd[2] - dt);
        if (pl.invuln > 0) pl.invuln -= dt;
        if (pl.shieldTimer > 0) pl.shieldTimer -= dt;
        if (pl.speedBoostTimer > 0) pl.speedBoostTimer -= dt;

        if (!pl.isLocal && (!pl.isBot || !Net.isHost())) {
          const blend = 1 - Math.exp(-dt * 23);
          pl.x += (pl.tx - pl.x) * blend;
          pl.y += (pl.ty - pl.y) * blend;
          if (performance.now() - pl.lastSync > 500) pl.moving = false;
        }

        if (!pl.down) {
          const regen = (pl.classId === 'mage' ? 6.5 : 4.2) * this.sealBuffs.mpRegenMult;
          pl.mp = Math.min(pl.maxMp, pl.mp + regen * dt);
        }

        if (pl.spinTimer > 0) {
          pl.spinTimer -= dt;
          pl.spinTick -= dt;
          if (pl.spinTick <= 0) {
            pl.spinTick = 0.22;
            const col = pl.spinElement !== 'none' ? ELEMENTS[pl.spinElement].color : '#fde047';
            this.slashes.push({ x: pl.x, y: pl.y, angle: this.time * 14, arc: Math.PI * 1.9, range: 36, color: col, life: 0.14, maxLife: 0.14 });
            if (pl.isLocal || (Net.isHost() && pl.isBot)) {
              this.aoeDamageEnemies(pl.x, pl.y, 38, Math.round(pl.stats.atk * 0.9), pl.spinElement, pl.id, 0, false);
              if (pl.spinElement === 'fire') {
                const a = this.time * 11;
                this.spawnProjectile({
                  ownerId: pl.id, friendly: true, x: pl.x, y: pl.y,
                  vx: Math.cos(a) * 140, vy: Math.sin(a) * 140,
                  dmg: Math.round(pl.stats.atk * 0.75), radius: 5, life: 0.5, pierce: 1,
                  color: '#ff6b35', element: 'fire', shape: 'orb',
                });
              }
            }
          }
        }

        if (pl.isBot && !pl.down && Net.isHost()) this.updateBot(pl, dt);
      }

      // Ancient Seals capture logic (Host authoritative)
      if (Net.isHost()) {
        for (const s of this.seals) {
          if (s.activated) continue;
          const inside = this.players.some((pl) => !pl.down && Math.hypot(pl.x - s.x, pl.y - s.y) <= s.radius);
          if (inside) {
            const prevPct = s.progress;
            s.progress = Math.min(100, s.progress + 20 * dt);
            // Spawn ambush guardians at 10% and 55%!
            if (prevPct < 10 && s.progress >= 10 && s.ambushWave < 1) {
              s.ambushWave = 1;
              this.spawnMonstersInRoom(this.dungeon.rooms[s.roomId], 2);
              this.toast('⚔ Hộ vệ Ấn Ký xuất hiện! Giữ vững vòng tròn!', 'warn');
            }
            if (prevPct < 55 && s.progress >= 55 && s.ambushWave < 2) {
              s.ambushWave = 2;
              this.spawnMonstersInRoom(this.dungeon.rooms[s.roomId], 2);
            }
            if (s.progress >= 100) {
              s.activated = true;
              this.applySealReward(s, true);
            }
            if (Net.inRoom() && (Math.floor(prevPct / 5) !== Math.floor(s.progress / 5) || s.activated)) {
              Net.relay('seal_sync', { id: s.id, progress: s.progress, activated: s.activated });
            }
          }
        }
      }

      if (Net.isHost() && !this.bossAwakened && this.objectiveSteps().length === 0) this.spawnBoss();
      if (Net.isHost()) this.updateEnemies(dt);
      else for (const e of this.enemies) if (e.flash > 0) e.flash -= dt;

      this.updateProjectiles(dt);

      // Orbs pickup
      for (let i = this.orbs.length - 1; i >= 0; i--) {
        const o = this.orbs[i];
        o.life -= dt;
        if (o.life <= 0) { this.orbs.splice(i, 1); continue; }
        const d = Math.hypot(p.x - o.x, p.y - o.y);
        if (d < 48) {
          o.x += ((p.x - o.x) / Math.max(1, d)) * 135 * dt;
          o.y += ((p.y - o.y) / Math.max(1, d)) * 135 * dt;
        }
        if (d < 10 && !p.down) {
          if (o.kind === 'hp') this.healPlayer(p, o.val);
          else {
            p.mp = Math.min(p.maxMp, p.mp + o.val);
            this.addText(p.x, p.y - 10, `+${o.val} MP`, '#60a5fa');
          }
          Sound.play('pickup');
          this.orbs.splice(i, 1);
        }
      }

      for (let i = this.slashes.length - 1; i >= 0; i--) {
        this.slashes[i].life -= dt;
        if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= dt;
        r.r = r.maxR * (1 - r.life / r.maxLife);
        if (r.life <= 0) this.rings.splice(i, 1);
      }
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i];
        h.delay -= dt;
        if (h.delay <= 0) {
          this.addRingEffect(h.x, h.y, h.r, h.color, 0.3);
          this.spawnBurst(h.x, h.y, h.color, 10);
          for (const pl of this.players) {
            if (!pl.down && Math.hypot(pl.x - h.x, pl.y - h.y) <= h.r) {
              if (pl.isLocal || (Net.isHost() && pl.isBot)) this.hurtPlayer(pl, h.dmg);
            }
          }
          this.hazards.splice(i, 1);
        }
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.92;
        pt.vy *= 0.92;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.life -= dt;
        t.y += t.vy * dt;
        t.vy *= 0.93;
        if (t.life <= 0) this.texts.splice(i, 1);
      }

      const targetX = p.x - VIEW_W / 2 + (this.mouseScreenX - VIEW_W / 2) * 0.08;
      const targetY = p.y - VIEW_H / 2 + (this.mouseScreenY - VIEW_H / 2) * 0.08;
      this.camX += (targetX - this.camX) * Math.min(1, dt * 8);
      this.camY += (targetY - this.camY) * Math.min(1, dt * 8);

      if (Net.inRoom()) {
        this.syncTimer += dt;
        if (this.syncTimer >= 0.06 || this.lastMoving !== p.moving) {
          this.syncTimer = 0;
          this.lastMoving = p.moving;
          Net.relay('player_state', {
            ...this.playerState(p),
            bots: Net.isHost() ? this.players.filter(pl => pl.isBot).map(pl => this.playerState(pl)) : undefined,
            visual: Sprites.getHeroVisualFromEquipped(this.profile.classId, this.profile.equipped),
            weaponRarity: this.profile.equipped?.weapon?.rarity || 'common',
          });
        }
        if (Net.isHost()) {
          this.enemySyncTimer += dt;
          if (this.enemySyncTimer >= 0.09) {
            this.enemySyncTimer = 0;
            Net.relay('enemy_sync', this.enemies.map((e) => ({
              id: e.id, roomId: e.roomId, type: e.type, name: e.name, isBoss: e.isBoss,
              x: Math.round(e.x), y: Math.round(e.y), radius: e.radius,
              hp: Math.round(e.hp), maxHp: e.maxHp, color: e.color, accent: e.accent,
              burnTimer: e.burnTimer, slowTimer: e.slowTimer, stunTimer: e.stunTimer, poisonTimer: e.poisonTimer,
            })));
          }
        }
      }
    },

    updateBot(bot, dt) {
      const leader = this.players.find((p) => !p.isBot && !p.down) || this.localPlayer;
      if (!leader) return;
      let nearest = null;
      let bestD = 190;
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        const d = Math.hypot(e.x - bot.x, e.y - bot.y);
        if (d < bestD) { bestD = d; nearest = e; }
      }
      bot.aiSkillCd -= dt;
      if (nearest) {
        const dx = nearest.x - bot.x;
        const dy = nearest.y - bot.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        bot.aimAngle = Math.atan2(dy, dx);
        const wantRange = bot.classId === 'ranger' || bot.classId === 'mage' ? 95 : 22;
        if (d > wantRange) {
          bot.moving = true;
          this.nudgePlayer(bot, (dx / d) * bot.stats.speed * 0.88 * dt, (dy / d) * bot.stats.speed * 0.88 * dt);
        } else {
          bot.moving = false;
        }
        if (bot.atkCd <= 0 && d <= CLASSES[bot.classId].attackRange + 30) {
          bot.atkCd = CLASSES[bot.classId].attackCooldown * 1.3;
          this.performWeaponAttack(bot, bot.aimAngle, true);
        }
        if (bot.aiSkillCd <= 0 && d < 120 && bot.mp >= 24) {
          bot.aiSkillCd = 6.0 + Math.random() * 2;
          bot.mp -= 20;
          SkillSystem.castSkill(this, bot, 1, bot.aimAngle);
        }
      } else {
        const dx = leader.x + (bot.slot % 2 === 0 ? -18 : 18) - bot.x;
        const dy = leader.y + 18 - bot.y;
        const d = Math.hypot(dx, dy);
        if (d > 22) {
          bot.moving = true;
          this.nudgePlayer(bot, (dx / d) * bot.stats.speed * dt, (dy / d) * bot.stats.speed * dt);
        } else bot.moving = false;
      }
    },

    updateEnemies(dt) {
      const alivePlayers = this.players.filter((pl) => !pl.down);
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.hp <= 0) { this.enemies.splice(i, 1); continue; }
        if (e.flash > 0) e.flash -= dt;
        if (e.ccImmuneTimer > 0) e.ccImmuneTimer -= dt;
        if (e.isBoss && (e.stagger || 0) > 0 && (e.ccImmuneTimer || 0) <= 0) {
          e.stagger = Math.max(0, e.stagger - 4 * dt);
        }
        if (e.primeTimer > 0) e.primeTimer -= dt;
        if (e.burnTimer > 0) e.burnTimer -= dt;
        if (e.poisonTimer > 0) e.poisonTimer -= dt;
        if (e.slowTimer > 0) e.slowTimer -= dt;
        if (e.freezeTimer > 0) e.freezeTimer -= dt;
        if (e.stunTimer > 0) e.stunTimer -= dt;
        if (e.rootTimer > 0) e.rootTimer -= dt;

        e.dotTick = (e.dotTick || 0) - dt;
        if (e.dotTick <= 0) {
          e.dotTick = 0.7;
          if (e.burnTimer > 0) this.damageEnemy(e, e.burnDmg || 4, 'none', null, false, true);
          if (e.poisonTimer > 0) this.damageEnemy(e, e.poisonDmg || 3, 'none', null, false, true);
          if (e.hp <= 0) { this.enemies.splice(i, 1); continue; }
        }

        // Bosses only briefly stop on full Stagger break — never permastunned!
        if (e.stunTimer > 0 || (!e.isBoss && e.freezeTimer > 0)) continue;

        let target = alivePlayers[0];
        let bestD = Infinity;
        for (const pl of alivePlayers) {
          const d = Math.hypot(pl.x - e.x, pl.y - e.y);
          if (d < bestD) { bestD = d; target = pl; }
        }
        if (!target) continue;

        // Open world aggro distance so distant monsters wait until players approach!
        if (!e.isBoss && bestD > 235) continue;

        const dx = target.x - e.x;
        const dy = target.y - e.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const spdMult = e.isBoss ? (e.slowTimer > 0 ? 0.78 : 1) * (e.enraged ? 1.24 : 1) : (e.slowTimer > 0 ? 0.48 : 1);
        const canMove = e.isBoss ? true : (e.rootTimer <= 0);
        e.cd -= dt;

        if (e.isBoss) {
          // Trigger Phase 2 Enrage at 50% HP!
          if (!e.enraged && e.hp < e.maxHp * 0.5) {
            e.enraged = true;
            this.addRingEffect(e.x, e.y, 76, '#ef4444', 0.45);
            this.screenShake(4, 0.25);
            this.toast(`🔥 ${e.name} CUỒNG NỘ (Giai đoạn 2)!`, 'warn');
          }
          const cdMult = e.enraged ? 0.72 : 1;

          // Charge telegraph wind-up before lunging
          if (e.telegraphTimer > 0) {
            e.telegraphTimer -= dt;
            if (e.telegraphTimer <= 0) {
              e.dashTimer = 0.36;
              e.dashVx = Math.cos(e.telegraphAngle) * (e.enraged ? 245 : 210);
              e.dashVy = Math.sin(e.telegraphAngle) * (e.enraged ? 245 : 210);
              this.spawnBurst(e.x, e.y, '#ef4444', 10);
              Sound.play('slash');
            }
          } else if (e.dashTimer > 0) {
            e.dashTimer -= dt;
            const nx = e.x + e.dashVx * dt;
            const ny = e.y + e.dashVy * dt;
            if (!this.dungeon.isCircleBlocked(nx, e.y, e.radius)) e.x = nx;
            if (!this.dungeon.isCircleBlocked(e.x, ny, e.radius)) e.y = ny;
          } else if (canMove) {
            // Active tactical circling & distance management — Boss NEVER stands idle!
            e.strafeSwapTimer = (e.strafeSwapTimer || 2.0) - dt;
            if (e.strafeSwapTimer <= 0) {
              e.strafeSwapTimer = 1.6 + Math.random() * 1.4;
              e.strafeDir = -(e.strafeDir || 1);
            }
            const baseA = Math.atan2(dy, dx);
            let moveA = baseA;
            if (dist < 58) moveA = baseA + Math.PI * 0.62 * (e.strafeDir || 1); // sidestep away from spam!
            else if (dist < 115) moveA = baseA + Math.PI * 0.38 * (e.strafeDir || 1); // orbit player!
            const nx = e.x + Math.cos(moveA) * e.speed * 1.15 * spdMult * dt;
            const ny = e.y + Math.sin(moveA) * e.speed * 1.15 * spdMult * dt;
            if (!this.dungeon.isCircleBlocked(nx, e.y, e.radius)) e.x = nx;
            if (!this.dungeon.isCircleBlocked(e.x, ny, e.radius)) e.y = ny;
          }
          if (dist < e.radius + target.radius + 2) this.hurtPlayer(target, e.dmg);

          if (e.cd <= 0 && e.telegraphTimer <= 0 && dist < 320) {
            e.phase = (e.phase + 1) % 3;
            const col = e.accent || '#fb923c';
            const baseA = Math.atan2(dy, dx);
            if (e.type === 'skeleton_king') {
              if (e.phase === 0) {
                // Telegraphed Charge Slash toward player!
                e.telegraphTimer = e.enraged ? 0.42 : 0.56;
                e.telegraphAngle = baseA;
                e.cd = 1.9 * cdMult;
              } else if (e.phase === 1) {
                const fan = e.enraged ? 4 : 3;
                for (let k = -fan; k <= fan; k++) {
                  const a = baseA + k * 0.16;
                  this.spawnProjectile({ friendly: false, x: e.x, y: e.y, vx: Math.cos(a) * 145, vy: Math.sin(a) * 145, dmg: Math.round(e.dmg * 0.85), radius: 4, life: 2.0, pierce: 1, color: '#f8fafc', shape: 'arrow' });
                }
                e.cd = 1.75 * cdMult;
              } else {
                this.addRingEffect(e.x, e.y, 70, col, 0.4);
                for (const pl of alivePlayers) if (Math.hypot(pl.x - e.x, pl.y - e.y) < 70) this.hurtPlayer(pl, e.dmg);
                if (e.enraged) {
                  for (let k = 0; k < 8; k++) {
                    const a = (Math.PI * 2 * k) / 8 + this.time;
                    this.spawnProjectile({ friendly: false, x: e.x, y: e.y, vx: Math.cos(a) * 105, vy: Math.sin(a) * 105, dmg: Math.round(e.dmg * 0.78), radius: 4, life: 2.0, pierce: 1, color: '#fde047', shape: 'orb' });
                  }
                }
                e.cd = 2.05 * cdMult;
              }
            } else if (e.type === 'elder_treant') {
              if (e.phase === 0) {
                const cnt = e.enraged ? 14 : 10;
                for (let k = 0; k < cnt; k++) {
                  const a = (Math.PI * 2 * k) / cnt + this.time * 0.4;
                  this.spawnProjectile({ friendly: false, x: e.x, y: e.y, vx: Math.cos(a) * 95, vy: Math.sin(a) * 95, dmg: Math.round(e.dmg * 0.82), radius: 5, life: 2.4, pierce: 1, color: '#4ade80', shape: 'orb' });
                }
                e.cd = 1.9 * cdMult;
              } else if (e.phase === 1) {
                for (const pl of alivePlayers) {
                  this.hazards.push({ x: pl.x, y: pl.y, r: 30, delay: e.enraged ? 0.75 : 0.92, dmg: Math.round(e.dmg * 1.15), color: '#4ade80' });
                }
                e.cd = 2.05 * cdMult;
              } else {
                e.hp = Math.min(e.maxHp, e.hp + Math.round(e.maxHp * 0.04));
                this.addText(e.x, e.y - 24, '+HỒI PHỤC', '#4ade80', true);
                this.hazards.push({ x: target.x + 22, y: target.y, r: 24, delay: 0.85, dmg: e.dmg, color: '#22c55e' });
                e.cd = 2.0 * cdMult;
              }
            } else if (e.type === 'magma_warden') {
              if (e.phase === 0) {
                const cnt = e.enraged ? 16 : 12;
                for (let k = 0; k < cnt; k++) {
                  const a = (Math.PI * 2 * k) / cnt + this.time * 0.9;
                  this.spawnProjectile({ friendly: false, x: e.x, y: e.y, vx: Math.cos(a) * 112, vy: Math.sin(a) * 112, dmg: Math.round(e.dmg * 0.88), radius: 5, life: 2.2, pierce: 1, color: '#ff6b35', shape: 'orb' });
                }
                e.cd = 1.85 * cdMult;
              } else if (e.phase === 1) {
                this.hazards.push({ x: target.x, y: target.y, r: 44, delay: e.enraged ? 0.68 : 0.84, dmg: Math.round(e.dmg * 1.25), color: '#ff6b35' });
                e.telegraphTimer = 0.45;
                e.telegraphAngle = baseA;
                e.cd = 2.0 * cdMult;
              } else {
                this.addRingEffect(e.x, e.y, 72, '#fde047', 0.4);
                this.screenShake(3.5, 0.2);
                for (const pl of alivePlayers) if (Math.hypot(pl.x - e.x, pl.y - e.y) < 72) this.hurtPlayer(pl, e.dmg);
                e.cd = 1.95 * cdMult;
              }
            } else {
              if (e.phase === 0) {
                const ta = Math.random() * Math.PI * 2;
                const tx = target.x + Math.cos(ta) * 68;
                const ty = target.y + Math.sin(ta) * 68;
                if (!this.dungeon.isCircleBlocked(tx, ty, e.radius)) {
                  this.spawnBurst(e.x, e.y, '#c084fc', 12);
                  e.x = tx; e.y = ty;
                  this.spawnBurst(e.x, e.y, '#e879f9', 12);
                }
                const cnt = e.enraged ? 12 : 8;
                for (let k = 0; k < cnt; k++) {
                  const a = (Math.PI * 2 * k) / cnt;
                  this.spawnProjectile({ friendly: false, x: e.x, y: e.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, dmg: Math.round(e.dmg * 0.9), radius: 5, life: 2.3, pierce: 1, color: '#e879f9', shape: 'orb' });
                }
                e.cd = 1.9 * cdMult;
              } else if (e.phase === 1) {
                for (const pl of alivePlayers) {
                  this.hazards.push({ x: pl.x, y: pl.y, r: 32, delay: e.enraged ? 0.68 : 0.85, dmg: Math.round(e.dmg * 1.15), color: '#c084fc' });
                }
                e.cd = 1.8 * cdMult;
              } else {
                const fan = e.enraged ? 3 : 2;
                for (let k = -fan; k <= fan; k++) {
                  const a = baseA + k * 0.18;
                  this.spawnProjectile({ friendly: false, x: e.x, y: e.y, vx: Math.cos(a) * 148, vy: Math.sin(a) * 148, dmg: Math.round(e.dmg * 0.95), radius: 5, life: 2.0, pierce: 1, color: '#ef4444', shape: 'orb' });
                }
                e.cd = 1.75 * cdMult;
              }
            }
            if (!e.summoned && e.hp < e.maxHp * 0.5) {
              e.summoned = true;
              const bDef = BOSSES[e.type];
              if (bDef?.minions?.length) {
                for (let k = 0; k < 2; k++) {
                  const mt = bDef.minions[k % bDef.minions.length];
                  const tpl = ENEMIES[mt];
                  const diffMult = this.difficulty.factor;
                  this.enemies.push({
                    id: this.entityIdCounter++, roomId: e.roomId, type: mt, name: tpl.name, isBoss: false,
                    x: e.x + (k === 0 ? -34 : 34), y: e.y + 10, radius: tpl.radius,
                    hp: Math.round(tpl.hp * diffMult), maxHp: Math.round(tpl.hp * diffMult),
                    dmg: Math.max(4, Math.round(tpl.dmg * (0.85 + diffMult * 0.22))),
                    speed: tpl.speed, ai: tpl.ai, range: tpl.range || 120, cdBase: tpl.cd || 2.2, cd: 1.0,
                    projColor: tpl.projColor || '#f87171', color: tpl.color,
                    xp: tpl.xp, gold: tpl.gold, flash: 0, primeElement: null, primeTimer: 0,
                    burnTimer: 0, burnDmg: 0, slowTimer: 0, freezeTimer: 0, stunTimer: 0, poisonTimer: 0, poisonDmg: 0, rootTimer: 0, dotTick: 0,
                  });
                }
              } else {
                this.spawnMonstersInRoom(this.dungeon.bossRoom, 3);
              }
              this.toast(`${e.name} nổi giận triệu hồi hộ vệ đặc trưng!`, 'warn');
            }
          }
        } else {
          // 14 Distinct Monster AI Behaviors!
          const moveStep = (vx, vy) => {
            if (!canMove) return;
            const nx = e.x + vx * spdMult * dt;
            const ny = e.y + vy * spdMult * dt;
            if (!this.dungeon.isCircleBlocked(nx, e.y, e.radius)) e.x = nx;
            if (!this.dungeon.isCircleBlocked(e.x, ny, e.radius)) e.y = ny;
          };
          const a = Math.atan2(dy, dx);

          if (e.ai === 'hop' || e.ai === 'hop_spore') {
            const hopActive = Math.sin(this.time * 5 + e.id) > -0.15;
            if (hopActive) moveStep(Math.cos(a) * e.speed * 1.45, Math.sin(a) * e.speed * 1.45);
            if (e.ai === 'hop_spore' && e.cd <= 0 && dist < 130) {
              for (let k = 0; k < 4; k++) {
                const sa = (Math.PI * 2 * k) / 4 + Math.random() * 0.3;
                this.spawnProjectile({ friendly: false, x: e.x, y: e.y, vx: Math.cos(sa) * 75, vy: Math.sin(sa) * 75, dmg: Math.round(e.dmg * 0.75), radius: 4, life: 1.5, pierce: 1, color: '#a855f7', shape: 'orb' });
              }
              e.cd = e.cdBase;
            }
          } else if (e.ai === 'zigzag') {
            const zig = Math.sin(this.time * 8 + e.id) * 0.9;
            moveStep(Math.cos(a + zig) * e.speed, Math.sin(a + zig) * e.speed);
          } else if (e.ai === 'skirmish') {
            if (dist < 62) moveStep(-Math.cos(a) * e.speed * 0.95, -Math.sin(a) * e.speed * 0.95);
            else if (dist > e.range * 0.9) moveStep(Math.cos(a) * e.speed, Math.sin(a) * e.speed);
            if (e.cd <= 0 && dist <= e.range + 45) {
              this.spawnProjectile({ friendly: false, x: e.x, y: e.y, vx: Math.cos(a) * 118, vy: Math.sin(a) * 118, dmg: Math.round(e.dmg * 0.85), radius: 3, life: 1.9, pierce: 1, color: e.projColor, shape: 'arrow' });
              e.cd = e.cdBase;
            }
          } else if (e.ai === 'shield_dash' || e.ai === 'charger') {
            if (e.dashTimer > 0) {
              e.dashTimer -= dt;
              moveStep(e.dashVx, e.dashVy);
            } else {
              moveStep(Math.cos(a) * e.speed, Math.sin(a) * e.speed);
              if (e.cd <= 0 && dist < 115 && dist > 32) {
                e.dashTimer = 0.28;
                e.dashVx = Math.cos(a) * 155;
                e.dashVy = Math.sin(a) * 155;
                this.spawnBurst(e.x, e.y, e.color, 5);
                e.cd = e.cdBase;
              }
            }
          } else if (e.ai === 'orbiter') {
            const orbitA = a + (dist < 85 ? Math.PI * 0.52 : Math.PI * 0.22);
            moveStep(Math.cos(orbitA) * e.speed, Math.sin(orbitA) * e.speed);
            if (e.cd <= 0 && dist <= 155) {
              this.spawnProjectile({ friendly: false, x: e.x, y: e.y, vx: Math.cos(a) * 105, vy: Math.sin(a) * 105, dmg: Math.round(e.dmg * 0.85), radius: 4, life: 2.0, pierce: 1, color: '#38bdf8', shape: 'orb' });
              e.cd = e.cdBase;
            }
          } else if (e.ai === 'blink_ranged' || e.ai === 'blink_burst') {
            if (dist < 56 && e.cd <= 0.6) {
              const ba = a + Math.PI + (Math.random() - 0.5);
              const bx = e.x + Math.cos(ba) * 56;
              const by = e.y + Math.sin(ba) * 56;
              if (!this.dungeon.isCircleBlocked(bx, by, e.radius)) {
                this.spawnBurst(e.x, e.y, e.color, 6);
                e.x = bx; e.y = by;
              }
            } else if (dist > e.range * 0.85) {
              moveStep(Math.cos(a) * e.speed, Math.sin(a) * e.speed);
            }
            if (e.cd <= 0 && dist <= e.range + 45) {
              const shots = e.ai === 'blink_burst' ? 3 : 2;
              for (let k = 0; k < shots; k++) {
                const sa = a + (k - (shots - 1) / 2) * 0.22;
                this.spawnProjectile({ friendly: false, x: e.x, y: e.y, vx: Math.cos(sa) * 104, vy: Math.sin(sa) * 104, dmg: Math.round(e.dmg * 0.82), radius: 4, life: 2.0, pierce: 1, color: e.projColor, shape: 'orb' });
              }
              e.cd = e.cdBase;
            }
          } else if (e.ai === 'healer') {
            if (dist < 75) moveStep(-Math.cos(a) * e.speed * 0.8, -Math.sin(a) * e.speed * 0.8);
            else moveStep(Math.cos(a + 0.6) * e.speed * 0.65, Math.sin(a + 0.6) * e.speed * 0.65);
            if (e.cd <= 0) {
              const wounded = this.enemies.find((ally) => ally.id !== e.id && ally.hp > 0 && ally.hp < ally.maxHp && Math.hypot(ally.x - e.x, ally.y - e.y) < 120);
              if (wounded) {
                wounded.hp = Math.min(wounded.maxHp, wounded.hp + 18);
                this.addRingEffect(wounded.x, wounded.y, 18, '#4ade80', 0.35);
                this.addText(wounded.x, wounded.y - 10, '+18', '#4ade80');
              } else {
                this.spawnProjectile({ friendly: false, x: e.x, y: e.y, vx: Math.cos(a) * 95, vy: Math.sin(a) * 95, dmg: Math.round(e.dmg * 0.85), radius: 4, life: 2.0, pierce: 1, color: '#4ade80', shape: 'orb' });
              }
              e.cd = e.cdBase;
            }
          } else if (e.ai === 'spore' || e.ai === 'vine_whip') {
            if (dist > e.range * 0.9) moveStep(Math.cos(a) * e.speed, Math.sin(a) * e.speed);
            if (e.cd <= 0 && dist <= e.range + 45) {
              if (e.ai === 'spore') {
                for (let k = 0; k < 6; k++) {
                  const sa = (Math.PI * 2 * k) / 6;
                  this.spawnProjectile({ friendly: false, x: e.x, y: e.y, vx: Math.cos(sa) * 86, vy: Math.sin(sa) * 86, dmg: Math.round(e.dmg * 0.8), radius: 4, life: 1.8, pierce: 1, color: e.projColor, shape: 'orb' });
                }
              } else {
                this.hazards.push({ x: target.x, y: target.y, r: 22, delay: 0.78, dmg: Math.round(e.dmg * 0.95), color: '#4ade80' });
              }
              e.cd = e.cdBase;
            }
          } else {
            moveStep(Math.cos(a) * e.speed, Math.sin(a) * e.speed);
            if (e.ai === 'slam' && e.cd <= 0 && dist < 50) {
              this.hazards.push({ x: e.x, y: e.y, r: 44, delay: 0.65, dmg: e.dmg, color: '#eab308' });
              e.cd = e.cdBase;
            }
          }
          if (dist < e.radius + target.radius + 1) this.hurtPlayer(target, e.dmg);
        }
      }
    },

    hurtPlayer(p, rawDmg) {
      if (!p || p.down || p.invuln > 0) return;
      if (p.isBot) rawDmg *= 0.6;
      const defRed = p.stats.def * 0.45;
      const shieldMult = p.shieldTimer > 0 ? 1 - p.shieldPower : 1;
      const dmg = Math.max(2, Math.round((rawDmg - defRed) * shieldMult));
      p.hp = Math.max(0, p.hp - dmg);
      p.invuln = 0.55;
      this.addText(p.x, p.y - 10, `-${dmg}`, '#f87171', true);
      if (p.isLocal) {
        Sound.play('hurt');
        this.screenShake(2.6, 0.14);
      }
      if (p.hp <= 0) {
        p.down = true;
        this.spawnBurst(p.x, p.y, '#ef4444', 18);
        if (p.isLocal) this.showEndModal(false);
      }
    },

    updateProjectiles(dt) {
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.life -= dt;
        if (pr.life <= 0) { this.projectiles.splice(i, 1); continue; }
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;

        if (this.dungeon.isCircleBlocked(pr.x, pr.y, Math.max(2, pr.radius - 1))) {
          if (pr.explodeRadius) this.triggerExplosion(pr);
          this.spawnBurst(pr.x, pr.y, pr.color, 3);
          this.projectiles.splice(i, 1);
          continue;
        }

        if (pr.friendly) {
          // Smash breakables with ranged hits
          for (const b of this.breakables) {
            if (!b.broken && Math.hypot(b.x - pr.x, b.y - pr.y) <= 9 + pr.radius) {
              this.smashBreakable(b);
            }
          }
          for (const e of this.enemies) {
            if (e.hp <= 0 || pr.hitSet.has(e.id)) continue;
            if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.radius + pr.radius) {
              pr.hitSet.add(e.id);
              const owner = this.players.find((pl) => pl.id === pr.ownerId);
              const isCrit = owner ? Math.random() * 100 < owner.stats.crit : false;
              const dmg = Math.round(pr.dmg * (isCrit ? 1.65 : 1));
              if (owner?.isLocal || (Net.isHost() && owner?.isBot)) {
                this.tryDamageEnemy(e, dmg, pr.element, pr.ownerId, isCrit);
                if (pr.lifesteal && owner) this.healPlayer(owner, Math.round(dmg * pr.lifesteal));
                if (pr.healOnHit && owner) this.healPlayer(owner, pr.healOnHit);
              }
              if (pr.explodeRadius) this.triggerExplosion(pr);
              pr.pierce -= 1;
              if (pr.pierce <= 0) { this.projectiles.splice(i, 1); break; }
            }
          }
        } else {
          for (const pl of this.players) {
            if (pl.down) continue;
            if (Math.hypot(pl.x - pr.x, pl.y - pr.y) <= pl.radius + pr.radius) {
              if (pl.isLocal || (Net.isHost() && pl.isBot)) this.hurtPlayer(pl, pr.dmg);
              this.spawnBurst(pr.x, pr.y, pr.color, 4);
              this.projectiles.splice(i, 1);
              break;
            }
          }
        }
      }
    },

    triggerExplosion(pr) {
      this.addRingEffect(pr.x, pr.y, pr.explodeRadius, pr.color, 0.28);
      this.spawnBurst(pr.x, pr.y, pr.color, 10);
      if (pr.ownerId === this.localPlayer?.id || Net.isHost()) {
        this.aoeDamageEnemies(pr.x, pr.y, pr.explodeRadius, Math.round(pr.dmg * 0.85), pr.element, pr.ownerId);
      }
      if (pr.shatterCount) {
        for (let k = 0; k < pr.shatterCount; k++) {
          const a = (Math.PI * 2 * k) / pr.shatterCount;
          this.spawnProjectile({
            ownerId: pr.ownerId, friendly: true, x: pr.x, y: pr.y,
            vx: Math.cos(a) * 145, vy: Math.sin(a) * 145,
            dmg: Math.round(pr.dmg * 0.55), radius: 4, life: 0.4, pierce: 1,
            color: pr.color, element: pr.element, shape: 'orb',
          });
        }
      }
    },

    // ---------------- HUD Refresh ----------------
    refreshHud() {
      const p = this.localPlayer;
      if (!p) return;
      const cls = CLASSES[p.classId];
      const el = ELEMENTS[p.activeElement || 'none'] || ELEMENTS.none;

      $('hudClassIcon').textContent = cls.weaponType === 'sword' ? '⚔' : cls.weaponType === 'axe' ? '🪓' : cls.weaponType === 'bow' ? '🏹' : '🪄';
      $('hudPlayerName').textContent = p.name;
      $('hudLevel').textContent = this.profile.level;
      $('hudGold').textContent = this.profile.gold;

      $('hudHpFill').style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
      $('hudHpText').textContent = `${Math.round(p.hp)} / ${p.maxHp}`;
      $('hudMpFill').style.width = `${Math.max(0, (p.mp / p.maxMp) * 100)}%`;
      $('hudMpText').textContent = `${Math.round(p.mp)} / ${p.maxMp}`;

      const elTag = $('hudElementTag');
      elTag.textContent = `${el.icon} ${el.name}`;
      elTag.style.borderColor = el.color;
      elTag.style.color = el.color;

      const setTag = $('hudSetTag');
      if (setTag) {
        const st = p.stats;
        if (st?.awakenedSet) {
          setTag.classList.remove('hidden');
          setTag.textContent = `★ ${st.awakenedSet.def.icon} ${st.awakenedSet.def.name} 4/4`;
          setTag.style.borderColor = st.awakenedSet.def.color;
          setTag.style.color = st.awakenedSet.def.color;
        } else if (st?.activeSet) {
          setTag.classList.remove('hidden');
          setTag.textContent = `${st.activeSet.def.icon} ${st.activeSet.def.name} ${st.activeSet.count}/4`;
          setTag.style.borderColor = st.activeSet.def.color;
          setTag.style.color = st.activeSet.def.color;
        } else {
          setTag.classList.add('hidden');
        }
      }
      $('hudShieldTag').classList.toggle('hidden', p.shieldTimer <= 0);

      const alliesWrap = $('hudAllies');
      alliesWrap.innerHTML = '';
      for (const pl of this.players) {
        if (pl.isLocal) continue;
        const div = document.createElement('div');
        div.className = 'ally-card';
        div.innerHTML = `
          <div>${pl.isBot ? '🤖 ' : ''}${escapeText(pl.name)} <small style="color:#94a3b8">${CLASSES[pl.classId].name}</small></div>
          <div class="ally-bar"><div style="width:${Math.max(0, (pl.hp / pl.maxHp) * 100)}%;background:${pl.down ? '#ef4444' : '#22c55e'}"></div></div>
        `;
        alliesWrap.appendChild(div);
      }

      $('hudStageTitle').textContent = `Màn ${this.stage}/${Rules.stages} • ${this.dungeon.biome.name}`;
      $('hudDiffBadge').textContent = Rules.tiers[this.difficulty.tier].name;
      $('hudRoomTag').textContent = this.bossDefeated
        ? '✓ Cổng đã mở!'
        : this.bossAwakened
        ? '⚔ Trùm đã thức tỉnh!'
        : this.objectiveText();

      const boss = this.enemies.find((e) => e.isBoss && e.hp > 0);
      $('bossBarWrap').classList.toggle('hidden', !boss);
      if (boss) {
        const tag = boss.enraged ? ' 🔥 CUỒNG NỘ' : boss.ccImmuneTimer > 0 ? ' • KHÁNG CHOÁNG' : '';
        $('bossName').textContent = `${boss.name.toUpperCase()} — ${boss.title || ''}${tag}`;
        $('bossHpText').textContent = `${Math.round(boss.hp)} / ${boss.maxHp}`;
        $('bossHpFill').style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
      }

      const sk1 = SkillSystem.getSkillMeta(p.classId, 1, p.activeElement);
      const sk2 = SkillSystem.getSkillMeta(p.classId, 2, p.activeElement);
      $('skBasicIcon').textContent = cls.weaponType === 'sword' ? '⚔' : cls.weaponType === 'axe' ? '🪓' : cls.weaponType === 'bow' ? '🏹' : '🪄';
      $('sk1Name').textContent = sk1.name;
      $('sk1Mp').textContent = `${sk1.mp} MP`;
      $('sk1Icon').textContent = el.icon;
      $('skillSlot1').style.borderColor = el.color;
      $('sk1Cd').classList.toggle('hidden', p.cd[1] <= 0);
      $('sk1Cd').textContent = p.cd[1].toFixed(1);

      $('sk2Name').textContent = sk2.name;
      $('sk2Mp').textContent = `${sk2.mp} MP`;
      $('sk2Icon').textContent = p.classId === 'knight' ? '🛡' : p.classId === 'warrior' ? '🌀' : p.classId === 'ranger' ? '💨' : '✨';
      $('skillSlot2').style.borderColor = el.color;
      $('sk2Cd').classList.toggle('hidden', p.cd[2] <= 0);
      $('sk2Cd').textContent = p.cd[2].toFixed(1);

      const target = this.getNearestInteractable();
      const prompt = $('interactPrompt');
      if (!target) {
        prompt.classList.add('hidden');
      } else {
        prompt.classList.remove('hidden');
        if (target.kind === 'loot') {
          const r = RARITIES[target.obj.item.rarity];
          prompt.textContent = `[E] Nhặt ${target.obj.item.name} (${r.name})`;
          prompt.style.borderColor = r.bg;
        } else if (target.kind === 'chest') {
          const r = RARITIES[target.obj.rarity];
          prompt.textContent = `[E] Mở Rương ${r.name} (ra đồ ${r.name})`;
          prompt.style.borderColor = r.bg;
        } else {
          prompt.textContent = this.stage === Rules.stages ? '[E] Kết thúc ván' : `[E] Vào Cổng qua Màn ${this.stage + 1}`;
          prompt.style.borderColor = '#fde047';
        }
      }
    },

    // ---------------- Detailed Pixel Renderer ----------------
    renderWorld() {
      const ctx = this.ctx;
      const d = this.dungeon;
      if (!d) return;
      const biome = d.biome;
      const tiles = Sprites.getBiomeTiles(biome);

      ctx.fillStyle = biome.wallTop;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);

      let ox = -Math.round(this.camX);
      let oy = -Math.round(this.camY);
      if (this.shakeTime > 0) {
        ox += Math.round((Math.random() - 0.5) * this.shakeMag * 2);
        oy += Math.round((Math.random() - 0.5) * this.shakeMag * 2);
      }

      ctx.save();
      ctx.translate(ox, oy);

      const startTx = Math.max(0, Math.floor(this.camX / TILE_SIZE) - 1);
      const endTx = Math.min(d.mapW - 1, Math.ceil((this.camX + VIEW_W) / TILE_SIZE) + 1);
      const startTy = Math.max(0, Math.floor(this.camY / TILE_SIZE) - 1);
      const endTy = Math.min(d.mapH - 1, Math.ceil((this.camY + VIEW_H) / TILE_SIZE) + 1);

      for (let ty = startTy; ty <= endTy; ty++) {
        for (let tx = startTx; tx <= endTx; tx++) {
          const t = d.getTile(tx, ty);
          if (t === 0) continue;
          const px = tx * TILE_SIZE;
          const py = ty * TILE_SIZE;
          if (t === 1) {
            ctx.drawImage(tiles.floors[d.variants[ty * d.mapW + tx]], px, py, 16, 16);
            // Soft cast shadow beneath north walls
            if (d.getTile(tx, ty - 1) === 2) {
              ctx.fillStyle = 'rgba(0,0,0,0.24)';
              ctx.fillRect(px, py, TILE_SIZE, 4);
            }
          } else if (t === 2) {
            const southFloor = d.getTile(tx, ty + 1) === 1;
            const useMoss = (tx + ty) % 3 === 0;
            ctx.drawImage(southFloor ? (useMoss ? tiles.wallFrontMoss : tiles.wallFront) : tiles.wallTop, px, py, 16, 16);
          }
        }
      }

      // Decorative room rugs, boss rune circle, banners & torches
      for (const r of d.rooms) {
        if (r.type === 'spawn' || r.type === 'treasure') {
          const rw = 58;
          const rh = 38;
          ctx.fillStyle = biome.rugMain;
          ctx.fillRect(r.cx - rw / 2, r.cy - rh / 2, rw, rh);
          ctx.strokeStyle = biome.rugTrim;
          ctx.lineWidth = 2;
          ctx.strokeRect(r.cx - rw / 2 + 2, r.cy - rh / 2 + 2, rw - 4, rh - 4);
          ctx.save();
          ctx.translate(r.cx, r.cy);
          ctx.lineWidth = 0.5;
          ctx.strokeRect(-24,-14,48,28);
          ctx.fillStyle = biome.rugTrim;
          for (const side of [-1,1]) {
            for (let y=-17;y<=17;y+=2) ctx.fillRect(29*side,y,side*2,0.75);
            for (const x of [-21,-15,15,21]) {
              ctx.fillRect(x-1,side*11,3,1);
              ctx.fillRect(x,side*11-1,1,3);
            }
          }
          ctx.rotate(Math.PI/4);
          ctx.strokeRect(-9,-9,18,18);
          ctx.strokeRect(-8,-8,16,16);
          ctx.restore();
        } else if (r.type === 'boss') {
          // Grand Boss Sanctum rune circle
          ctx.strokeStyle = this.bossAwakened ? '#ef4444' : '#64748b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(r.cx, r.cy, 44, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = this.bossAwakened ? '#fbbf24' : '#475569';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(r.cx, r.cy, 36, 0, Math.PI * 2);
          ctx.stroke();
          if (this.mode === 'playing' && !this.bossAwakened && !this.bossDefeated) {
            ctx.fillStyle = '#e2e8f0';
            ctx.font = 'bold 7px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(this.objectiveText(), r.cx, r.cy + 3);
          }
        }

        // Hanging medieval banners on north wall
        for (const bn of r.banners || []) {
          ctx.fillStyle = '#eab308';
          ctx.fillRect(bn.x - 4, bn.y, 9, 2);
          ctx.fillStyle = biome.rugMain;
          ctx.fillRect(bn.x - 3, bn.y + 2, 7, 10);
          ctx.fillStyle = biome.rugTrim;
          ctx.fillRect(bn.x - 1, bn.y + 4, 3, 4);
          ctx.fillStyle = biome.rugMain;
          ctx.fillRect(bn.x - 3, bn.y + 12, 2, 2);
          ctx.fillRect(bn.x + 2, bn.y + 12, 2, 2);
        }

        // Wall torches + fast glow blit
        for (const tr of r.torches) {
          ctx.fillStyle = '#78350f';
          ctx.fillRect(tr.x - 1, tr.y, 3, 6);
          const flick = Math.sin(this.time * 12 + tr.x) > 0 ? 1 : 0;
          ctx.fillStyle = biome.torch;
          ctx.fillRect(tr.x - 2, tr.y - 3 - flick, 5, 4 + flick);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(tr.x - 1, tr.y - 2, 3, 2);
          if (!this.lowFx) {
            ctx.drawImage(Sprites.glows.warm, tr.x - 28, tr.y - 28, 56, 56);
            for (let i = 0; i < 3; i++) {
              const rise = (this.time * 13 + tr.x + i * 5) % 15;
              ctx.fillStyle = rise < 7 ? '#fff2ac' : biome.torch;
              ctx.fillRect(Math.round(tr.x + Math.sin(rise * 0.5 + i) * 3), tr.y - 4 - Math.floor(rise), 1, 1);
            }
          }
        }
      }

      // Healing Campfire in Hub
      const cf = d.campfire;
      if (cf) {
        if (!this.lowFx) {
          ctx.drawImage(Sprites.glows.gold, cf.x - 38, cf.y - 38, 76, 76);
        }
        ctx.strokeStyle = 'rgba(74,222,128,0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cf.x, cf.y, cf.radius, 0, Math.PI * 2);
        ctx.stroke();
        const fire = Sprites.fireFrames[Math.floor(this.time * 12) % Sprites.fireFrames.length];
        ctx.drawImage(fire, cf.x - 10, cf.y - 12, 20, 20);
      }

      // Ancient Seals (Cổ Thạch Ấn Ký)
      for (const s of this.seals) {
        const el = ELEMENTS[s.element] || ELEMENTS.fire;
        // Outer capture circle
        ctx.strokeStyle = s.activated ? '#4ade80' : el.color;
        ctx.globalAlpha = s.activated ? 0.5 : 0.7;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.stroke();
        // Capture progress arc
        if (!s.activated && s.progress > 0) {
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.radius + 3, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * s.progress) / 100);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        if (!this.lowFx) {
          const glowKey = s.activated ? 'green' : s.element === 'water' ? 'blue' : s.element === 'nature' ? 'green' : s.element === 'earth' ? 'gold' : 'red';
          ctx.drawImage(Sprites.glows[glowKey], s.x - 36, s.y - 36, 72, 72);
        }
        // Central stone rune pedestal
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(s.x - 8, s.y - 8, 16, 16);
        ctx.fillStyle = s.activated ? '#22c55e' : '#475569';
        ctx.fillRect(s.x - 6, s.y - 6, 12, 12);
        ctx.fillStyle = s.activated ? '#fef08a' : el.color;
        ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
        ctx.font = 'bold 6px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(s.activated ? 'ĐÃ KÍCH HOẠT' : `${Math.round(s.progress)}%`, s.x, s.y - 12);
      }

      // Smashable barrels & crates
      for (const b of this.breakables) {
        if (b.broken) continue;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(b.x - 5, b.y + 4, 10, 3);
        ctx.drawImage(Sprites.props[b.kind], Math.round(b.x - 6), Math.round(b.y - 6), 12, 12);
      }

      // Portal (when Boss defeated)
      if (this.portal) {
        const pr = this.portal;
        if (!this.lowFx) ctx.drawImage(Sprites.glows.gold, pr.x - 42, pr.y - 42, 84, 84);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.r - 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.r, this.time * 3, this.time * 3 + Math.PI * 1.5);
        ctx.stroke();
      }

      // Chests
      for (const ch of this.chests) {
        const sp = Sprites.chests[ch.rarity]?.[ch.opened ? 'open' : 'closed'];
        if (!sp) continue;
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(ch.x - 7, ch.y + 4, 14, 4);
        if (!ch.opened && !this.lowFx) {
          ctx.fillStyle = RARITIES[ch.rarity].glow;
          ctx.beginPath();
          ctx.arc(ch.x, ch.y, 12 + Math.sin(this.time * 4 + ch.x) * 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.drawImage(sp, Math.round(ch.x - 8), Math.round(ch.y - 9), 16, 16);
      }

      // Orbs
      for (const o of this.orbs) {
        const bob = Math.sin(this.time * 6 + o.x) * 1.5;
        ctx.fillStyle = o.kind === 'hp' ? '#ef4444' : '#38bdf8';
        ctx.fillRect(Math.round(o.x - 2), Math.round(o.y - 2 + bob), 5, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(o.x - 1), Math.round(o.y - 1 + bob), 2, 2);
      }

      // Ground loot items
      for (const li of this.lootItems) {
        const r = RARITIES[li.item.rarity];
        const bob = Math.sin(this.time * 4 + li.bob) * 2;
        if (!this.lowFx) {
          ctx.fillStyle = r.glow.replace(/[\d.]+\)$/, '0.34)');
          ctx.fillRect(Math.round(li.x - 3), Math.round(li.y - 30), 7, 32);
        }
        ctx.fillStyle = r.bg;
        ctx.fillRect(Math.round(li.x - 7), Math.round(li.y - 7 + bob), 14, 14);
        ctx.strokeStyle = r.border;
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.round(li.x - 7), Math.round(li.y - 7 + bob), 14, 14);
        ctx.drawImage(Sprites.getItemCanvas(li.item), Math.round(li.x - 6), Math.round(li.y - 6 + bob), 12, 12);
      }

      // Ground hazard warning circles (boss roots / meteor slams / vines)
      for (const h of this.hazards) {
        ctx.save();
        ctx.fillStyle = h.color + '33';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = h.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r * Math.max(0.15, h.delay), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Enemies
      for (const e of this.enemies) {
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + e.radius - 1, e.radius * 0.9, e.radius * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();

        const bob = Math.round(Math.sin(this.time * 6 + e.id) * 1);
        if (e.isBoss) {
          const sp = Sprites.bosses[e.type] || Sprites.bosses.skeleton_king;
          // Draw crisp charge telegraph line before Boss dashes!
          if (e.telegraphTimer > 0) {
            ctx.save();
            ctx.translate(e.x, e.y);
            ctx.rotate(e.telegraphAngle);
            ctx.fillStyle = 'rgba(239,68,68,0.34)';
            ctx.fillRect(0, -10, 92, 20);
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(0, -10, 92, 20);
            ctx.restore();
          }
          // Enrage / Unstoppable aura ring
          if (e.enraged) {
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius + 5 + Math.sin(this.time * 10) * 2, 0, Math.PI * 2);
            ctx.stroke();
          } else if (e.ccImmuneTimer > 0) {
            ctx.strokeStyle = '#fde04788';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.radius + 4, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (!this.lowFx) ctx.drawImage(Sprites.glows.red, e.x - 38, e.y - 38, 76, 76);
          ctx.drawImage(sp, Math.round(e.x - 20), Math.round(e.y - 22 + bob), 40, 40);
        } else {
          const sp = Sprites.enemies[e.type]?.right || Sprites.enemies.slime.right;
          ctx.drawImage(sp, Math.round(e.x - 8), Math.round(e.y - 9 + bob), 16, 16);
        }

        if (e.flash > 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.fillRect(Math.round(e.x - e.radius), Math.round(e.y - e.radius), e.radius * 2, e.radius * 2);
        }

        if (e.burnTimer > 0) { ctx.fillStyle = '#ff6b35'; ctx.fillRect(e.x - 5, e.y - e.radius - 8, 3, 3); }
        if (e.slowTimer > 0) { ctx.fillStyle = '#38bdf8'; ctx.fillRect(e.x - 1, e.y - e.radius - 8, 3, 3); }
        if (e.stunTimer > 0) { ctx.fillStyle = '#fde047'; ctx.fillRect(e.x + 3, e.y - e.radius - 8, 3, 3); }
        if (e.poisonTimer > 0) { ctx.fillStyle = '#4ade80'; ctx.fillRect(e.x - 1, e.y - e.radius - 11, 3, 3); }

        if (!e.isBoss && e.hp < e.maxHp) {
          const bw = 16;
          ctx.fillStyle = '#090910';
          ctx.fillRect(Math.round(e.x - bw / 2), Math.round(e.y - e.radius - 5), bw, 3);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(Math.round(e.x - bw / 2), Math.round(e.y - e.radius - 5), Math.max(1, Math.round((e.hp / e.maxHp) * bw)), 3);
        }
      }

      // Players (2-frame walk animation + real held pixel weapon!)
      if (this.mode === 'playing') {
        for (const pl of this.players) {
          ctx.fillStyle = 'rgba(0,0,0,0.44)';
          ctx.beginPath();
          ctx.ellipse(pl.x, pl.y + 6, 7, 2.8, 0, 0, Math.PI * 2);
          ctx.fill();

          if (pl.activeElement && pl.activeElement !== 'none') {
            ctx.strokeStyle = ELEMENTS[pl.activeElement].color + 'aa';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(pl.x, pl.y + 5, 8, 3.5, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          const cast = !pl.down && pl.castFx;
          const pose = cast ? Math.sin(Math.PI * Math.min(1, cast.age / 0.32)) : 0;
          const aim = pose ? cast.angle : pl.aimAngle;
          const facingLeft = Math.cos(aim) < 0;
          const frame = pl.moving ? (Math.floor(this.time * 9) % 2) : 0;
          const visual = pl.isLocal
            ? Sprites.getHeroVisualFromEquipped(pl.classId, this.profile.equipped)
            : (pl.visual || Sprites.getHeroVisualFromEquipped(pl.classId, null));
          const sp = Sprites.getHeroSprite(pl.classId, visual, frame, facingLeft);
          if (cast) drawCast(ctx, pl, sp, this.lowFx);
          ctx.save();
          const thrust = pl.classId === 'ranger' ? -3 : 2;
          ctx.translate(Math.round(Math.cos(aim) * thrust * pose),
            Math.round((pl.classId === 'mage' ? -5 : pl.classId === 'warrior' ? 2 : Math.sin(aim) * thrust) * pose));
          if (pl.invuln > 0 && Math.floor(this.time * 20) % 2 === 0) ctx.globalAlpha = 0.5;
          if (pl.down) ctx.globalAlpha = 0.35;
          if (sp) ctx.drawImage(sp, Math.round(pl.x - 9), Math.round(pl.y - 11), 18, 18);
          ctx.globalAlpha = 1;

          // Held pixel weapon colored by rarity & element!
          if (!pl.down) {
            const wType = CLASSES[pl.classId].weaponType;
            const wRar = pl.isLocal ? (this.profile.equipped?.weapon?.rarity || 'common') : (pl.weaponRarity || 'common');
            const wCanvas = Sprites.getWeaponHoldCanvas(wType, pl.activeElement, wRar);
            const swingOffset = pl.swingAnim > 0 ? Math.sin(pl.swingAnim * 28) * 0.9 : 0;
            ctx.save();
            ctx.translate(Math.round(pl.x), Math.round(pl.y));
            const sweep = pl.classId === 'knight' || pl.classId === 'warrior';
            ctx.rotate(pl.spinTimer > 0 ? this.time * 14 : aim + swingOffset + (sweep ? pose * 1.3 : 0));
            ctx.translate(3 * pose, 0);
            ctx.drawImage(wCanvas, 2, -8, 16, 16);
            ctx.restore();
          }
          ctx.restore();

          if (pl.shieldTimer > 0) {
            ctx.strokeStyle = pl.activeElement === 'earth' ? '#eab308' : '#38bdf8';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(pl.x, pl.y, 12, 0, Math.PI * 2);
            ctx.stroke();
          }

          if (!pl.isLocal) {
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 6px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(pl.name, Math.round(pl.x), Math.round(pl.y - 12));
          }
        }

        // Subtle directional quest compass around local player!
        const lp = this.localPlayer;
        if (lp && !lp.down) {
          let goal = null;
          let gCol = '#fde047';
          if (this.portal) {
            goal = this.portal;
            gCol = '#38bdf8';
          } else if (this.bossAwakened) {
            goal = this.enemies.find((e) => e.isBoss && e.hp > 0) || this.dungeon.bossRoom;
            gCol = '#ef4444';
          } else {
            const step = this.objectiveSteps()[0];
            const candidates = step?.kind === 'kills' ? this.enemies :
              step?.kind === 'chests' ? this.chests : this.seals;
            let bestD = Infinity;
            for (const s of candidates) {
              if (s.activated || s.opened || s.hp <= 0) continue;
              const d2 = Math.hypot(s.x - lp.x, s.y - lp.y);
              if (d2 < bestD) {
                bestD = d2;
                goal = s;
                gCol = step?.kind === 'kills' ? '#fb923c' : ELEMENTS[s.element]?.color || '#fde047';
              }
            }
          }
          if (goal) {
            const gx = goal.x !== undefined ? goal.x : goal.cx;
            const gy = goal.y !== undefined ? goal.y : goal.cy;
            const gd = Math.hypot(gx - lp.x, gy - lp.y);
            if (gd > 55) {
              const a = Math.atan2(gy - lp.y, gx - lp.x);
              const ax = lp.x + Math.cos(a) * 18;
              const ay = lp.y + Math.sin(a) * 18;
              ctx.save();
              ctx.translate(ax, ay);
              ctx.rotate(a);
              ctx.fillStyle = gCol;
              ctx.beginPath();
              ctx.moveTo(4, 0);
              ctx.lineTo(-3, -3);
              ctx.lineTo(-3, 3);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
          }
        }
      }

      // Slashes, rings, projectiles, particles, texts
      for (const s of this.slashes) {
        ctx.save();
        ctx.globalAlpha = s.life / s.maxLife;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.range * 0.78, s.angle - s.arc / 2, s.angle + s.arc / 2);
        ctx.stroke();
        ctx.restore();
      }
      for (const r of this.rings) {
        ctx.save();
        ctx.globalAlpha = r.life / r.maxLife;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (const pr of this.projectiles) {
        ctx.fillStyle = pr.color;
        if (!this.lowFx && pr.friendly) {
          ctx.save();
          ctx.translate(pr.x, pr.y);
          ctx.rotate(Math.atan2(pr.vy, pr.vx));
          for (let i = 1; i <= 5; i++) {
            ctx.globalAlpha = (6 - i) * 0.11;
            const width = Math.max(1, pr.radius - i);
            ctx.fillRect(-4 * i, -width, 4, width * 2);
          }
          ctx.restore();
        }
        if (pr.shape === 'arrow') {
          const a = Math.atan2(pr.vy, pr.vx);
          ctx.save();
          ctx.translate(pr.x, pr.y);
          ctx.rotate(a);
          ctx.fillRect(-5, -1, 10, 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(3, -1, 2, 2);
          ctx.restore();
        } else if (pr.shape === 'wave') {
          const a = Math.atan2(pr.vy, pr.vx);
          ctx.save();
          ctx.translate(pr.x, pr.y);
          ctx.rotate(a);
          ctx.strokeStyle = pr.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(-4, 0, 9, -0.9, 0.9);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(pr.x - 1), Math.round(pr.y - 1), 2, 2);
        }
      }
      for (const pt of this.particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
      }
      ctx.globalAlpha = 1;

      ctx.textAlign = 'center';
      for (const t of this.texts) {
        ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
        ctx.font = t.big ? 'bold 9px sans-serif' : 'bold 7px sans-serif';
        ctx.fillStyle = '#000000';
        ctx.fillText(t.text, Math.round(t.x + 1), Math.round(t.y + 1));
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, Math.round(t.x), Math.round(t.y));
      }
      ctx.globalAlpha = 1;

      ctx.restore();

      // Screen-space ambient floating motes & subtle biome atmosphere
      if (!this.lowFx) {
        ctx.fillStyle = biome.ambient;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        ctx.fillStyle = biome.torch;
        for (const m of this.ambientMotes) {
          ctx.globalAlpha = m.alpha * 0.65;
          ctx.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size);
        }
        ctx.globalAlpha = 1;
      }
    },

    renderMinimap() {
      const ctx = this.minimapCtx;
      const d = this.dungeon;
      ctx.clearRect(0, 0, 90, 90);
      if (!d) return;

      const cell = 14;
      const pad = 10;

      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 3;
      for (const r of d.rooms) {
        for (const nid of r.edges) {
          const o = d.rooms[nid];
          ctx.beginPath();
          ctx.moveTo(pad + r.gx * cell + 5, pad + r.gy * cell + 5);
          ctx.lineTo(pad + o.gx * cell + 5, pad + o.gy * cell + 5);
          ctx.stroke();
        }
      }

      const curRoom = this.localPlayer ? d.getRoomAt(this.localPlayer.x, this.localPlayer.y) : null;
      for (const r of d.rooms) {
        const x = pad + r.gx * cell;
        const y = pad + r.gy * cell;
        if (r.type === 'spawn') ctx.fillStyle = '#38bdf8';
        else if (r.type === 'boss') ctx.fillStyle = this.bossAwakened ? '#ef4444' : '#7f1d1d';
        else if (r.type === 'treasure') ctx.fillStyle = '#facc15';
        else if (r.type === 'seal') {
          const s = this.seals.find((x) => x.roomId === r.id);
          ctx.fillStyle = s?.activated ? '#4ade80' : ELEMENTS[s?.element || 'fire'].color;
        } else ctx.fillStyle = r.visited ? '#cbd5e1' : '#475569';
        ctx.fillRect(x, y, 10, 10);
        if (curRoom && curRoom.id === r.id) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x - 1, y - 1, 12, 12);
        }
      }
    },
  };

  window.Game = game;
  window.addEventListener('DOMContentLoaded', () => game.init());
})();
