// Uygulama simgelerini Playwright ile PNG'ye çizer:  node dev/icon/make-icons.mjs
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
const res = new URL('../../android/app/src/main/res/', import.meta.url).pathname;
const glyph = `<g fill="#fff"><rect x="34" y="22" width="60" height="26" rx="5"/><rect x="34" y="52" width="60" height="26" rx="5" opacity=".85"/><rect x="34" y="82" width="60" height="26" rx="5" opacity=".7"/></g><path d="M64 112l-9-10h18z" fill="#fff"/>`;
const svg = (bg, g, round) => `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">${bg ? `<rect width="128" height="128" ${round ? 'rx="64"' : 'rx="26"'} fill="#e63e5c"/>` : ''}${g}</svg>`;
const fg = `<g transform="translate(64 64) scale(.7) translate(-64 -64)">${glyph}</g>`;
const dens = { mdpi: [48, 108], hdpi: [72, 162], xhdpi: [96, 216], xxhdpi: [144, 324], xxxhdpi: [192, 432] };
const b = await chromium.launch({ args: ['--no-sandbox'] });
const p = await b.newPage();
async function render(s, size, out) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<body style="margin:0;background:transparent">${s.replace('width="128" height="128"', `width="${size}" height="${size}"`)}</body>`);
  await p.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
for (const [d, [legacy, adaptive]] of Object.entries(dens)) {
  const dir = `${res}mipmap-${d}/`;
  await render(svg(true, glyph, false), legacy, dir + 'ic_launcher.png');
  await render(svg(true, glyph, true), legacy, dir + 'ic_launcher_round.png');
  await render(svg(false, fg), adaptive, dir + 'ic_launcher_foreground.png');
}
fs.writeFileSync(res + 'values/ic_launcher_background.xml', '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#E63E5C</color>\n</resources>\n');
await b.close();
