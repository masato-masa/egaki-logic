// 絵（scripts/art.ts）から src/levels.json を作る。
//   npm run levels
// 各絵が「論理だけで解ける（= 唯一解）」でなければ、1〜2 マスだけ変えて整える。
// 変えたマスは edited に残す（絵が崩れすぎていないか目で見るため）。
import { writeFileSync } from 'node:fs';
import { ARTS, type Art } from './art.ts';
import { cluesOfBitmap, countA, countB, logicSolve } from '../src/nono.ts';

const SIZES = [5, 6, 7, 8, 9, 10, 11, 12];
const WORLD_NAMES = ['はじめの いっぽ', 'ちいさな なかま', 'まいにちの もの', 'いきものの もり', 'のはらと うみ', 'まちの ひとこま', 'ふしぎな せかい', 'おおきな えほん'];

interface Parsed {
  w: number;
  h: number;
  bits: Uint8Array;
  col: Uint8Array; // 0 = なし、1〜4 = パレット
}
function parse(a: Art): Parsed {
  const h = a.rows.length;
  const w = a.rows[0]!.length;
  const bits = new Uint8Array(w * h);
  const col = new Uint8Array(w * h);
  a.rows.forEach((r, y) => {
    if (r.length !== w) throw new Error(`${a.name}: 行 ${y} の幅が違う（${r.length} と ${w}）`);
    for (let x = 0; x < w; x++) {
      const ch = r[x]!;
      if (ch !== '.') {
        const n = Number(ch);
        if (!(n >= 1 && n <= a.pal.length)) throw new Error(`${a.name}: 色番号 ${ch} がパレットに無い`);
        bits[y * w + x] = 1;
        col[y * w + x] = n;
      }
    }
  });
  return { w, h, bits, col };
}

const solvable = (p: Parsed): boolean => {
  const c = cluesOfBitmap(p.bits, p.w, p.h);
  return logicSolve(c, p.w, p.h).solved;
};

function neighbors(p: Parsed, i: number): number[] {
  const x = i % p.w;
  const y = (i / p.w) | 0;
  const out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < p.w - 1) out.push(i + 1);
  if (y > 0) out.push(i - p.w);
  if (y < p.h - 1) out.push(i + p.w);
  return out;
}

/** 反転の「痛み」。埋める → 周りが塗られているほど軽い、消す → 周りが少ないほど軽い。 */
function pain(p: Parsed, i: number): number {
  const nf = neighbors(p, i).filter((j) => p.bits[j]).length;
  return p.bits[i] ? nf : 4 - nf;
}

function flip(p: Parsed, i: number): void {
  if (p.bits[i]) {
    p.bits[i] = 0;
    p.col[i] = 0;
  } else {
    const cnt = new Map<number, number>();
    for (const j of neighbors(p, i)) if (p.col[j]) cnt.set(p.col[j]!, (cnt.get(p.col[j]!) ?? 0) + 1);
    let best = 1;
    let bc = -1;
    for (const [k, v] of cnt) if (v > bc) ((best = k), (bc = v));
    p.bits[i] = 1;
    p.col[i] = best;
  }
}

function repair(p: Parsed): number[] | null {
  const n = p.w * p.h;
  const cands: { idx: number[]; cost: number }[] = [];
  for (let i = 0; i < n; i++) {
    const q = { ...p, bits: p.bits.slice(), col: p.col.slice() };
    const cost = pain(p, i);
    flip(q, i);
    if (solvable(q)) cands.push({ idx: [i], cost });
  }
  if (!cands.length) {
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const q = { ...p, bits: p.bits.slice(), col: p.col.slice() };
        const cost = pain(p, i) + pain(p, j);
        flip(q, i);
        flip(q, j);
        if (solvable(q)) cands.push({ idx: [i, j], cost });
      }
  }
  if (!cands.length) return null;
  cands.sort((a, b) => a.cost - b.cost || a.idx[0]! - b.idx[0]!);
  const pick = cands[0]!.idx;
  for (const i of pick) flip(p, i);
  return pick;
}

const out: unknown[] = [];
let idx = 0;
for (let wi = 0; wi < 8; wi++) {
  const levels: unknown[] = [];
  for (let k = 0; k < 5; k++, idx++) {
    const a = ARTS[idx];
    if (!a) throw new Error(`絵が足りない: ${idx}`);
    const p = parse(a);
    let edited: number[] = [];
    if (!solvable(p)) {
      const r = repair(p);
      if (!r) throw new Error(`${a.name}: 整えられない`);
      edited = r;
    }
    const c = cluesOfBitmap(p.bits, p.w, p.h);
    const lr = logicSolve(c, p.w, p.h);
    const na = countA(c, p.w, p.h);
    const nb = countB(c, p.w, p.h);
    if (!lr.solved || na !== 1 || nb !== 1) throw new Error(`${a.name}: 検算が合わない（logic ${lr.solved} A ${na} B ${nb}）`);
    const rows: string[] = [];
    for (let y = 0; y < p.h; y++) {
      let s = '';
      for (let x = 0; x < p.w; x++) s += p.col[y * p.w + x] ? String(p.col[y * p.w + x]) : '.';
      rows.push(s);
    }
    console.log(`${wi + 1}-${k + 1} ${a.name} ${p.w}x${p.h} rounds=${lr.rounds} steps=${lr.steps}${edited.length ? ` 整え${edited.map((i) => `(${i % p.w},${(i / p.w) | 0})`).join('')}` : ''}`);
    levels.push({ id: `${wi + 1}-${k + 1}`, name: a.name, w: p.w, h: p.h, pal: a.pal, rows, rounds: lr.rounds, steps: lr.steps, edited });
  }
  // ワールドの中は、ライン解法の手数（steps）が少ない順 = やさしい順に並べて番号を振り直す
  (levels as { steps: number; id: string }[]).sort((a, b) => a.steps - b.steps);
  (levels as { id: string }[]).forEach((l, k) => (l.id = `${wi + 1}-${k + 1}`));
  out.push({ name: WORLD_NAMES[wi], size: SIZES[wi], levels });
}
if (ARTS.length !== 40) throw new Error(`絵の数が ${ARTS.length}`);
writeFileSync(new URL('../src/levels.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log('levels.json を書きました');
