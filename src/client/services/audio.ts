import { ROOM_TRACKS } from '../../shared/constants/index';
import type { RoomTrackId } from '../../shared/constants/index';

type AudioState = {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  trackId: RoomTrackId;
  volume: number;
};

let audioCtx: AudioContext | null = null;
let musicTimer: number | null = null;
let musicGain: GainNode | null = null;
let stepIndex = 0;

const state: AudioState = {
  sfxEnabled: true,
  musicEnabled: false,
  trackId: 'midnight_lofi',
  volume: 0.45,
};

const listeners = new Set<(s: AudioState) => void>();

const emit = () => {
  const snapshot = { ...state };
  listeners.forEach((cb) => cb(snapshot));
};

export const subscribeAudioState = (cb: (s: AudioState) => void): (() => void) => {
  listeners.add(cb);
  cb({ ...state });
  return () => {
    listeners.delete(cb);
  };
};

export const getAudioState = (): AudioState => ({ ...state });

const ensureCtx = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext;
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
};

const tone = (
  freq: number,
  duration: number,
  options?: {
    type?: OscillatorType;
    gain?: number;
    delay?: number;
    slideTo?: number;
  }
) => {
  if (!state.sfxEnabled) return;
  const ctx = ensureCtx();
  if (!ctx) return;
  const now = ctx.currentTime + (options?.delay ?? 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = options?.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, now);
  if (options?.slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, options.slideTo), now + duration);
  }
  const peak = options?.gain ?? 0.08;
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(peak, now + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
};

export const sfx = {
  click: () => tone(520, 0.055, { type: 'triangle', gain: 0.045, slideTo: 680 }),
  send: () => {
    tone(420, 0.09, { type: 'sine', gain: 0.06, slideTo: 760 });
    tone(660, 0.11, { type: 'triangle', gain: 0.035, delay: 0.045 });
  },
  receive: () => {
    tone(587.33, 0.12, { type: 'sine', gain: 0.05 });
    tone(880, 0.18, { type: 'sine', gain: 0.035, delay: 0.055 });
  },
  react: () => tone(640, 0.07, { type: 'sine', gain: 0.06, slideTo: 980 }),
  vote: () => {
    tone(392, 0.08, { type: 'triangle', gain: 0.07, slideTo: 523.25 });
    tone(659.25, 0.14, { type: 'sine', gain: 0.05, delay: 0.06 });
  },
  correct: () => {
    tone(523.25, 0.14, { type: 'triangle', gain: 0.08 });
    tone(659.25, 0.16, { type: 'triangle', gain: 0.08, delay: 0.08 });
    tone(783.99, 0.18, { type: 'triangle', gain: 0.08, delay: 0.16 });
    tone(1046.5, 0.32, { type: 'sine', gain: 0.09, delay: 0.24 });
  },
  wrong: () => {
    tone(240, 0.16, { type: 'sawtooth', gain: 0.04, slideTo: 185 });
    tone(185, 0.24, { type: 'triangle', gain: 0.05, delay: 0.12, slideTo: 130 });
  },
  join: () => {
    tone(440, 0.13, { type: 'sine', gain: 0.05 });
    tone(554.37, 0.15, { type: 'sine', gain: 0.05, delay: 0.08 });
    tone(659.25, 0.22, { type: 'sine', gain: 0.055, delay: 0.16 });
  },
  fanfare: () => {
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((n, i) => {
      tone(n, 0.26, { type: 'triangle', gain: 0.065, delay: i * 0.07 });
    });
  },
};

type TrackDef = {
  stepMs: number;
  chords: number[][];
  melody: Array<number | null>;
  wave: OscillatorType;
  filterHz: number;
  hasKick: boolean;
  hasHat: boolean;
  hasRain?: boolean;
};

const TRACK_DEFS: Record<RoomTrackId, TrackDef> = {
  midnight_lofi: {
    stepMs: 480,
    chords: [
      [174.61, 220.0, 261.63, 329.63],
      [164.81, 196.0, 246.94, 293.66],
      [146.83, 174.61, 220.0, 261.63],
      [130.81, 164.81, 196.0, 246.94],
    ],
    melody: [523.25, null, 659.25, 587.33, 523.25, null, 440.0, null, 493.88, null, 587.33, 523.25, 392.0, null, null, null],
    wave: 'triangle',
    filterHz: 760,
    hasKick: true,
    hasHat: true,
  },
  neon_synth: {
    stepMs: 295,
    chords: [
      [110.0, 164.81, 220.0, 261.63],
      [87.31, 130.81, 174.61, 220.0],
      [130.81, 196.0, 261.63, 329.63],
      [98.0, 146.83, 196.0, 246.94],
    ],
    melody: [440, 523.25, 659.25, 523.25, 349.23, 440, 523.25, 440, 523.25, 659.25, 783.99, 659.25, 392, 493.88, 587.33, 493.88],
    wave: 'sawtooth',
    filterHz: 1150,
    hasKick: true,
    hasHat: true,
  },
  rainy_study: {
    stepMs: 560,
    chords: [
      [146.83, 174.61, 220.0, 261.63],
      [130.81, 164.81, 196.0, 246.94],
      [116.54, 146.83, 174.61, 220.0],
      [130.81, 164.81, 196.0, 261.63],
    ],
    melody: [587.33, null, null, 523.25, 440, null, 392, null, 349.23, null, 440, null, 523.25, null, null, null],
    wave: 'sine',
    filterHz: 620,
    hasKick: false,
    hasHat: false,
    hasRain: true,
  },
  sunset_house: {
    stepMs: 260,
    chords: [
      [196.0, 246.94, 293.66, 369.99],
      [164.81, 196.0, 246.94, 329.63],
      [130.81, 164.81, 196.0, 246.94],
      [146.83, 185.0, 220.0, 293.66],
    ],
    melody: [739.99, null, 659.25, null, 587.33, null, 493.88, null, 659.25, null, 587.33, null, 493.88, 587.33, null, null],
    wave: 'triangle',
    filterHz: 980,
    hasKick: true,
    hasHat: true,
  },
  space_ambient: {
    stepMs: 680,
    chords: [
      [130.81, 196.0, 261.63, 392.0],
      [110.0, 164.81, 246.94, 329.63],
      [146.83, 220.0, 293.66, 440.0],
      [98.0, 146.83, 196.0, 293.66],
    ],
    melody: [783.99, null, null, null, 659.25, null, null, null, 587.33, null, null, null, 523.25, null, null, null],
    wave: 'sine',
    filterHz: 540,
    hasKick: false,
    hasHat: false,
  },
};

const scheduleStep = () => {
  if (!state.musicEnabled) return;
  const ctx = ensureCtx();
  if (!ctx || !musicGain) return;

  const def = TRACK_DEFS[state.trackId];
  const now = ctx.currentTime;
  const barStep = stepIndex % 16;

  if (barStep % 4 === 0) {
    const chord = def.chords[Math.floor(barStep / 4) % def.chords.length] ?? def.chords[0]!;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(def.filterHz, now);
    filter.connect(musicGain);

    chord.forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = def.wave;
      osc.frequency.setValueAtTime(freq, now);
      const dur = (def.stepMs * 4) / 1000;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(def.wave === 'sawtooth' ? 0.025 : 0.055, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    });
  }

  if (def.hasKick && barStep % 4 === 0) {
    const kick = ctx.createOscillator();
    const kg = ctx.createGain();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(120, now);
    kick.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    kg.gain.setValueAtTime(0.14, now);
    kg.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    kick.connect(kg);
    kg.connect(musicGain);
    kick.start(now);
    kick.stop(now + 0.22);
  }

  if (def.hasHat && barStep % 2 === 1) {
    const len = Math.floor(ctx.sampleRate * 0.04);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(4800, now);
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.025, now);
    hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    src.connect(hp);
    hp.connect(hg);
    hg.connect(musicGain);
    src.start(now);
  }

  if (def.hasRain && barStep % 2 === 0) {
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.015, now);
    src.connect(lp);
    lp.connect(rg);
    rg.connect(musicGain);
    src.start(now);
  }

  const note = def.melody[barStep];
  if (note) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(note, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.035, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    osc.connect(g);
    g.connect(musicGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  stepIndex += 1;
};

const restartTimer = () => {
  if (musicTimer !== null) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
  if (!state.musicEnabled) return;
  const ctx = ensureCtx();
  if (!ctx) return;
  if (!musicGain) {
    musicGain = ctx.createGain();
    musicGain.gain.setValueAtTime(state.volume, ctx.currentTime);
    musicGain.connect(ctx.destination);
  } else {
    musicGain.gain.setValueAtTime(state.volume, ctx.currentTime);
  }
  scheduleStep();
  musicTimer = window.setInterval(scheduleStep, TRACK_DEFS[state.trackId].stepMs);
};

export const toggleSfx = (): boolean => {
  state.sfxEnabled = !state.sfxEnabled;
  if (state.sfxEnabled) sfx.click();
  emit();
  return state.sfxEnabled;
};

export const toggleMusic = (): boolean => {
  state.musicEnabled = !state.musicEnabled;
  restartTimer();
  emit();
  return state.musicEnabled;
};

export const stopMusic = (): void => {
  if (!state.musicEnabled) return;
  state.musicEnabled = false;
  restartTimer();
  emit();
};

export const setTrack = (trackId: RoomTrackId, autoPlay = true): void => {
  state.trackId = trackId;
  stepIndex = 0;
  if (autoPlay) state.musicEnabled = true;
  restartTimer();
  emit();
};

export const nextTrack = (): void => {
  const idx = ROOM_TRACKS.findIndex((t) => t.id === state.trackId);
  const next = ROOM_TRACKS[(idx + 1) % ROOM_TRACKS.length] ?? ROOM_TRACKS[0];
  setTrack(next.id, true);
};

export const prevTrack = (): void => {
  const idx = ROOM_TRACKS.findIndex((t) => t.id === state.trackId);
  const prev = ROOM_TRACKS[(idx - 1 + ROOM_TRACKS.length) % ROOM_TRACKS.length] ?? ROOM_TRACKS[0];
  setTrack(prev.id, true);
};

export const setMusicVolume = (vol: number): void => {
  state.volume = Math.max(0, Math.min(1, vol));
  if (musicGain && audioCtx) {
    musicGain.gain.setValueAtTime(state.volume, audioCtx.currentTime);
  }
  emit();
};
