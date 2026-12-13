// Synthesized Web Audio sound effects — works offline and inside APK without external audio files
class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, duration = 0.18, type = 'sine', gainVal = 0.14, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  cardFlip() {
    this.playTone(320, 0.09, 'triangle', 0.1);
    this.playTone(540, 0.12, 'sine', 0.09, 0.05);
  }

  click() {
    this.playTone(480, 0.06, 'sine', 0.08);
  }

  nightFall() {
    // Deep eerie minor chord
    this.playTone(130.8, 0.9, 'sine', 0.14, 0);
    this.playTone(155.5, 0.85, 'triangle', 0.09, 0.12);
    this.playTone(196.0, 0.95, 'sine', 0.08, 0.24);
  }

  dawnRise() {
    // Bright rising chime
    this.playTone(392, 0.25, 'sine', 0.12, 0);
    this.playTone(493.8, 0.28, 'sine', 0.12, 0.14);
    this.playTone(587.3, 0.45, 'triangle', 0.13, 0.28);
  }

  elimination() {
    // Dramatic low impact boom
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.45);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.55);
  }

  tick() {
    this.playTone(920, 0.03, 'triangle', 0.055, 0);
  }

  heartbeat() {
    this.playTone(75, 0.12, 'sine', 0.2, 0);
    this.playTone(62, 0.14, 'sine', 0.16, 0.16);
  }

  victory() {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this.playTone(freq, 0.32, 'triangle', 0.14, i * 0.12);
    });
  }
}

export const sfx = new SoundManager();
