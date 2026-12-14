import type { AudioClass } from '../config/weapons';

interface Voice {
  stop: () => void;
  end: number;
}

/**
 * Web Audio synth: one context, master compressor, spatial panners, 24-voice cap with stealing.
 * Every sound is generated procedurally.
 */
export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private noiseBuf!: AudioBuffer;
  private voices: Voice[] = [];
  private hrtf = true;
  volume = 0.8;
  sfxVolume = 0.9;

  ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.sfxVolume;
    this.sfx.connect(this.master);
    this.master.connect(comp);
    comp.connect(ctx.destination);
    const len = ctx.sampleRate;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    try {
      this.hrtf = !window.matchMedia('(pointer: coarse)').matches;
    } catch {
      this.hrtf = true;
    }
  }

  setVolumes(master: number, sfx: number): void {
    this.volume = master;
    this.sfxVolume = sfx;
    if (this.ctx) {
      this.master.gain.value = master;
      this.sfx.gain.value = sfx;
    }
  }

  setListener(x: number, y: number, z: number, yaw: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const l = ctx.listener;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    if (l.positionX) {
      l.positionX.value = x;
      l.positionY.value = y;
      l.positionZ.value = z;
      l.forwardX.value = fx;
      l.forwardY.value = 0;
      l.forwardZ.value = fz;
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else {
      l.setPosition(x, y, z);
      l.setOrientation(fx, 0, fz, 0, 1, 0);
    }
  }

  close(): void {
    for (const v of this.voices) v.stop();
    this.voices = [];
  }

  /**
   * Output node for a sound: spatial if a position is given. With `range`, the sound uses a
   * linear falloff that reaches silence exactly at `range` metres (used for footsteps).
   */
  private out(pos: [number, number, number] | null, gain: number, dur: number, range = 0): GainNode | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    const now = ctx.currentTime;
    this.voices = this.voices.filter((v) => v.end > now);
    if (this.voices.length >= 24) {
      const v = this.voices.shift();
      v?.stop();
    }
    const g = ctx.createGain();
    g.gain.value = gain;
    if (pos) {
      const p = ctx.createPanner();
      p.panningModel = this.hrtf ? 'HRTF' : 'equalpower';
      if (range > 0) {
        p.distanceModel = 'linear';
        p.refDistance = 2;
        p.maxDistance = range;
        p.rolloffFactor = 1;
      } else {
        p.distanceModel = 'inverse';
        p.refDistance = 3;
        p.maxDistance = 120;
        p.rolloffFactor = 1.1;
      }
      if (p.positionX) {
        p.positionX.value = pos[0];
        p.positionY.value = pos[1];
        p.positionZ.value = pos[2];
      } else p.setPosition(pos[0], pos[1], pos[2]);
      g.connect(p);
      p.connect(this.sfx);
    } else g.connect(this.sfx);
    this.voices.push({ stop: () => g.disconnect(), end: now + dur + 0.1 });
    return g;
  }

  private noise(dest: AudioNode, t: number, dur: number, type: BiquadFilterType, freq: number, q: number, gain: number, freqEnd?: number): void {
    const ctx = this.ctx as AudioContext;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private tone(dest: AudioNode, t: number, dur: number, type: OscillatorType, f0: number, f1: number, gain: number): void {
    const ctx = this.ctx as AudioContext;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  gunshot(cls: AudioClass, pos: [number, number, number] | null): void {
    const g = this.out(pos, pos ? 1 : 0.55, 0.6);
    if (!g) return;
    const t = (this.ctx as AudioContext).currentTime;
    switch (cls) {
      case 'suppressed':
        this.noise(g, t, 0.09, 'bandpass', 2400, 1.2, 0.8);
        this.tone(g, t, 0.06, 'sine', 300, 120, 0.5);
        break;
      case 'shotgun':
        this.noise(g, t, 0.35, 'lowpass', 3000, 0.7, 1.2, 300);
        this.tone(g, t, 0.18, 'sine', 120, 40, 1);
        break;
      case 'sniper':
        this.noise(g, t, 0.6, 'lowpass', 5000, 0.8, 1.3, 200);
        this.tone(g, t, 0.3, 'sine', 90, 30, 1.2);
        break;
      case 'heavyPistol':
        this.noise(g, t, 0.25, 'bandpass', 1500, 0.9, 1.1);
        this.tone(g, t, 0.15, 'sine', 160, 50, 0.9);
        break;
      case 'smg':
        this.noise(g, t, 0.09, 'bandpass', 2200, 1, 0.9);
        this.tone(g, t, 0.07, 'square', 220, 90, 0.25);
        break;
      case 'rifle':
        this.noise(g, t, 0.2, 'bandpass', 1700, 0.8, 1.1, 600);
        this.tone(g, t, 0.12, 'sine', 140, 45, 0.9);
        break;
      case 'melee':
        this.noise(g, t, 0.15, 'highpass', 2500, 0.7, 0.5, 6000);
        break;
      default:
        this.noise(g, t, 0.13, 'bandpass', 2000, 1, 0.9);
        this.tone(g, t, 0.08, 'sine', 200, 80, 0.6);
    }
  }

  /** Running footstep; spatial steps fade to silence at `range` metres. */
  footstep(pos: [number, number, number] | null, metal: boolean, range = 30): void {
    const g = this.out(pos, pos ? 1.1 : 0.25, 0.15, range);
    if (!g) return;
    const t = (this.ctx as AudioContext).currentTime;
    this.noise(g, t, 0.07, 'bandpass', metal ? 2600 : 700, metal ? 3 : 1.2, 0.8);
    if (metal) this.tone(g, t, 0.08, 'triangle', 900, 700, 0.12);
  }

  impact(pos: [number, number, number]): void {
    const g = this.out(pos, 0.35, 0.1);
    if (!g) return;
    this.noise(g, (this.ctx as AudioContext).currentTime, 0.05, 'highpass', 3000, 0.8, 0.6);
  }

  /**
   * Hit confirmation. Headshot: a bright, ringing two-partial "tink" with a hard transient.
   * Body: a short, muffled padded thud. A kill adds a rising confirm chirp.
   */
  hit(head: boolean, kill: boolean): void {
    const g = this.out(null, 0.55, 0.45);
    if (!g) return;
    const t = (this.ctx as AudioContext).currentTime;
    if (head) {
      this.noise(g, t, 0.025, 'highpass', 6000, 0.7, 0.7);
      this.tone(g, t, 0.22, 'sine', 2730, 2650, 0.42);
      this.tone(g, t, 0.16, 'sine', 4120, 4010, 0.18);
      this.tone(g, t + 0.004, 0.09, 'triangle', 1365, 1300, 0.2);
    } else {
      this.noise(g, t, 0.06, 'lowpass', 900, 0.9, 0.7, 300);
      this.tone(g, t, 0.07, 'sine', 210, 120, 0.45);
    }
    if (kill) this.tone(g, t + 0.05, 0.22, 'triangle', head ? 1180 : 880, head ? 1770 : 1320, 0.3);
  }

  hurt(): void {
    const g = this.out(null, 0.5, 0.2);
    if (!g) return;
    const t = (this.ctx as AudioContext).currentTime;
    this.noise(g, t, 0.12, 'lowpass', 600, 1, 0.8);
    this.tone(g, t, 0.12, 'sine', 120, 60, 0.6);
  }

  beep(freq: number, pos: [number, number, number] | null, dur = 0.08, gain = 0.4): void {
    const g = this.out(pos, gain, dur);
    if (!g) return;
    this.tone(g, (this.ctx as AudioContext).currentTime, dur, 'square', freq, freq, 0.5);
  }

  reload(empty: boolean): void {
    const g = this.out(null, 0.4, 1);
    if (!g) return;
    const t = (this.ctx as AudioContext).currentTime;
    this.noise(g, t + 0.15, 0.05, 'bandpass', 1800, 4, 0.7);
    this.noise(g, t + 0.55, 0.06, 'bandpass', 1200, 4, 0.8);
    if (empty) this.noise(g, t + 0.9, 0.05, 'bandpass', 2400, 5, 0.7);
  }

  equip(): void {
    const g = this.out(null, 0.3, 0.2);
    if (!g) return;
    this.noise(g, (this.ctx as AudioContext).currentTime, 0.08, 'bandpass', 2800, 3, 0.6);
  }

  dry(): void {
    const g = this.out(null, 0.3, 0.1);
    if (!g) return;
    this.tone(g, (this.ctx as AudioContext).currentTime, 0.03, 'square', 1500, 1200, 0.3);
  }

  door(pos: [number, number, number]): void {
    const g = this.out(pos, 1, 1.4);
    if (!g) return;
    const t = (this.ctx as AudioContext).currentTime;
    this.noise(g, t, 1.2, 'lowpass', 180, 2, 1);
    this.tone(g, t, 1.2, 'sawtooth', 55, 40, 0.25);
  }

  explosion(pos: [number, number, number]): void {
    const g = this.out(pos, 2.2, 2.5);
    if (!g) return;
    const t = (this.ctx as AudioContext).currentTime;
    this.noise(g, t, 2.2, 'lowpass', 1200, 0.7, 1.5, 60);
    this.tone(g, t, 1.6, 'sine', 70, 25, 1.5);
  }

  ui(kind: 'click' | 'buy' | 'deny' | 'round' | 'win' | 'lose'): void {
    const g = this.out(null, 0.35, 0.9);
    if (!g) return;
    const t = (this.ctx as AudioContext).currentTime;
    if (kind === 'click') this.tone(g, t, 0.05, 'triangle', 1200, 900, 0.3);
    else if (kind === 'buy') {
      this.tone(g, t, 0.08, 'triangle', 900, 900, 0.3);
      this.tone(g, t + 0.07, 0.1, 'triangle', 1350, 1350, 0.3);
    } else if (kind === 'deny') this.tone(g, t, 0.15, 'square', 180, 150, 0.2);
    else if (kind === 'round') this.tone(g, t, 0.4, 'sine', 440, 660, 0.3);
    else {
      const notes = kind === 'win' ? [523, 659, 784] : [392, 330, 262];
      notes.forEach((f, i) => this.tone(g, t + i * 0.12, 0.3, 'triangle', f, f, 0.3));
    }
  }

  /**
   * Kill sting that escalates with kills this round (1..5): each kill raises the root by a
   * whole tone and adds one more note to a rising arpeggio; the fifth resolves on a chord.
   */
  kill(count: number, headshot = false): void {
    const n = Math.max(1, Math.min(5, count));
    const g = this.out(null, 0.42, 0.25 + n * 0.07 + 0.5);
    if (!g) return;
    const t = (this.ctx as AudioContext).currentTime + 0.06;
    const root = 392 * Math.pow(2, ((n - 1) * 2) / 12);
    const steps = [0, 4, 7, 12, 16];
    for (let i = 0; i < n; i++) {
      const f = root * Math.pow(2, steps[i] / 12);
      this.tone(g, t + i * 0.055, 0.16, 'triangle', f, f, 0.26);
    }
    const top = root * Math.pow(2, steps[n - 1] / 12);
    this.tone(g, t + n * 0.055, 0.32 + n * 0.04, 'sine', top * 2, top * 2, 0.16);
    if (n === 5) for (const st of [0, 7, 12]) this.tone(g, t + 0.34, 0.6, 'sawtooth', root * Math.pow(2, st / 12), root * Math.pow(2, st / 12), 0.05);
    if (headshot) this.noise(g, t, 0.05, 'bandpass', 5200, 3, 0.35);
  }
}

export const audio = new AudioEngine();
