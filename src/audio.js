// Retro-Cute Web Audio Synthesizer (zero external audio files needed)

class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastShotAt = 0;
    this.lastHitAt = 0;
    this.lastCoinAt = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, endFreq, dur, type = 'square', gainVal = 0.06, delay = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + dur);
    }
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  shoot(tier = 1) {
    const now = performance.now();
    if (now - this.lastShotAt < 55) return; // Keep danmaku crisp, not noisy
    this.lastShotAt = now;
    const base = 520 + (tier % 5) * 70;
    this._tone(base, base * 0.42, 0.055, tier >= 5 ? 'sawtooth' : 'triangle', 0.032);
  }

  hit(isCrit = false) {
    const now = performance.now();
    if (now - this.lastHitAt < 45) return;
    this.lastHitAt = now;
    if (isCrit) {
      this._tone(780, 1280, 0.07, 'square', 0.04);
    } else {
      this._tone(210, 110, 0.04, 'triangle', 0.03);
    }
  }

  breakObs(isBoss = false) {
    if (isBoss) {
      this._tone(523, 523, 0.1, 'square', 0.06, 0);
      this._tone(659, 659, 0.1, 'square', 0.06, 0.09);
      this._tone(784, 784, 0.12, 'square', 0.06, 0.18);
      this._tone(1046, 1046, 0.25, 'square', 0.07, 0.28);
    } else {
      this._tone(340, 120, 0.09, 'sawtooth', 0.045);
      this._tone(660, 990, 0.08, 'triangle', 0.04, 0.03);
    }
  }

  coin() {
    const now = performance.now();
    if (now - this.lastCoinAt < 75) return;
    this.lastCoinAt = now;
    this._tone(988, 1318, 0.08, 'sine', 0.035);
  }

  merge(tier = 2) {
    const root = 440 + tier * 35;
    this._tone(root, root * 1.25, 0.08, 'triangle', 0.06, 0);
    this._tone(root * 1.25, root * 1.5, 0.1, 'square', 0.05, 0.06);
    this._tone(root * 1.5, root * 2.0, 0.16, 'triangle', 0.06, 0.12);
  }

  summon() {
    this._tone(380, 620, 0.08, 'triangle', 0.05);
  }

  fever() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => {
      this._tone(f, f * 1.05, 0.12, 'square', 0.05, i * 0.055);
    });
  }

  click() {
    this._tone(620, 480, 0.035, 'triangle', 0.03);
  }
}

export const sfx = new SoundFX();
