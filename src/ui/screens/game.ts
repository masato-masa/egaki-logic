import { getLevel, nextLevelId, puzzleOf, ALL_LEVELS } from '../../levels.ts';
import { clueOf, findHint, type Cells, type Why } from '../../nono.ts';
import { iconBack, iconGear, iconHelp, iconHint, iconReset, iconUndo } from '../icons.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { picSvg } from '../pic.ts';
import { sfx } from '../sfx.ts';
import { settings } from '../storage.ts';
import type { Deps } from '../types.ts';

const MOVE_PX = 7; // これ以上動いたらドラッグ。それまではタップ（長押しの候補）
const HOLD_MS = 420;

type Change = { i: number; before: number; after: number };

const iconFill = (): string =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor"/></svg>';
const iconX = (): string =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18"/></svg>';

const sameClue = (a: number[], b: number[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

function reasonText(axis: 'row' | 'col', line: number, why: Why, value: 1 | -1): string {
  const label = axis === 'row' ? `上から ${line + 1} 行め` : `左から ${line + 1} 列め`;
  const act = value === 1 ? 'ぬる' : '×';
  switch (why) {
    case 'zero':
      return `${label}は 0 なので、ぜんぶ ×`;
    case 'done':
      return `${label}は 数字ぶん ぬれたので、ここは ×`;
    case 'full':
      return `${label}は ぴったり入るので、ここは ${act}`;
    case 'overlap':
      return `${label}は 数字が大きいので、ここは かならず ぬる`;
    default:
      return `${label}の 数字と まわりから、ここは ${act}と きまる`;
  }
}

export function renderGame(root: HTMLElement, levelId: string, deps: Deps): () => void {
  const def = getLevel(levelId);
  if (!def) {
    deps.go({ screen: 'home' });
    return () => {};
  }
  const level = def;
  const pz = puzzleOf(level);
  const { w, h, sol, clues } = pz;
  const n = w * h;
  const total = sol.reduce((a, b) => a + b, 0);
  const next = nextLevelId(level.id);

  const state: Cells = deps.store.loadBoard(level.id, n) ?? new Int8Array(n);
  const history: Change[][] = [];
  let tool: 1 | -1 = 1;
  let cleared = false;
  let disposed = false;
  let usedHint = false;
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };

  // ---- DOM ----
  const rowClues = clues.rows
    .map((c, y) => `<div class="rc" data-r="${y}">${c.map((v) => `<span>${v}</span>`).join('')}</div>`)
    .join('');
  const colClues = clues.cols
    .map((c, x) => `<div class="cc" data-c="${x}">${c.map((v) => `<span>${v}</span>`).join('')}</div>`)
    .join('');
  let cells = '';
  for (let i = 0; i < n; i++) {
    const x = i % w;
    const y = (i / w) | 0;
    const g = `${(x + 1) % 5 === 0 && x < w - 1 ? ' gr' : ''}${(y + 1) % 5 === 0 && y < h - 1 ? ' gb' : ''}`;
    cells += `<div class="c${g}" data-i="${i}"></div>`;
  }

  root.innerHTML = `
    <div class="app app-game game-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${iconBack()}</button></div>
          <h1 class="title">${level.id}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊びかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar">
          <span class="stat"><span class="stat-label">ぬった</span><span class="stat-num got">0</span><span class="stat-label">/ ${total}</span></span>
          <span class="stat"><span class="stat-label">${w}×${h}</span></span>
        </div>
      </header>
      <div class="board-wrap">
        <div class="nono" style="--cols:${w};--rows:${h}">
          <div class="corner"></div>
          <div class="col-clues">${colClues}</div>
          <div class="row-clues">${rowClues}</div>
          <div class="field">${cells}</div>
          <div class="toast" hidden></div>
        </div>
      </div>
      <footer class="footer">
        <button class="tool undo-btn" type="button" aria-label="もどす" disabled>${iconUndo()}</button>
        <button class="tool retry-btn" type="button" aria-label="やりなおし">${iconReset()}</button>
        <button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button>
        <button class="tool mode-btn" type="button" aria-label="ぬる と × の きりかえ" aria-pressed="false">${iconFill()}</button>
      </footer>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card">
          <p class="message-title">できた!</p>
          <div class="message-pic"></div>
          <p class="message-name"></p>
          <p class="message-sub"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">つぎへ</button>
            <button class="sheet-btn quiet select-btn" type="button">ずかんへ</button>
          </div>
        </div>
      </div>
    </div>`;

  const q = <T extends HTMLElement>(sel: string): T => root.querySelector<T>(sel)!;
  const wrap = q('.board-wrap');
  const nono = q('.nono');
  const field = q('.field');
  const toastEl = q('.toast');
  const gotEl = q('.got');
  const undoBtn = q<HTMLButtonElement>('.undo-btn');
  const modeBtn = q<HTMLButtonElement>('.mode-btn');
  const msg = q('.game-message');
  const cellEls = Array.from(field.querySelectorAll<HTMLElement>('.c'));
  const rcEls = Array.from(root.querySelectorAll<HTMLElement>('.rc'));
  const ccEls = Array.from(root.querySelectorAll<HTMLElement>('.cc'));
  if (!next) q('.next-btn').setAttribute('hidden', '');

  // ---- 寸法（盤を画面いっぱいに。数字は 12px 未満にしない） ----
  function layout(): void {
    const aw = wrap.clientWidth;
    const ah = wrap.clientHeight;
    const calc = (nf: number): { cell: number; rcw: number; cch: number } => {
      const charW = nf * 0.6;
      let rcw = 0;
      for (const c of clues.rows) rcw = Math.max(rcw, c.reduce((s, v) => s + String(v).length * charW + 4, 0));
      let cn = 0;
      for (const c of clues.cols) cn = Math.max(cn, c.length);
      const cch = cn * (nf + 3) + 4;
      const cell = Math.floor(Math.min((aw - rcw - 8) / w, (ah - cch - 8) / h));
      return { cell, rcw: Math.ceil(rcw) + 6, cch };
    };
    let nf = 13;
    let g = calc(nf);
    nf = g.cell >= 32 ? 16 : g.cell >= 27 ? 15 : g.cell >= 23 ? 14 : g.cell >= 20 ? 13 : 12;
    g = calc(nf);
    const cell = Math.max(14, Math.min(52, g.cell));
    nono.style.setProperty('--cell', `${cell}px`);
    nono.style.setProperty('--nf', `${nf}px`);
    nono.style.setProperty('--rcw', `${g.rcw}px`);
    nono.style.setProperty('--cch', `${g.cch}px`);
  }
  layout();
  const ro = new ResizeObserver(layout);
  ro.observe(wrap);

  // ---- 表示の同期 ----
  const lineOf = (axis: 'row' | 'col', k: number): Int8Array => {
    const len = axis === 'row' ? w : h;
    const out = new Int8Array(len);
    for (let j = 0; j < len; j++) out[j] = state[axis === 'row' ? k * w + j : j * w + k]! === 1 ? 1 : 0;
    return out;
  };
  const lineDone = (axis: 'row' | 'col', k: number): boolean =>
    sameClue(clueOf(lineOf(axis, k)), axis === 'row' ? clues.rows[k]! : clues.cols[k]!);

  const doneRow = new Array<boolean>(h).fill(false);
  const doneCol = new Array<boolean>(w).fill(false);
  function syncClues(quiet: boolean): boolean {
    let newly = false;
    for (let y = 0; y < h; y++) {
      const d = lineDone('row', y);
      if (d !== doneRow[y]) {
        if (d && !quiet) newly = true;
        doneRow[y] = d;
        rcEls[y]!.classList.toggle('done', d);
      }
    }
    for (let x = 0; x < w; x++) {
      const d = lineDone('col', x);
      if (d !== doneCol[x]) {
        if (d && !quiet) newly = true;
        doneCol[x] = d;
        ccEls[x]!.classList.toggle('done', d);
      }
    }
    return newly;
  }

  let forceBad = false;
  const isBad = (i: number): boolean => state[i] === 1 && sol[i] === 0;
  function paintCell(i: number): void {
    const el = cellEls[i]!;
    el.classList.toggle('on', state[i] === 1);
    el.classList.toggle('x', state[i] === -1);
    el.classList.toggle('bad', (settings.mistakes() || forceBad) && isBad(i));
  }
  function syncAll(): void {
    let count = 0;
    for (let i = 0; i < n; i++) {
      paintCell(i);
      if (state[i] === 1) count++;
    }
    gotEl.textContent = String(count);
    undoBtn.disabled = history.length === 0;
    syncClues(true);
  }
  function refreshCount(): void {
    let count = 0;
    for (let i = 0; i < n; i++) if (state[i] === 1) count++;
    gotEl.textContent = String(count);
    undoBtn.disabled = history.length === 0;
  }
  syncAll();

  let toastTimer = 0;
  const toast = (t: string, ms = 2600): void => {
    toastEl.textContent = t;
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toastEl.hidden = true), ms);
  };
  if (level.id === '1-1' && !deps.store.isCleared('1-1')) toast('タップで ぬる。ゆびで なぞると まとめて ぬれるよ', 4200);

  function clearHintMarks(): void {
    field.querySelectorAll('.hint').forEach((e) => e.classList.remove('hint'));
    root.querySelectorAll('.rc.hl, .cc.hl').forEach((e) => e.classList.remove('hl'));
  }

  // ---- 入力 ----
  type Gesture = {
    id: number;
    sx: number;
    sy: number;
    first: number;
    firstState: number;
    firstBefore: number;
    tool: 1 | -1;
    value: number;
    changes: Change[];
    last: number;
    axis: 'row' | 'col' | null;
    moved: boolean;
    held: boolean;
    count: number;
    timer: number;
  };
  let g: Gesture | null = null;

  const cellAt = (cx: number, cy: number): number => {
    const r = field.getBoundingClientRect();
    const x = Math.floor(((cx - r.left) / r.width) * w);
    const y = Math.floor(((cy - r.top) / r.height) * h);
    if (x < 0 || y < 0 || x >= w || y >= h) return -1;
    return y * w + x;
  };

  function apply(gs: Gesture, i: number): void {
    const cur = state[i]!;
    let to = cur;
    if (gs.value !== 0) {
      if (i === gs.first || cur === 0) to = gs.value;
    } else if (cur === gs.firstState) to = 0;
    if (to === cur) return;
    gs.changes.push({ i, before: cur, after: to });
    state[i] = to;
    paintCell(i);
    if (to === 1) sfx.paint(gs.count++);
    else if (to === -1) sfx.mark();
    else sfx.erase();
  }

  function finish(gs: Gesture): void {
    window.clearTimeout(gs.timer);
    if (gs.changes.length) {
      history.push(gs.changes);
      clearHintMarks();
      const newly = syncClues(false);
      refreshCount();
      deps.store.saveBoard(level.id, state);
      if (newly) sfx.line();
      checkWin();
    }
  }

  const onDown = (ev: PointerEvent): void => {
    if (cleared || !msg.hidden || g) return;
    const i = cellAt(ev.clientX, ev.clientY);
    if (i < 0) return;
    ev.preventDefault();
    try {
      field.setPointerCapture(ev.pointerId);
    } catch {
      /* 無視 */
    }
    const firstState = state[i]!;
    const gs: Gesture = {
      id: ev.pointerId,
      sx: ev.clientX,
      sy: ev.clientY,
      first: i,
      firstState,
      firstBefore: firstState,
      tool,
      value: firstState === tool ? 0 : tool,
      changes: [],
      last: i,
      axis: null,
      moved: false,
      held: false,
      count: 0,
      timer: 0,
    };
    g = gs;
    apply(gs, i);
    // 長押し: いまのツールとは逆（ぬる ⇄ ×）を、この 1 マスから始める
    gs.timer = window.setTimeout(() => {
      if (g !== gs || gs.moved) return;
      for (const c of gs.changes) {
        state[c.i] = c.before;
        paintCell(c.i);
      }
      gs.changes = [];
      gs.held = true;
      gs.tool = tool === 1 ? -1 : 1;
      gs.value = gs.firstState === gs.tool ? 0 : gs.tool;
      apply(gs, gs.first);
      try {
        navigator.vibrate?.(18);
      } catch {
        /* 無視 */
      }
    }, HOLD_MS);
  };

  const onMove = (ev: PointerEvent): void => {
    const gs = g;
    if (!gs || ev.pointerId !== gs.id) return;
    const dx = ev.clientX - gs.sx;
    const dy = ev.clientY - gs.sy;
    if (!gs.moved) {
      if (Math.hypot(dx, dy) < MOVE_PX) return;
      gs.moved = true;
      window.clearTimeout(gs.timer);
    }
    let i = cellAt(ev.clientX, ev.clientY);
    if (i < 0) return;
    // 最初に動いた向きに固定する（斜めに流れて別の行・列を塗らない）
    const fx = gs.first % w;
    const fy = (gs.first / w) | 0;
    if (!gs.axis && i !== gs.first) gs.axis = Math.abs(dx) >= Math.abs(dy) ? 'row' : 'col';
    if (gs.axis === 'row') i = fy * w + (i % w);
    else if (gs.axis === 'col') i = ((i / w) | 0) * w + fx;
    if (i === gs.last) return;
    // 飛んだぶんのマスを補間して塗り残しを出さない
    const lx = gs.last % w;
    const ly = (gs.last / w) | 0;
    const tx = i % w;
    const ty = (i / w) | 0;
    const steps = Math.max(Math.abs(tx - lx), Math.abs(ty - ly));
    for (let s = 1; s <= steps; s++) {
      const x = Math.round(lx + ((tx - lx) * s) / steps);
      const y = Math.round(ly + ((ty - ly) * s) / steps);
      apply(gs, y * w + x);
    }
    gs.last = i;
  };

  const onUp = (ev: PointerEvent): void => {
    const gs = g;
    if (!gs || ev.pointerId !== gs.id) return;
    g = null;
    finish(gs);
  };
  const onCancel = (): void => {
    const gs = g;
    g = null;
    if (gs) finish(gs);
  };
  field.addEventListener('pointerdown', onDown);
  field.addEventListener('pointermove', onMove);
  field.addEventListener('pointerup', onUp);
  field.addEventListener('pointercancel', onCancel);

  // ---- 勝ち ----
  function checkWin(): void {
    for (let i = 0; i < n; i++) if ((state[i] === 1) !== (sol[i] === 1)) return;
    cleared = true;
    clearHintMarks();
    deps.store.record(level.id, !usedHint);
    sfx.clear();
    const el = nono;
    el.classList.add('won');
    for (let i = 0; i < n; i++) {
      const x = i % w;
      const y = (i / w) | 0;
      const c = cellEls[i]!;
      if (sol[i]) {
        c.style.setProperty('--pc', level.pal[pz.col[i]! - 1]!);
        c.style.setProperty('--d', `${(x + y) * 38}ms`);
        c.classList.add('paint');
      } else {
        c.classList.remove('x');
      }
    }
    const wait = (w + h) * 38 + 700;
    later(showClear, wait);
  }
  function showClear(): void {
    if (disposed) return;
    q('.message-pic').innerHTML = picSvg(level);
    q('.message-name').textContent = level.name;
    const got = deps.store.total();
    q('.message-sub').textContent = `ずかん ${got} / ${ALL_LEVELS.length}${usedHint ? '' : '  ・ ヒントなし ★'}`;
    msg.hidden = false;
  }

  // ---- 操作 ----
  function undo(): void {
    if (cleared || !history.length || !msg.hidden) return;
    const ch = history.pop()!;
    for (let k = ch.length - 1; k >= 0; k--) state[ch[k]!.i] = ch[k]!.before;
    for (const c of ch) paintCell(c.i);
    sfx.undo();
    clearHintMarks();
    syncClues(true);
    refreshCount();
    deps.store.saveBoard(level.id, state);
  }
  function reset(): void {
    if (cleared) return;
    state.fill(0);
    history.length = 0;
    clearHintMarks();
    syncAll();
    deps.store.saveBoard(level.id, state);
    sfx.undo();
  }
  function hint(): void {
    if (cleared || !msg.hidden) return;
    clearHintMarks();
    // まちがい（ぬったのに答えは空、×なのに答えはぬる）があれば、先にそれを見せる
    let wrong = 0;
    for (let i = 0; i < n; i++) {
      const bad = (state[i] === 1 && sol[i] === 0) || (state[i] === -1 && sol[i] === 1);
      if (bad) wrong++;
    }
    if (wrong) {
      forceBad = true;
      for (let i = 0; i < n; i++) {
        if (state[i] === -1 && sol[i] === 1) cellEls[i]!.classList.add('bad');
        else paintCell(i);
      }
      sfx.wrong();
      toast(`まちがっている マスが ${wrong} つ あるよ（赤）`, 3200);
      later(() => {
        forceBad = false;
        for (let i = 0; i < n; i++) {
          paintCell(i);
          if (state[i] === -1 && sol[i] === 1) cellEls[i]!.classList.remove('bad');
        }
      }, 2600);
      usedHint = true;
      return;
    }
    const step = findHint(clues, w, h, state);
    if (!step) return;
    usedHint = true;
    sfx.hint();
    cellEls[step.index]!.classList.add('hint');
    (step.axis === 'row' ? rcEls : ccEls)[step.line]!.classList.add('hl');
    toast(reasonText(step.axis, step.line, step.why, step.value), 4200);
  }
  function toggleMode(): void {
    tool = tool === 1 ? -1 : 1;
    modeBtn.innerHTML = tool === 1 ? iconFill() : iconX();
    modeBtn.classList.toggle('x-mode', tool === -1);
    modeBtn.setAttribute('aria-pressed', String(tool === -1));
    toast(tool === 1 ? 'ぬる モード' : '× モード（ぬらない しるし）', 1400);
  }

  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.back-btn')) deps.go({ screen: 'select' });
    else if (t.closest('.help-btn')) openHelpSheet();
    else if (t.closest('.settings-btn')) openSettingsSheet(syncAll);
    else if (t.closest('.undo-btn')) undo();
    else if (t.closest('.retry-btn')) reset();
    else if (t.closest('.hint-btn')) hint();
    else if (t.closest('.mode-btn')) toggleMode();
    else if (t.closest('.next-btn') && next) deps.go({ screen: 'play', levelId: next });
    else if (t.closest('.select-btn')) deps.go({ screen: 'select' });
  };
  root.addEventListener('click', onClick);
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'z' || ev.key === 'Backspace') undo();
    else if (ev.key === 'x') toggleMode();
  };
  window.addEventListener('keydown', onKey);

  return () => {
    disposed = true;
    timers.forEach((t) => window.clearTimeout(t));
    window.clearTimeout(toastTimer);
    if (g) window.clearTimeout(g.timer);
    ro.disconnect();
    field.removeEventListener('pointerdown', onDown);
    field.removeEventListener('pointermove', onMove);
    field.removeEventListener('pointerup', onUp);
    field.removeEventListener('pointercancel', onCancel);
    root.removeEventListener('click', onClick);
    window.removeEventListener('keydown', onKey);
  };
}
