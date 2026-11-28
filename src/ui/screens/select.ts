import { ALL_LEVELS, WORLDS } from '../../levels.ts';
import { iconBack } from '../icons.ts';
import { picSvg } from '../pic.ts';
import type { Deps } from '../types.ts';

/** ステージ選択 = 図鑑。集めた絵は色つき、遊べる絵は影、まだの絵は鍵。 */
export function renderSelect(root: HTMLElement, deps: Deps): () => void {
  const { store } = deps;
  const worlds = WORLDS.map((w) => {
    const got = w.levels.filter((l) => store.isCleared(l.id)).length;
    const cards = w.levels
      .map((l) => {
        const open = store.isUnlocked(l.id);
        const done = store.isCleared(l.id);
        const num = l.id.split('-')[1];
        const body = done
          ? picSvg(l)
          : open
            ? `<span class="zk-q">${num}</span>`
            : '<span class="zk-lock" aria-hidden="true">🔒</span>';
        return `<button class="zk-card${done ? ' got' : ''}${open ? '' : ' locked'}" type="button" data-level="${l.id}" aria-label="${done ? l.name : `${l.id}`}"${open ? '' : ' aria-disabled="true"'}>
            <span class="zk-pic">${body}</span>${done && store.hintless(l.id) ? '<span class="zk-star">★</span>' : ''}
          </button>`;
      })
      .join('');
    return `<section class="world">
      <h2 class="world-head"><span class="world-name">${w.id} ${w.name}</span><span class="world-stars">${w.size}×${w.size} ・ ${got}/${w.levels.length}</span></h2>
      <div class="zk-grid">${cards}</div>
    </section>`;
  }).join('');
  root.innerHTML = `
    <div class="app select-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${iconBack()}</button></div>
          <h1 class="title">ずかん</h1>
          <div class="header-actions"></div>
        </div>
        <div class="status-bar"><span class="stat"><span class="stat-label">あつめた</span><span class="stat-num">${store.total()}</span><span class="stat-label">/ ${ALL_LEVELS.length}</span></span></div>
      </header>
      <div class="worlds">${worlds}</div>
    </div>`;
  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.back-btn')) deps.go({ screen: 'home' });
    const card = t.closest<HTMLElement>('.zk-card');
    if (card && !card.classList.contains('locked')) deps.go({ screen: 'play', levelId: card.dataset.level! });
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
