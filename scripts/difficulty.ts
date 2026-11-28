// 難度の測り方（gen-levels と audit が使う）。
//   depth  … 全部の線を「いっせいに」解く巡の数（Jacobi 方式）。順番に依らず、考えの連鎖の深さを表す
//   kinds  … 解くのに使う手筋の種類。1 マスが決まるたびに「いちばん易しい理由」で数える
//     zero  0 の線             full  ぴったり入る線        box  数字が大きくて必ず重なる所
//     done  数字ぶん塗れた線の残りは ×                    fill ぬったマスから決まる
//     space ×のマスから決まる   both ぬりと×の両方を合わせて決まる
import { type Clues, type Cells, solveLine } from '../src/nono.ts';

export type Kind = 'zero' | 'full' | 'box' | 'done' | 'fill' | 'space' | 'both';
export const KINDS: Kind[] = ['zero', 'full', 'box', 'done', 'fill', 'space', 'both'];
export interface Difficulty {
  solved: boolean;
  depth: number;
  steps: number;
  count: Record<Kind, number>;
  /** 2 回以上使った手筋の数 */
  kinds: number;
}

const norm = (c: number[]): number[] => (c.length === 1 && c[0] === 0 ? [] : c);

function classify(clueIn: number[], line: Int8Array, j: number, v: number): Kind {
  const clue = norm(clueIn);
  const n = line.length;
  if (!clue.length) return 'zero';
  const sum = clue.reduce((a, b) => a + b, 0);
  if (sum + clue.length - 1 === n) return 'full';
  const e = solveLine(clue, new Int8Array(n));
  if (e && e[j] === v) return 'box';
  let filled = 0;
  for (let i = 0; i < n; i++) if (line[i] === 1) filled++;
  if (filled === sum) return 'done';
  const onlyFill = Int8Array.from(line, (x) => (x === 1 ? 1 : 0));
  const f = solveLine(clue, onlyFill);
  if (f && f[j] === v) return 'fill';
  const onlyX = Int8Array.from(line, (x) => (x === -1 ? -1 : 0));
  const s = solveLine(clue, onlyX);
  if (s && s[j] === v) return 'space';
  return 'both';
}

export function measure(c: Clues, w: number, h: number): Difficulty {
  const grid = new Int8Array(w * h);
  const count = Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<Kind, number>;
  let depth = 0;
  let steps = 0;
  for (;;) {
    const snap = Int8Array.from(grid);
    const next = Int8Array.from(grid);
    let changed = false;
    const lines: { axis: 'r' | 'c'; k: number }[] = [];
    for (let y = 0; y < h; y++) lines.push({ axis: 'r', k: y });
    for (let x = 0; x < w; x++) lines.push({ axis: 'c', k: x });
    for (const { axis, k } of lines) {
      const len = axis === 'r' ? w : h;
      const line = new Int8Array(len);
      for (let j = 0; j < len; j++) line[j] = snap[axis === 'r' ? k * w + j : j * w + k]!;
      const clue = axis === 'r' ? c.rows[k]! : c.cols[k]!;
      const r = solveLine(clue, line);
      if (!r) return { solved: false, depth, steps, count, kinds: 0 };
      for (let j = 0; j < len; j++) {
        if (line[j] === 0 && r[j] !== 0) {
          const i = axis === 'r' ? k * w + j : j * w + k;
          count[classify(clue, line, j, r[j]!)]++;
          steps++;
          if (next[i] === 0) {
            next[i] = r[j]!;
            changed = true;
          }
        }
      }
    }
    if (!changed) break;
    grid.set(next);
    depth++;
  }
  const solved = grid.every((v) => v !== 0);
  const kinds = KINDS.filter((k) => count[k] >= 2).length;
  return { solved, depth, steps, count, kinds };
}
