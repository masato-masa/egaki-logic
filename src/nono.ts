// ノノグラムの核。盤の状態は Int8Array（0 = 不明、1 = ぬる、-1 = ぬらない）。
// 画面と audit が同じ関数を使う。

export type Cells = Int8Array;
export interface Clues {
  rows: number[][];
  cols: number[][];
}

/** 0/1 の列から数字を作る（ぬるマスが無ければ [0]）。 */
export function clueOf(line: ArrayLike<number>): number[] {
  const out: number[] = [];
  let run = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === 1) run++;
    else if (run) {
      out.push(run);
      run = 0;
    }
  }
  if (run) out.push(run);
  return out.length ? out : [0];
}

export function cluesOfBitmap(bits: Uint8Array, w: number, h: number): Clues {
  const rows: number[][] = [];
  const cols: number[][] = [];
  for (let y = 0; y < h; y++) rows.push(clueOf(bits.subarray(y * w, y * w + w)));
  for (let x = 0; x < w; x++) {
    const col = new Uint8Array(h);
    for (let y = 0; y < h; y++) col[y] = bits[y * w + x]!;
    cols.push(clueOf(col));
  }
  return { rows, cols };
}

const norm = (c: number[]): number[] => (c.length === 1 && c[0] === 0 ? [] : c);

/**
 * 1 本の線を解く。条件に合うすべての置き方の共通部分を返す。
 * 矛盾なら null。
 */
export function solveLine(clueIn: number[], line: ArrayLike<number>): Int8Array | null {
  const clue = norm(clueIn);
  const n = line.length;
  const canFill = new Uint8Array(n);
  const canEmpty = new Uint8Array(n);
  const cur = new Int8Array(n);
  // suffix[k] = k 番目以降のブロックに必要な最小の長さ
  const need: number[] = new Array(clue.length + 1).fill(0);
  for (let k = clue.length - 1; k >= 0; k--) need[k] = clue[k]! + (k < clue.length - 1 ? 1 : 0) + need[k + 1]!;
  let found = false;
  const rec = (pos: number, k: number): void => {
    if (k === clue.length) {
      // 残りはすべて空
      for (let i = pos; i < n; i++) if (line[i] === 1) return;
      for (let i = pos; i < n; i++) cur[i] = -1;
      found = true;
      for (let i = 0; i < n; i++) (cur[i] === 1 ? canFill : canEmpty)[i] = 1;
      return;
    }
    const len = clue[k]!;
    const last = n - need[k]!;
    for (let s = pos; s <= last; s++) {
      // pos..s-1 は空
      let ok = true;
      for (let i = pos; i < s; i++) {
        if (line[i] === 1) {
          ok = false;
          break;
        }
        cur[i] = -1;
      }
      if (!ok) break; // s を進めても pos..s-1 に塗りが残るので、これ以降も不可
      for (let i = s; i < s + len; i++) if (line[i] === -1) ok = false;
      if (!ok) continue;
      if (s + len < n && line[s + len] === 1) continue;
      for (let i = s; i < s + len; i++) cur[i] = 1;
      let next = s + len;
      if (k < clue.length - 1) {
        cur[next] = -1;
        next++;
      } else if (next < n) {
        // 最後のブロックの直後は rec の終端で埋める
      }
      rec(next, k + 1);
    }
  };
  rec(0, 0);
  if (!found) return null;
  const out = new Int8Array(n);
  for (let i = 0; i < n; i++) out[i] = canFill[i] && !canEmpty[i] ? 1 : !canFill[i] && canEmpty[i] ? -1 : 0;
  return out;
}

export interface LogicResult {
  grid: Cells;
  solved: boolean;
  contradiction: boolean;
  /** 全行・全列を 1 巡する回数（最後の「変化なし」の巡は数えない） */
  rounds: number;
  /** 線を解いた回数のうち、新しく決まるマスがあった回数 */
  steps: number;
}

/** ライン解法の反復だけで解く（推測しない）。start を渡すと、その状態から始める。 */
export function logicSolve(c: Clues, w: number, h: number, start?: Cells): LogicResult {
  const grid = start ? Int8Array.from(start) : new Int8Array(w * h);
  let rounds = 0;
  let steps = 0;
  const row = new Int8Array(w);
  const col = new Int8Array(h);
  for (;;) {
    let changed = false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) row[x] = grid[y * w + x]!;
      const r = solveLine(c.rows[y]!, row);
      if (!r) return { grid, solved: false, contradiction: true, rounds, steps };
      let any = false;
      for (let x = 0; x < w; x++)
        if (r[x] !== 0 && grid[y * w + x] === 0) {
          grid[y * w + x] = r[x]!;
          any = true;
        }
      if (any) {
        changed = true;
        steps++;
      }
    }
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) col[y] = grid[y * w + x]!;
      const r = solveLine(c.cols[x]!, col);
      if (!r) return { grid, solved: false, contradiction: true, rounds, steps };
      let any = false;
      for (let y = 0; y < h; y++)
        if (r[y] !== 0 && grid[y * w + x] === 0) {
          grid[y * w + x] = r[y]!;
          any = true;
        }
      if (any) {
        changed = true;
        steps++;
      }
    }
    if (!changed) break;
    rounds++;
  }
  let solved = true;
  for (let i = 0; i < grid.length; i++) if (grid[i] === 0) solved = false;
  return { grid, solved, contradiction: false, rounds, steps };
}

/** 方式 A: ライン解法 + 分岐探索で解の個数を数える（limit で打ち切り）。 */
export function countA(c: Clues, w: number, h: number, limit = 2): number {
  let count = 0;
  const rec = (start: Cells): void => {
    if (count >= limit) return;
    const r = logicSolve(c, w, h, start);
    if (r.contradiction) return;
    const i = r.grid.indexOf(0);
    if (i < 0) {
      count++;
      return;
    }
    for (const v of [1, -1]) {
      const g = Int8Array.from(r.grid);
      g[i] = v;
      rec(g);
    }
  };
  rec(new Int8Array(w * h));
  return count;
}

/**
 * 方式 B: 行ごとの全候補を列の進み具合で絞りながら数える。方式 A とは別の実装
 * （ライン解法を使わない）。node 上限を超えたら -1。
 */
export function countB(c: Clues, w: number, h: number, limit = 2, maxNodes = 20_000_000): number {
  const placements: number[][][] = []; // 行 → 候補 → 0/1 の並び
  for (let y = 0; y < h; y++) {
    const clue = norm(c.rows[y]!);
    const list: number[][] = [];
    const cur = new Array<number>(w).fill(0);
    const rec = (pos: number, k: number): void => {
      if (k === clue.length) {
        list.push(cur.slice());
        return;
      }
      const len = clue[k]!;
      let rest = 0;
      for (let j = k + 1; j < clue.length; j++) rest += clue[j]! + 1;
      for (let s = pos; s + len + rest <= w; s++) {
        for (let i = s; i < s + len; i++) cur[i] = 1;
        rec(s + len + 1, k + 1);
        for (let i = s; i < s + len; i++) cur[i] = 0;
      }
    };
    rec(0, 0);
    placements.push(list);
  }
  const colClue = c.cols.map(norm);
  // 列ごとの状態: 完了したブロック数 k、いま伸びている長さ run
  const ks = new Int32Array(w);
  const runs = new Int32Array(w);
  let count = 0;
  let nodes = 0;
  let aborted = false;
  const rec = (y: number): void => {
    if (aborted || count >= limit) return;
    if (y === h) {
      for (let x = 0; x < w; x++) {
        const cc = colClue[x]!;
        const done = runs[x]! > 0 ? ks[x]! + 1 : ks[x]!;
        if (done !== cc.length) return;
        if (runs[x]! > 0 && runs[x] !== cc[ks[x]!]) return;
      }
      count++;
      return;
    }
    const remain = h - y - 1;
    for (const p of placements[y]!) {
      if (++nodes > maxNodes) {
        aborted = true;
        return;
      }
      const saveK = ks.slice();
      const saveR = runs.slice();
      let ok = true;
      for (let x = 0; x < w && ok; x++) {
        const cc = colClue[x]!;
        if (p[x] === 1) {
          const k = ks[x]!;
          if (k >= cc.length) ok = false;
          else {
            runs[x]!++;
            if (runs[x]! > cc[k]!) ok = false;
          }
        } else if (runs[x]! > 0) {
          if (runs[x] !== cc[ks[x]!]) ok = false;
          else {
            ks[x]!++;
            runs[x] = 0;
          }
        }
        if (ok) {
          // 残りの行数で、残りのブロックが入るか
          let need = 0;
          const k = ks[x]!;
          const inRun = runs[x]! > 0;
          for (let j = inRun ? k + 1 : k; j < cc.length; j++) need += cc[j]! + 1;
          if (inRun) need += cc[k]! - runs[x]!;
          else if (need > 0) need -= 1;
          if (need > remain) ok = false;
        }
      }
      if (ok) rec(y + 1);
      ks.set(saveK);
      runs.set(saveR);
      if (aborted || count >= limit) return;
    }
  };
  rec(0);
  return aborted ? -1 : count;
}

export type Why = 'zero' | 'full' | 'done' | 'overlap' | 'edge';
export interface HintStep {
  index: number;
  value: 1 | -1;
  axis: 'row' | 'col';
  line: number;
  why: Why;
}

/** いまの状態から、論理だけで決まる 1 マスを探す。 */
export function findHint(c: Clues, w: number, h: number, state: Cells): HintStep | null {
  const tryLine = (axis: 'row' | 'col', i: number): HintStep | null => {
    const n = axis === 'row' ? w : h;
    const clue = axis === 'row' ? c.rows[i]! : c.cols[i]!;
    const line = new Int8Array(n);
    for (let j = 0; j < n; j++) line[j] = state[axis === 'row' ? i * w + j : j * w + i]!;
    const r = solveLine(clue, line);
    if (!r) return null;
    for (let j = 0; j < n; j++) {
      if (line[j] === 0 && r[j] !== 0) {
        const cl = norm(clue);
        const sum = cl.reduce((a, b) => a + b, 0);
        const filled = line.reduce((a, b) => a + (b === 1 ? 1 : 0), 0);
        const min = sum + Math.max(0, cl.length - 1);
        let why: Why;
        if (cl.length === 0) why = 'zero';
        else if (filled === sum) why = 'done';
        else if (min === n) why = 'full';
        else if (filled === 0 && r[j] === 1) why = 'overlap';
        else why = 'edge';
        return { index: axis === 'row' ? i * w + j : j * w + i, value: r[j] as 1 | -1, axis, line: i, why };
      }
    }
    return null;
  };
  // 数字の合計が大きい線から（理由が分かりやすい）
  const order: ['row' | 'col', number][] = [];
  for (let y = 0; y < h; y++) order.push(['row', y]);
  for (let x = 0; x < w; x++) order.push(['col', x]);
  for (const [a, i] of order) {
    const r = tryLine(a, i);
    if (r) return r;
  }
  return null;
}
