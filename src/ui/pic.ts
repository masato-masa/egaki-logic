import type { LevelDef } from '../levels.ts';

/** 絵を SVG にする。mono のときは 1 色（まだ集めていない絵のシルエット）。
 *  下に 1 段ふくらませた輪郭の層を敷くので、白い絵も白い地に溶けない。 */
export function picSvg(l: LevelDef, mono?: string): string {
  let edge = '';
  let r = '';
  l.rows.forEach((row, y) => {
    for (let x = 0; x < l.w; x++) {
      const ch = row[x]!;
      if (ch === '.') continue;
      edge += `<rect x="${x - 0.1}" y="${y - 0.1}" width="1.2" height="1.2"/>`;
      r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${mono ?? l.pal[Number(ch) - 1]}"/>`;
    }
  });
  return `<svg class="pic" viewBox="-0.12 -0.12 ${l.w + 0.24} ${l.h + 0.24}" shape-rendering="crispEdges" aria-hidden="true"><g fill="#8a6a70" shape-rendering="geometricPrecision">${edge}</g>${r}</svg>`;
}
