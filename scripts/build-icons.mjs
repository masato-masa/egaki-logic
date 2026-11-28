// アプリアイコン: 白い地にドット絵（ねこ）。levels.json から作る。  node scripts/build-icons.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const sharp = createRequire(import.meta.url)('sharp');
const data = JSON.parse(readFileSync('src/levels.json', 'utf8'));
const l = data[1].levels[1]; // 2-2 ねこ
let r = '';
l.rows.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${l.pal[+c - 1]}"/>`; }));
const svg = (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">` +
  `<rect width="100" height="100" fill="#f6f5ef"/><rect x="8" y="8" width="84" height="84" rx="18" fill="#fff"/>` +
  `<g transform="translate(22 22) scale(${56 / l.w})" shape-rendering="crispEdges">${r}</g></svg>`;
for (const [size, name] of [[192, 'icon-192.png'], [512, 'icon-512.png'], [180, 'apple-touch-icon.png'], [64, 'favicon.png']]) {
  await sharp(Buffer.from(svg(size))).png({ compressionLevel: 9 }).toFile(`public/${name}`);
}
console.log('icons done');
