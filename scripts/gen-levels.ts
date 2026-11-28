// 絵（scripts/art.ts）から src/levels.json を作る。
//   npm run levels
// 各絵が「論理だけで解ける（= 唯一解）」でなければ、1〜2 マスだけ変えて整える。
// さらに、ワールドが進むほど「考えの連鎖が深い」面になるよう、絵の縁の 3 マス以内を変えて
// 目標の深さ（scripts/difficulty.ts の depth）に寄せる。変えたマスは edited に残す。
import { writeFileSync } from 'node:fs';
import { ARTS, type Art } from './art.ts';
import { cluesOfBitmap, countA, countB, logicSolve } from '../src/nono.ts';
import { KINDS, measure } from './difficulty.ts';

const SIZES = [5, 6, 7, 8, 9, 10, 11, 12, 13];
const COUNTS = [5, 5, 5, 5, 5, 5, 5, 5, 3];
const WORLD_NAMES = ['はじめの いっぽ', 'ちいさな なかま', 'まいにちの もの', 'いきものの もり', 'のはらと うみ', 'まちの ひとこま', 'ふしぎな せかい', 'おおきな えほん', 'ひろい ぼうけん'];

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


/** 目標の深さ。ワールドが進むほど、同じワールドの中でも後ろの面ほど深い。 */
const targetDepth = (wi: number, k: number): number => 2 + Math.round(0.7 * wi + 0.35 * k);

interface Cand {
  idx: number[];
  depth: number;
  cost: number; // 痛みの合計（小さいほど絵を崩さない）
}

const depthOf = (p: Parsed): number => {
  const m = measure(cluesOfBitmap(p.bits, p.w, p.h), p.w, p.h);
  return m.solved ? m.depth : -1;
};

/** 左右対称に近い絵か（対称な絵は、片側だけの変更が目立つ） */
function symmetric(p: Parsed): boolean {
  let same = 0;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.bits[y * p.w + x] === p.bits[y * p.w + (p.w - 1 - x)]) same++;
  return same / (p.w * p.h) >= 0.9;
}

/** 縁の 3 マス以内の変更で、唯一解（論理可解）のまま届く深さの一覧を作る。 */
function candidates(p: Parsed, fixed: boolean): Cand[] {
  const n = p.w * p.h;
  const out: Cand[] = [];
  const base = depthOf(p);
  if (base >= 0) out.push({ idx: [], depth: base, cost: 0 });
  if (fixed && base >= 0) return out;
  const sym = symmetric(p);
  const tryFlip = (idx: number[], cost0: number): void => {
    let cost = cost0;
    if (sym) {
      // 対称な絵は、左右の相棒ごと変えるときだけ許す（片側だけ崩すと目立つ）
      const set = new Set(idx);
      for (const i of idx) {
        const m = ((i / p.w) | 0) * p.w + (p.w - 1 - (i % p.w));
        if (m !== i && !set.has(m)) cost += 3;
      }
    }
    const q = { ...p, bits: p.bits.slice(), col: p.col.slice() };
    for (const i of idx) flip(q, i);
    const d = depthOf(q);
    if (d >= 0) out.push({ idx, depth: d, cost });
  };
  const pool = [];
  for (let i = 0; i < n; i++) if (pain(p, i) <= 2) pool.push(i);
  for (const i of pool) tryFlip([i], pain(p, i));
  for (let a = 0; a < pool.length; a++)
    for (let b = a + 1; b < pool.length; b++) tryFlip([pool[a]!, pool[b]!], pain(p, pool[a]!) + pain(p, pool[b]!));
  // 3 マスは、大きい盤（8 以上）だけ。痛みが 0〜1 のマスに限る
  const soft = p.w >= 8 ? pool.filter((i) => pain(p, i) <= 1).slice(0, 22) : [];
  for (let a = 0; a < soft.length; a++)
    for (let b = a + 1; b < soft.length; b++)
      for (let c = b + 1; c < soft.length; c++) tryFlip([soft[a]!, soft[b]!, soft[c]!], pain(p, soft[a]!) + pain(p, soft[b]!) + pain(p, soft[c]!));
  return out;
}

const score = (c: Cand, target: number): number => Math.abs(c.depth - target) * 10 + c.idx.length * 4 + c.cost;

function permutations(n: number): number[][] {
  const res: number[][] = [];
  const rec = (cur: number[], rest: number[]): void => {
    if (!rest.length) return void res.push(cur);
    for (let i = 0; i < rest.length; i++) rec([...cur, rest[i]!], rest.filter((_, j) => j !== i));
  };
  rec([], Array.from({ length: n }, (_, i) => i));
  return res;
}

const out: unknown[] = [];
let artIdx = 0;
for (let wi = 0; wi < COUNTS.length; wi++) {
  const cnt = COUNTS[wi]!;
  const parsed: Parsed[] = [];
  const names: string[] = [];
  const pals: string[][] = [];
  for (let k = 0; k < cnt; k++, artIdx++) {
    const a = ARTS[artIdx];
    if (!a) throw new Error(`絵が足りない: ${artIdx}`);
    parsed.push(parse(a));
    names.push(a.name);
    pals.push(a.pal);
  }
  // 絵ごとに候補を作り、「どの絵をどの順に置くか」を目標との差が最小になるように決める
  const cands = parsed.map((p, k) => {
    const fixed = !!ARTS[artIdx - cnt + k]!.fixed || p.w <= 5;
    let c = candidates(p, fixed);
    if (!c.length) {
      const r = repair(p);
      if (!r) throw new Error('整えられない');
      c = candidates(p, fixed);
    }
    return c;
  });
  let best: { perm: number[]; pick: Cand[]; total: number } | null = null;
  for (const perm of permutations(cnt)) {
    let total = 0;
    const pick: Cand[] = [];
    for (let k = 0; k < cnt; k++) {
      const t = targetDepth(wi, k);
      let bc: Cand | null = null;
      for (const c of cands[perm[k]!]!) if (!bc || score(c, t) < score(bc, t)) bc = c;
      total += score(bc!, t);
      pick.push(bc!);
    }
    if (!best || total < best.total) best = { perm, pick, total };
  }
  const levels: unknown[] = [];
  for (let k = 0; k < cnt; k++) {
    const ai = best!.perm[k]!;
    const p = parsed[ai]!;
    for (const i of best!.pick[k]!.idx) flip(p, i);
    const c = cluesOfBitmap(p.bits, p.w, p.h);
    const lr = logicSolve(c, p.w, p.h);
    const na = countA(c, p.w, p.h);
    const nb = countB(c, p.w, p.h);
    if (!lr.solved || na !== 1 || nb !== 1) throw new Error(`${names[ai]}: 検算が合わない（logic ${lr.solved} A ${na} B ${nb}）`);
    const m = measure(c, p.w, p.h);
    const rows: string[] = [];
    for (let y = 0; y < p.h; y++) {
      let s = '';
      for (let x = 0; x < p.w; x++) s += p.col[y * p.w + x] ? String(p.col[y * p.w + x]) : '.';
      rows.push(s);
    }
    const edited = best!.pick[k]!.idx;
    console.log(
      `${wi + 1}-${k + 1} ${names[ai]} ${p.w}x${p.h} 深さ=${m.depth}（目標 ${targetDepth(wi, k)}） 手筋=${m.kinds} ${KINDS.map((x) => `${x}${m.count[x]}`).join(' ')}${edited.length ? ` 整え${edited.map((i) => `(${i % p.w},${(i / p.w) | 0})`).join('')}` : ''}`,
    );
    levels.push({ id: `${wi + 1}-${k + 1}`, name: names[ai], w: p.w, h: p.h, pal: pals[ai], rows, rounds: lr.rounds, steps: lr.steps, depth: m.depth, kinds: m.kinds, edited });
  }
  // ワールドの中は、深さ・手数の順（やさしい順）に並べて番号を振り直す
  (levels as { depth: number; steps: number; id: string }[]).sort((a, b) => a.depth - b.depth || a.steps - b.steps);
  (levels as { id: string }[]).forEach((l, k) => (l.id = `${wi + 1}-${k + 1}`));
  out.push({ name: WORLD_NAMES[wi], size: SIZES[wi], levels });
}
if (ARTS.length !== 43) throw new Error(`絵の数が ${ARTS.length}`);
writeFileSync(new URL('../src/levels.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log('levels.json を書きました');
