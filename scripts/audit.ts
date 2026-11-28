// 全面の再検証（npm test）:
//   ・論理だけで解ける（ライン解法の反復で完全に解ける。推測なし）
//   ・解がちょうど 1 つ（方式 A: ライン解法 + 分岐探索 / 方式 B: 行の候補 + 列の進み具合 の二重確認）
//   ・数字から解いた結果が絵と一致
//   ・ヒントだけで最後まで進める（各ヒントが正しい値）
//   ・面の重複・盤の大きさ・パレット・数字の長さ
import data from '../src/levels.json' with { type: 'json' };
import { cluesOfBitmap, countA, countB, findHint, logicSolve } from '../src/nono.ts';

// 対照実験: 解が 2 つある盤（市松）を「2 つ」と数え、論理では解けないと判定できること
{
  const c = { rows: [[1], [1]], cols: [[1], [1]] };
  const bad = countA(c, 2, 2, 5) !== 2 || countB(c, 2, 2, 5) !== 2 || logicSolve(c, 2, 2).solved;
  if (bad) {
    console.log('NG 対照実験（解が 2 つの盤を見分けられない）');
    process.exit(1);
  }
}

const ALL = data.flatMap((w) => w.levels);
let ng = 0;
const seen = new Set<string>();
const names = new Set<string>();
const t0 = Date.now();
const stat = { logic: 0, uniqA: 0, uniqB: 0, hint: 0, match: 0 };
let maxRounds = 0;
let maxHints = 0;
for (const l of ALL) {
  const problems: string[] = [];
  const { w, h } = l;
  const bits = new Uint8Array(w * h);
  l.rows.forEach((r, y) => {
    if (r.length !== w) problems.push('幅が不揃い');
    for (let x = 0; x < w; x++) {
      const ch = r[x]!;
      if (ch !== '.') {
        if (!(Number(ch) >= 1 && Number(ch) <= l.pal.length)) problems.push('色番号');
        bits[y * w + x] = 1;
      }
    }
  });
  if (l.rows.length !== h) problems.push('高さが不揃い');
  if (w > 12 || h > 12) problems.push('盤が大きすぎる');
  if (l.pal.length > 4 || l.pal.length < 2) problems.push('パレットは 2〜4 色');
  const c = cluesOfBitmap(bits, w, h);
  if (Math.max(...c.rows.map((r) => r.length), ...c.cols.map((r) => r.length)) > 6) problems.push('数字が 7 個以上並ぶ線がある');
  const r = logicSolve(c, w, h);
  if (r.solved) stat.logic++;
  else problems.push('論理だけでは解けない');
  maxRounds = Math.max(maxRounds, r.rounds);
  if (r.solved && r.grid.some((v, i) => (v === 1 ? 1 : 0) !== bits[i])) problems.push('解が絵と違う');
  else if (r.solved) stat.match++;
  const a = countA(c, w, h);
  const b = countB(c, w, h);
  if (a === 1) stat.uniqA++;
  else problems.push(`方式 A の解の数 ${a}`);
  if (b === 1) stat.uniqB++;
  else problems.push(`方式 B の解の数 ${b}（-1 は打ち切り）`);
  // ヒント完走
  const st = new Int8Array(w * h);
  let hints = 0;
  let ok = true;
  for (;;) {
    const s = findHint(c, w, h, st);
    if (!s) break;
    if ((s.value === 1 ? 1 : 0) !== bits[s.index]) ok = false;
    st[s.index] = s.value;
    hints++;
    if (hints > w * h) break;
  }
  const done = st.every((v, i) => v !== 0 && (v === 1 ? 1 : 0) === bits[i]);
  if (ok && done) stat.hint++;
  else problems.push('ヒントで完走できない');
  maxHints = Math.max(maxHints, hints);
  const k = l.rows.join('/');
  if (seen.has(k)) problems.push('重複');
  seen.add(k);
  if (names.has(l.name)) problems.push('名前の重複');
  names.add(l.name);
  if (problems.length) {
    ng++;
    console.log(`NG ${l.id} ${l.name}: ${problems.join(' / ')}`);
  }
}
const n = ALL.length;
console.log(
  `${n} 面  論理可解 ${stat.logic}/${n}  解の数=1（方式A）${stat.uniqA}/${n}  解の数=1（方式B）${stat.uniqB}/${n}  絵と一致 ${stat.match}/${n}  ヒント完走 ${stat.hint}/${n}` +
    `  最大ラウンド ${maxRounds}  最大ヒント数 ${maxHints}  NG ${ng}（${Date.now() - t0}ms）`,
);
process.exit(ng ? 1 : 0);
