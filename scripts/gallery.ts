// 40 面の絵を 1 枚に並べる（見比べ用）。
//   node --experimental-strip-types scripts/gallery.ts <出力.png> [levels.json のパス]
// 1 行 = 1 ワールド。背景は図鑑のカードと同じ薄い色（白い絵が溶けないかも見られる）。
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { picSvg } from '../src/ui/pic.ts';

const out = process.argv[2] ?? 'gallery.png';
const src = process.argv[3] ?? new URL('../src/levels.json', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const data = JSON.parse(readFileSync(src, 'utf8')) as { name: string; size: number; levels: any[] }[];
const T = 150; // 1 枚の大きさ
const PAD = 14;
const cols = Math.max(...data.map((w) => w.levels.length));
const W = cols * (T + PAD) + PAD;
const H = data.length * (T + PAD + 16) + PAD;
let body = `<rect width="${W}" height="${H}" fill="#f6f5ef"/>`;
data.forEach((w, r) => {
  w.levels.forEach((l, c) => {
    const x = PAD + c * (T + PAD);
    const y = PAD + r * (T + PAD + 16);
    const s = picSvg(l as never).replace('<svg class="pic"', `<svg x="${x + 6}" y="${y + 6}" width="${T - 12}" height="${T - 12}" preserveAspectRatio="xMidYMid meet"`);
    body += `<rect x="${x}" y="${y}" width="${T}" height="${T}" rx="12" fill="#fffdf8" stroke="#e6ded2" stroke-width="2"/>${s}`;
    body += `<text x="${x + 4}" y="${y + T + 13}" font-size="11" fill="#735056" font-family="Meiryo, Yu Gothic, sans-serif">${l.id} ${l.name} ${l.w}x${l.h} 深さ${l.depth ?? l.rounds}</text>`;
  });
});
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${body}</svg>`)).png().toFile(out);
console.log(out, W, H);
