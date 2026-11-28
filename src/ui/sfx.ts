// 効果音は WebAudio で合成する（音声ファイルを持たない）。URL に ?mute を付けると鳴らさない。
import { settings } from './storage.ts';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const forceMute = typeof location !== 'undefined' && new URLSearchParams(location.search).has('mute');
let on = !forceMute && settings.sfx();

export const isOn = (): boolean => on;
export function setOn(v: boolean): void {
  on = v && !forceMute;
  settings.setSfx(v);
}

function audio(): AudioContext | null {
  if (!on) return null;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 20;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

const last: Record<string, number> = {};
const gate = (k: string, ms: number): boolean => {
  const n = performance.now();
  if (n - (last[k] ?? -1e9) < ms) return false;
  last[k] = n;
  return true;
};

function tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slideTo?: number, lp = 0): void {
  const c = audio();
  if (!c || !master) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  if (lp) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    o.connect(f).connect(g);
  } else o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}

const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
const buzz = (ms: number): void => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* 無視 */
  }
};

export const sfx = {
  /** ぬった。ドラッグで続けるほど音が上がる（n = この動きの何マス目か） */
  paint(n: number): void {
    if (!gate('paint', 25)) return;
    const f = PENTA[Math.min(n, PENTA.length - 1)]!;
    tone(f, 0.09, 'triangle', 0.09, 0, 0, 3200);
    tone(f * 2, 0.05, 'sine', 0.02);
    if (n === 0) buzz(6);
  },
  /** ×をつけた */
  mark(): void {
    if (!gate('mark', 25)) return;
    tone(310, 0.06, 'square', 0.04, 0, 0, 1400);
    buzz(5);
  },
  /** けした */
  erase(): void {
    if (!gate('erase', 25)) return;
    tone(380, 0.07, 'sine', 0.06, 0, 240, 1600);
  },
  /** 1 本の行・列がそろった */
  line(): void {
    if (!gate('line', 90)) return;
    tone(1046.5, 0.14, 'sine', 0.06, 0, 0, 4000);
    tone(1568, 0.18, 'sine', 0.04, 0.07, 0, 4000);
    buzz(14);
  },
  undo(): void {
    if (gate('undo', 60)) tone(420, 0.08, 'sine', 0.07, 0, 300);
  },
  hint(): void {
    tone(880, 0.12, 'sine', 0.08, 0, 0, 3000);
    tone(1318.5, 0.2, 'sine', 0.07, 0.1, 0, 3000);
    buzz(10);
  },
  /** まちがいを見せた */
  wrong(): void {
    tone(190, 0.16, 'triangle', 0.09, 0, 140, 800);
    buzz(24);
  },
  clear(): void {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      tone(f, 0.34, 'triangle', 0.1, i * 0.09, 0, 3400);
      tone(f * 2, 0.2, 'sine', 0.03, i * 0.09 + 0.02);
    });
    tone(1568, 0.7, 'sine', 0.05, 0.5);
    buzz(60);
  },
};
