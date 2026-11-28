import { ALL_LEVELS, getLevel } from '../../levels.ts';
import { iconGear } from '../icons.ts';
import { picSvg } from '../pic.ts';
import { openDevSheet, openSettingsSheet } from '../sheets.ts';
import type { Deps } from '../types.ts';

/** ホームの絵。ドット絵が 3 つ並んでゆれる（絵はすべてコード製）。 */
const art = (): string =>
  ['1-3', '2-2', '3-2']
    .map((id, i) => `<div class="hero-pic hero-${i}">${picSvg(getLevel(id)!)}</div>`)
    .join('');

export function renderHome(root: HTMLElement, deps: Deps): () => void {
  const { store } = deps;
  const draw = (): void => {
    const total = store.total();
    root.innerHTML = `
      <div class="app app-home home-screen">
        <div class="home-top">
          <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
        </div>
        <div class="home">
          <div class="home-hero" aria-hidden="true">${art()}</div>
          <h1 class="home-title">えがきロジック</h1>
          <p class="home-sub">ぬって えを あらわそう</p>
          <div class="home-buttons">
            <button class="home-btn primary resume-btn" type="button">${total > 0 ? 'つづきから' : 'はじめる'}</button>
            <button class="home-btn select-btn" type="button">ずかん（ステージ）</button>
          </div>
          <p class="home-progress">あつめた え ${total} / ${ALL_LEVELS.length}</p>
        </div>
        <button class="dev-pill" type="button">テスト用</button>
      </div>`;
  };
  draw();
  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.resume-btn')) deps.go({ screen: 'play', levelId: store.firstUncleared() });
    else if (t.closest('.select-btn')) deps.go({ screen: 'select' });
    else if (t.closest('.settings-btn')) openSettingsSheet();
    else if (t.closest('.dev-pill')) openDevSheet(store, draw);
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
