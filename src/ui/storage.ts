import { ALL_LEVELS } from '../levels.ts';

// v2（2026-11-29）: 絵の入れ替えと並べ替え（難度順）で面の番号が変わったため、キーを改めた。
// v1 の「クリア済み」は、絵の名前で v2 の面に引き継ぐ（途中経過の盤は番号に紐づくので捨てる）。
const KEY = 'egakilogic:v2';
const SAVE = 'egakilogic:save2:';
const KEY_V1 = 'egakilogic:v1';
const SAVE_V1 = 'egakilogic:save:';
const V1_NAMES = [
  ['おにぎり', 'ソフトクリーム', 'ハート', 'りんご', 'ほし'],
  ['かさ', 'ねこ', 'ひよこ', 'ふうせん', 'いちご'],
  ['すいか', 'くま', 'くるま', 'てんとうむし', 'きのこ'],
  ['ハンマー', 'ちょうちょ', 'かめ', 'ぺんぎん', 'ケーキ'],
  ['ヨット', 'いぬ', 'ぞう', 'にんじん', 'ぶた'],
  ['さかな', 'ハンバーガー', 'おうち', 'ロケット', 'パンダ'],
  ['たこ', 'とけい', 'ゆきだるま', 'ひまわり', 'ふくろう'],
  ['トラック', 'くじら', 'ライオン', 'ねこ(すわり)', 'うさぎ'],
];
type Rec = { clear: 1; hintless: boolean };

/** 保存できない環境（プライベートモードなど）でも落ちないように、メモリへ逃がす。 */
const mem = new Map<string, string>();
const kv = {
  get(k: string): string | null {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return mem.get(k) ?? null;
    }
  },
  set(k: string, v: string): void {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      mem.set(k, v);
    }
  },
  del(k: string): void {
    try {
      window.localStorage.removeItem(k);
    } catch {
      mem.delete(k);
    }
  },
};

export class Progress {
  private data: Record<string, Rec> = {};
  constructor() {
    try {
      const raw = kv.get(KEY);
      const p = raw ? (JSON.parse(raw) as Record<string, Rec>) : {};
      if (p && typeof p === 'object') this.data = p;
    } catch {
      this.data = {};
    }
    this.migrateV1();
  }
  private migrateV1(): void {
    try {
      const raw = kv.get(KEY_V1);
      if (!raw) return;
      const old = JSON.parse(raw) as Record<string, Rec>;
      for (const [oldId, rec] of Object.entries(old)) {
        const [w, k] = oldId.split('-').map(Number);
        const name = V1_NAMES[(w ?? 0) - 1]?.[(k ?? 0) - 1];
        const lv = name ? ALL_LEVELS.find((l) => l.name === name) : undefined;
        if (lv && !this.data[lv.id]) this.data[lv.id] = { clear: 1, hintless: !!rec?.hintless };
      }
      this.save();
      kv.del(KEY_V1);
      for (let w = 1; w <= 8; w++) for (let k = 1; k <= 5; k++) kv.del(`${SAVE_V1}${w}-${k}`);
    } catch {
      /* 壊れた古いデータは無視 */
    }
  }
  private save(): void {
    kv.set(KEY, JSON.stringify(this.data));
  }
  isCleared(id: string): boolean {
    return !!this.data[id];
  }
  hintless(id: string): boolean {
    return !!this.data[id]?.hintless;
  }
  isUnlocked(id: string): boolean {
    const i = ALL_LEVELS.findIndex((l) => l.id === id);
    if (i < 0) return false;
    return i === 0 || this.isCleared(ALL_LEVELS[i - 1]!.id);
  }
  record(id: string, hintless: boolean): void {
    const p = this.data[id];
    this.data[id] = { clear: 1, hintless: hintless || !!p?.hintless };
    this.save();
    kv.del(SAVE + id);
  }
  total(): number {
    return ALL_LEVELS.reduce((n, l) => n + (this.isCleared(l.id) ? 1 : 0), 0);
  }
  firstUncleared(): string {
    return (ALL_LEVELS.find((l) => !this.isCleared(l.id)) ?? ALL_LEVELS[ALL_LEVELS.length - 1]!).id;
  }
  /** 途中経過（盤の状態を 0/1/2 の文字列で） */
  loadBoard(id: string, n: number): Int8Array | null {
    const s = kv.get(SAVE + id);
    if (!s || s.length !== n) return null;
    const g = new Int8Array(n);
    for (let i = 0; i < n; i++) g[i] = s[i] === '1' ? 1 : s[i] === '2' ? -1 : 0;
    return g;
  }
  saveBoard(id: string, g: Int8Array): void {
    let s = '';
    let any = false;
    for (const v of g) {
      s += v === 1 ? '1' : v === -1 ? '2' : '0';
      if (v) any = true;
    }
    if (any) kv.set(SAVE + id, s);
    else kv.del(SAVE + id);
  }
  unlockAll(): void {
    for (const l of ALL_LEVELS) if (!this.isCleared(l.id)) this.record(l.id, false);
  }
  clear(): void {
    this.data = {};
    kv.del(KEY);
    for (const l of ALL_LEVELS) kv.del(SAVE + l.id);
  }
}

export const settings = {
  sfx(): boolean {
    return kv.get('egakilogic:sfx') !== '0';
  },
  setSfx(v: boolean): void {
    kv.set('egakilogic:sfx', v ? '1' : '0');
  },
  mistakes(): boolean {
    return kv.get('egakilogic:mistakes') === '1';
  },
  setMistakes(v: boolean): void {
    kv.set('egakilogic:mistakes', v ? '1' : '0');
  },
};
