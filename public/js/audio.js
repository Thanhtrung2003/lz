(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.volume = 0.22;
    }

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try {
          this.ctx = new AC();
        } catch (_) {
          return;
        }
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    tone(freq, dur, type = 'square', endFreq = null, volMult = 1, delay = 0) {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
      }
      const v = this.volume * volMult;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(v, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    noise(dur, volMult = 0.5, filterFreq = 900) {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const bufSize = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(this.volume * volMult, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
    }

    play(name, extra = '') {
      if (this.muted) return;
      this.unlock();
      switch (name) {
        case 'slash':
          this.noise(0.08, 0.35, 1600);
          this.tone(240, 0.08, 'sawtooth', 90, 0.38);
          break;
        case 'axe':
          this.noise(0.11, 0.45, 700);
          this.tone(150, 0.12, 'sawtooth', 58, 0.5);
          break;
        case 'bow':
          this.tone(620, 0.07, 'triangle', 260, 0.35);
          break;
        case 'magic':
          this.tone(420, 0.11, 'sine', 760, 0.32);
          break;
        case 'skill':
          if (extra === 'fire') {
            this.noise(0.22, 0.45, 950);
            this.tone(210, 0.22, 'sawtooth', 70, 0.45);
          } else if (extra === 'water') {
            this.tone(540, 0.18, 'sine', 240, 0.4);
            this.tone(780, 0.16, 'triangle', 480, 0.25, 0.04);
          } else if (extra === 'earth') {
            this.noise(0.2, 0.55, 420);
            this.tone(120, 0.22, 'square', 45, 0.5);
          } else if (extra === 'nature') {
            this.tone(360, 0.14, 'triangle', 680, 0.36);
            this.tone(520, 0.16, 'sine', 820, 0.28, 0.05);
          } else {
            this.tone(330, 0.16, 'square', 660, 0.32);
          }
          break;
        case 'hit':
          this.tone(190, 0.06, 'square', 80, 0.32);
          break;
        case 'crit':
          this.tone(520, 0.07, 'square', 900, 0.38);
          this.tone(180, 0.08, 'sawtooth', 80, 0.3);
          break;
        case 'hurt':
          this.tone(150, 0.14, 'sawtooth', 65, 0.5);
          break;
        case 'enemy_die':
          this.noise(0.09, 0.35, 800);
          this.tone(220, 0.12, 'square', 60, 0.35);
          break;
        case 'boss_die':
          this.noise(0.45, 0.55, 500);
          [260, 330, 392, 523].forEach((f, i) => this.tone(f, 0.28, 'square', f * 1.03, 0.35, i * 0.11));
          break;
        case 'chest':
          [392, 494, 587, 784].forEach((f, i) => this.tone(f, 0.16, 'triangle', f, 0.38, i * 0.07));
          break;
        case 'pickup':
          this.tone(620, 0.07, 'triangle', 880, 0.35);
          this.tone(880, 0.1, 'triangle', 1040, 0.3, 0.06);
          break;
        case 'equip':
          this.tone(420, 0.07, 'square', 560, 0.25);
          break;
        case 'levelup':
          [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, 'square', f, 0.32, i * 0.09));
          break;
        case 'door':
          this.tone(140, 0.14, 'square', 90, 0.3);
          break;
        case 'portal':
          [320, 480, 640, 960].forEach((f, i) => this.tone(f, 0.18, 'sine', f * 1.1, 0.28, i * 0.06));
          break;
        case 'error':
          this.tone(180, 0.12, 'square', 130, 0.25);
          break;
      }
    }
  }

  global.Sound = new SoundEngine();
})(window);
