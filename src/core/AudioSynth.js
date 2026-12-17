/**
 * Procedural WebAudio synthesizer for Magma Astrolabe.
 * Provides atmospheric subterranean music, volcanic ambience, tactile bronze gear clicks,
 * vent warning/eruption cues, menu transitions, and victory/defeat fanfares.
 */
export class AudioSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;

    this._ambienceStarted = false;
    this._ambienceMaster = null;
    this._celestialTimer = null;
    this._lastVentWarnMs = 0;
    this._lastVentEruptMs = 0;
    this._scaleIndex = 0;
  }

  _ensureContext() {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this._ambienceStarted) {
        this._startAmbience(this.ctx);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /**
   * Initialize atmospheric subterranean drone, gentle volcanic airflow,
   * and periodic celestial observatory chimes.
   */
  _startAmbience(ctx) {
    if (this._ambienceStarted) return;
    this._ambienceStarted = true;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.11, now + 1.8);
    master.connect(ctx.destination);
    this._ambienceMaster = master;

    // Deep obsidian drone (A1 + E2 warm low-pass pad)
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.connect(master);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(0.07, now);
    lfoGain.gain.setValueAtTime(90, now);
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start(now);

    const droneA = ctx.createOscillator();
    const droneAGain = ctx.createGain();
    droneA.type = 'sine';
    droneA.frequency.setValueAtTime(55, now);
    droneAGain.gain.setValueAtTime(0.45, now);
    droneA.connect(droneAGain).connect(filter);
    droneA.start(now);

    const droneE = ctx.createOscillator();
    const droneEGain = ctx.createGain();
    droneE.type = 'triangle';
    droneE.frequency.setValueAtTime(82.41, now);
    droneEGain.gain.setValueAtTime(0.24, now);
    droneE.connect(droneEGain).connect(filter);
    droneE.start(now);

    // Subtle subterranean magma airflow bed
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(340, now);
    band.Q.setValueAtTime(0.9, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.06, now);
    noise.connect(band).connect(noiseGain).connect(master);
    noise.start(now);

    // Gentle celestial observatory motif every ~2.6 seconds
    const motif = [220.0, 261.63, 329.63, 392.0, 493.88, 392.0, 329.63, 293.66];
    this._celestialTimer = setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const freq = motif[this._scaleIndex % motif.length];
      this._scaleIndex++;

      const osc = this.ctx.createOscillator();
      const noteGain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      noteGain.gain.setValueAtTime(0.0001, t);
      noteGain.gain.linearRampToValueAtTime(0.12, t + 0.18);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
      osc.connect(noteGain).connect(master);
      osc.start(t);
      osc.stop(t + 2.35);
    }, 2600);
  }

  /**
   * Adjust background ambience volume smoothly (e.g. softer while paused).
   * @param {boolean} paused
   */
  setPausedDuck(paused) {
    if (!this.ctx || !this._ambienceMaster) return;
    const target = this.muted ? 0.0001 : paused ? 0.04 : 0.11;
    this._ambienceMaster.gain.setTargetAtTime(target, this.ctx.currentTime, 0.18);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx && this._ambienceMaster) {
      const target = this.muted ? 0.0001 : 0.11;
      this._ambienceMaster.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  playMenuClick() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.055);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playGearTick(pitchShift = 0) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 + pitchShift * 42, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.035);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  playChime(freq = 660) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  playError() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.22);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playVentWarning() {
    const nowMs = Date.now();
    if (nowMs - this._lastVentWarnMs < 1100) return;
    this._lastVentWarnMs = nowMs;

    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(148, now + 0.16);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playVentErupt() {
    const nowMs = Date.now();
    if (nowMs - this._lastVentEruptMs < 850) return;
    this._lastVentEruptMs = nowMs;

    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.26);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playVictoryChord() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const freqs = [392.0, 493.88, 587.33, 783.99];
    freqs.forEach((f, idx) => {
      const now = ctx.currentTime + idx * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.78);
    });
  }

  playLevelComplete() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const freqs = [329.63, 440.0, 523.25, 659.25];
    freqs.forEach((f, idx) => {
      const now = ctx.currentTime + idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.65);
    });
  }

  playVictoryFanfare() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const freqs = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    freqs.forEach((f, idx) => {
      const now = ctx.currentTime + idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.1);
    });
  }

  playDamage() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.28);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  playDefeat() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const freqs = [261.63, 220.0, 174.61, 130.81];
    freqs.forEach((f, idx) => {
      const now = ctx.currentTime + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.48);
    });
  }
}
