// Motor de sonido 8-bit por Web Audio API (sin archivos externos)

class RetroAudio {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = true;
    this.bgmEnabled = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
  }

  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setSfx(on) {
    this.sfxEnabled = on;
  }

  setBgm(on) {
    this.bgmEnabled = on;
    if (on) {
      this.ensureCtx();
      this.startBgm();
    } else {
      this.stopBgm();
    }
  }

  tone(freq, dur, type = "square", vol = 0.08, slideTo = null, delay = 0) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noise(dur, vol = 0.1, delay = 0) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const bufSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  menuMove() {
    this.tone(420, 0.05, "square", 0.05, 520);
  }

  menuSelect() {
    this.tone(520, 0.06, "square", 0.07, 660);
    this.tone(780, 0.09, "square", 0.06, 980, 0.05);
  }

  menuBack() {
    this.tone(360, 0.07, "square", 0.06, 200);
  }

  jump() {
    this.tone(210, 0.11, "square", 0.05, 510);
  }

  whiff() {
    this.noise(0.06, 0.04);
    this.tone(260, 0.05, "triangle", 0.03, 120);
  }

  hitLight() {
    this.noise(0.08, 0.11);
    this.tone(190, 0.08, "sawtooth", 0.09, 65);
  }

  hitHeavy() {
    this.noise(0.13, 0.16);
    this.tone(140, 0.14, "square", 0.12, 42);
    this.tone(320, 0.06, "triangle", 0.06, 90);
  }

  block() {
    this.tone(560, 0.05, "square", 0.06, 280);
    this.tone(240, 0.06, "triangle", 0.05, 160);
  }

  ultiReady() {
    this.tone(523, 0.08, "square", 0.06);
    this.tone(659, 0.08, "square", 0.06, null, 0.06);
    this.tone(1046, 0.14, "square", 0.07, null, 0.12);
  }

  ultiFreeze() {
    this.tone(180, 0.25, "sawtooth", 0.12, 720);
    this.tone(90, 0.35, "square", 0.1, 360, 0.05);
    this.noise(0.18, 0.08, 0.04);
  }

  ultiBlast() {
    this.noise(0.28, 0.18);
    this.tone(280, 0.28, "sawtooth", 0.13, 55);
    this.tone(560, 0.16, "square", 0.07, 140, 0.02);
  }

  roundBell() {
    this.tone(784, 0.18, "triangle", 0.1, 770);
    this.tone(1568, 0.12, "square", 0.04, 1540);
  }

  fight() {
    this.tone(330, 0.08, "square", 0.09);
    this.tone(440, 0.08, "square", 0.09, null, 0.06);
    this.tone(660, 0.22, "sawtooth", 0.1, 520, 0.12);
  }

  ko() {
    this.noise(0.45, 0.2);
    this.tone(220, 0.45, "sawtooth", 0.14, 38);
    this.tone(110, 0.55, "square", 0.12, 28, 0.08);
  }

  victory() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => {
      this.tone(n, i === 3 ? 0.35 : 0.12, "square", 0.07, null, i * 0.1);
    });
  }

  startBgm() {
    this.stopBgm();
    if (!this.bgmEnabled) return;
    const bass = [110, 110, 131, 110, 147, 147, 131, 98];
    const lead = [440, 0, 523, 440, 587, 0, 659, 523, 440, 0, 392, 440, 523, 494, 440, 392];
    this.bgmTimer = setInterval(() => {
      if (!this.bgmEnabled || !this.ctx) return;
      const step = this.bgmStep++;
      const now = this.ctx.currentTime;
      // Bass
      const bFreq = bass[step % bass.length];
      this._bgmNote(bFreq, 0.13, "triangle", 0.045, now);
      // Lead
      const lFreq = lead[step % lead.length];
      if (lFreq > 0) {
        this._bgmNote(lFreq, 0.09, "square", 0.022, now);
      }
      // Snare tick on off-beats
      if (step % 2 === 1) {
        const dur = 0.03;
        const size = Math.floor(this.ctx.sampleRate * dur);
        const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size);
        const s = this.ctx.createBufferSource();
        s.buffer = buf;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.025, now);
        s.connect(g);
        g.connect(this.ctx.destination);
        s.start(now);
      }
    }, 155);
  }

  _bgmNote(freq, dur, type, vol, when) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    gain.gain.setValueAtTime(vol, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(when);
    osc.stop(when + dur + 0.01);
  }

  stopBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const audio = new RetroAudio();
