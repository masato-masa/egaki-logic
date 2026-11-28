import data from './levels.json';
import { type Clues, cluesOfBitmap } from './nono.ts';

export interface LevelDef {
  id: string;
  name: string;
  w: number;
  h: number;
  pal: string[];
  rows: string[];
  rounds: number;
  steps: number;
  /** 考えの連鎖の深さ（scripts/difficulty.ts） */
  depth: number;
  /** 使う手筋の種類の数 */
  kinds: number;
}
export interface WorldDef {
  id: string;
  name: string;
  size: number;
  levels: LevelDef[];
}

export const WORLDS: WorldDef[] = data.map((w, i) => ({ id: `W${i + 1}`, name: w.name, size: w.size, levels: w.levels as LevelDef[] }));
export const ALL_LEVELS: LevelDef[] = WORLDS.flatMap((w) => w.levels);
export const getLevel = (id: string): LevelDef | undefined => ALL_LEVELS.find((l) => l.id === id);
export const nextLevelId = (id: string): string | null => {
  const i = ALL_LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < ALL_LEVELS.length ? ALL_LEVELS[i + 1]!.id : null;
};

export interface Puzzle {
  w: number;
  h: number;
  /** 解（1 = ぬる） */
  sol: Uint8Array;
  /** 色番号（0 = ぬらない、1〜4） */
  col: Uint8Array;
  clues: Clues;
}
export function puzzleOf(l: LevelDef): Puzzle {
  const sol = new Uint8Array(l.w * l.h);
  const col = new Uint8Array(l.w * l.h);
  l.rows.forEach((r, y) => {
    for (let x = 0; x < l.w; x++) {
      const ch = r[x]!;
      if (ch !== '.') {
        sol[y * l.w + x] = 1;
        col[y * l.w + x] = Number(ch);
      }
    }
  });
  return { w: l.w, h: l.h, sol, col, clues: cluesOfBitmap(sol, l.w, l.h) };
}
