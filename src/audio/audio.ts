import { midiToHz, TRACKS, type TrackId } from './tracks';

// Everything is synthesized with Web Audio: no sound files. Browsers only allow audio after a
// user gesture, so the context is created lazily by unlock() on the first tap or key press.

export type Sfx =
  | 'click'
  | 'encounter'
  | 'hit'
  | 'crit'
  | 'hurt'
  | 'heal'
  | 'win'
  | 'lose'
  | 'levelup'
  | 'coin'
  | 'pearl'
  | 'revive'
  | 'boss';

interface Voice {
  type: OscillatorType | 'noise';
  /** Start / end frequency in Hz (ignored for noise). */
  from: number;
  to?: number;
  at?: number;
  dur: number;
  vol: number;
}

const n = midiToHz;
const arp = (notes: number[], step: number, dur: number, vol: number, type: OscillatorType = 'square'): Voice[] =>
  notes.map((m, i) => ({ type, from: n(m), at: i * step, dur, vol }));

const SFX: Record<Sfx, Voice[]> = {
  click: [{ type: 'sine', from: 900, to: 1200, dur: 0.04, vol: 0.25 }],
  encounter: arp([72, 76, 79, 84], 0.05, 0.08, 0.25),
  hit: [
    { type: 'noise', from: 0, dur: 0.06, vol: 0.25 },
    { type: 'square', from: 320, to: 110, dur: 0.08, vol: 0.2 },
  ],
  crit: [
    { type: 'noise', from: 0, dur: 0.12, vol: 0.35 },
    { type: 'sawtooth', from: 700, to: 120, dur: 0.16, vol: 0.25 },
    { type: 'square', from: 1400, to: 900, at: 0.02, dur: 0.06, vol: 0.12 },
  ],
  hurt: [
    { type: 'noise', from: 0, dur: 0.05, vol: 0.18 },
    { type: 'triangle', from: 220, to: 90, dur: 0.1, vol: 0.3 },
  ],
  heal: [{ type: 'sine', from: 520, to: 1040, dur: 0.12, vol: 0.2 }],
  win: arp([72, 76, 79, 84, 88], 0.08, 0.16, 0.25, 'triangle'),
  lose: arp([67, 64, 60, 55], 0.14, 0.22, 0.25, 'triangle'),
  levelup: arp([72, 79, 84, 91, 96], 0.05, 0.1, 0.2, 'square'),
  coin: arp([83, 88], 0.06, 0.12, 0.18, 'square'),
  pearl: [...arp([84, 88, 91, 96, 100, 103], 0.06, 0.3, 0.16, 'sine'), ...arp([96, 103], 0.4, 0.5, 0.1, 'triangle')],
  revive: arp([60, 67, 72, 79, 84], 0.04, 0.12, 0.2, 'triangle'),
  boss: [
    { type: 'sawtooth', from: 110, to: 55, dur: 0.6, vol: 0.25 },
    { type: 'noise', from: 0, dur: 0.3, vol: 0.12 },
  ],
};

const SFX_VOL = 0.5;
const MUSIC_VOL = 0.09;
const LOOKAHEAD = 0.12;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  private sfxOn = true;
  private musicOn = true;
  private track: { id: TrackId; transpose: number } | null = null;
  private step = 0;
  private nextTime = 0;
  private timer: number | null = null;

  /** Call from any user gesture. Safe to call repeatedly. */
  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      const master = this.ctx.createGain();
      master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus.connect(master);
      this.musicBus.connect(master);
      this.applyVolumes();
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.5, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      if (this.track) this.startScheduler();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setEnabled(sfx: boolean, music: boolean): void {
    this.sfxOn = sfx;
    this.musicOn = music;
    this.applyVolumes();
  }

  /** Pause everything while the page is hidden (phones keep tabs alive in the background). */
  setSuspended(hidden: boolean): void {
    if (!this.ctx) return;
    if (hidden) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  sfx(name: Sfx): void {
    if (!this.ctx || !this.sfxOn) return;
    const t0 = this.ctx.currentTime + 0.005;
    for (const v of SFX[name]) this.voice(v, t0, this.sfxBus);
  }

  /** Switches the looping music. Same track + key keeps playing without restarting. */
  music(id: TrackId | null, transpose = 0): void {
    if (this.track?.id === id && this.track.transpose === transpose) return;
    this.track = id ? { id, transpose } : null;
    this.step = 0;
    if (!this.ctx) return;
    this.nextTime = this.ctx.currentTime + 0.05;
    if (id) this.startScheduler();
    else this.stopScheduler();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfxBus.gain.setTargetAtTime(this.sfxOn ? SFX_VOL : 0, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.musicOn ? MUSIC_VOL : 0, t, 0.05);
  }

  private voice(v: Voice, t0: number, bus: GainNode): void {
    const ctx = this.ctx!;
    const start = t0 + (v.at ?? 0);
    const end = start + v.dur;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(v.vol, start + Math.min(0.01, v.dur / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    gain.connect(bus);
    let src: AudioScheduledSourceNode;
    if (v.type === 'noise') {
      const b = ctx.createBufferSource();
      b.buffer = this.noise;
      src = b;
    } else {
      const o = ctx.createOscillator();
      o.type = v.type;
      o.frequency.setValueAtTime(v.from, start);
      if (v.to) o.frequency.exponentialRampToValueAtTime(v.to, end);
      src = o;
    }
    src.connect(gain);
    src.start(start);
    src.stop(end + 0.02);
    src.onended = () => gain.disconnect();
  }

  private startScheduler(): void {
    if (this.timer !== null || !this.ctx) return;
    this.nextTime = Math.max(this.nextTime, this.ctx.currentTime + 0.05);
    this.timer = window.setInterval(() => this.schedule(), 30);
  }

  private stopScheduler(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || !this.track) return;
    const tr = TRACKS[this.track.id];
    const stepDur = 60 / tr.tempo / 2;
    // after a long suspend, don't try to catch up on missed notes
    if (this.nextTime < ctx.currentTime - 0.5) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
      const i = this.step % tr.melody.length;
      const m = tr.melody[i];
      const b = tr.bass[i % tr.bass.length];
      const root = tr.root + this.track.transpose;
      if (m !== null) this.voice({ type: tr.lead, from: n(root + m), dur: stepDur * 0.9, vol: 0.5 }, this.nextTime, this.musicBus);
      if (b !== null) this.voice({ type: 'triangle', from: n(root - 24 + b), dur: stepDur * 0.95, vol: 0.8 }, this.nextTime, this.musicBus);
      this.nextTime += stepDur;
      this.step++;
    }
  }
}

export const audio = new AudioEngine();

/** Short vibration on phones that support it (respects the sound-effects switch). */
export function buzz(pattern: number | number[]): void {
  if (!audioSettings.sfx) return;
  // Chrome logs an error if vibrate() runs before the user has interacted with the page
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // unsupported
  }
}

export const audioSettings = { sfx: true, music: true };

export function applyAudioSettings(sfx: boolean, music: boolean): void {
  audioSettings.sfx = sfx;
  audioSettings.music = music;
  audio.setEnabled(sfx, music);
}
