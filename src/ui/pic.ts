import type { LevelDef } from '../levels.ts';

/** 絵を SVG にする。mono のときは 1 色（まだ集めていない絵のシルエット）。 */
export function picSvg(l: LevelDef, mono?: string): string {
  let r = '';
  l.rows.forEach((row, y) => {
    for (let x = 0; x < l.w; x++) {
      const ch = row[x]!;
      if (ch === '.') continue;
      r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${mono ?? l.pal[Number(ch) - 1]}" stroke="rgb(60 40 50 / .2)" stroke-width=".08"/>`;
    }
  });
  return `<svg class="pic" viewBox="0 0 ${l.w} ${l.h}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}
