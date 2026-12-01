// Kaynak ayrıştırıcılarını gerçek sitelere karşı Node'da sınar:  node dev/test-sources.mjs [kaynakId...]
import { parseHTML } from 'linkedom';
globalThis.DOMParser = class { parseFromString(t) { return parseHTML(t).document; } };
import fs from 'node:fs';
const dir = new URL('../src/sources/', import.meta.url);
const only = process.argv.slice(2);
let fail = 0;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !f.startsWith('_'))) {
  const src = (await import(new URL(f, dir))).default;
  if (only.length && !only.includes(src.id)) continue;
  const log = (...a) => console.log(`[${src.id}]`, ...a);
  const step = async (name, fn) => {
    try { const r = await fn(); return r; } catch (e) { fail++; log('HATA', name, e.message); return null; }
  };
  const langs = src.langs;
  const pop = await step('popular', () => src.popular(1, { langs, genres: [] }));
  log('popular', pop?.items.length, pop?.items[0]?.title, pop?.items[0]?.cover?.slice(0, 70), 'hasMore', pop?.hasMore);
  const lat = await step('latest', () => src.latest(1, { langs, genres: [] }));
  log('latest', lat?.items.length, lat?.items[0]?.title);
  const p2 = await step('popular p2', () => src.popular(2, { langs, genres: [] }));
  log('popular p2', p2?.items.length, p2?.items[0]?.title);
  const gen = await step('genre romance', () => src.popular(1, { langs, genres: ['romance'] }));
  log('genre romance', gen?.items.length, gen?.items[0]?.title);
  const word = (pop?.items[0]?.title || 'love').split(/\s+/)[0];
  const sr = await step('search', () => src.search(word, 1, { langs, genres: [] }));
  log('search', JSON.stringify(word), sr?.items.length, sr?.items[0]?.title);
  const pick = pop?.items[0] || lat?.items[0];
  if (!pick) continue;
  const d = await step('details', () => src.details(pick.id, { langs }));
  log('details', d?.title, '| genres', d?.genres?.join(','), '| chapters', d?.chapters.length, '| first', d?.chapters[0]?.title, '| desc', (d?.description || '').slice(0, 50));
  const ch = d?.chapters[Math.min(d.chapters.length - 1, 1)] || d?.chapters[0];
  if (ch) {
    const pg = await step('pages', () => src.pages(ch.id, pick.id));
    log('pages', ch.id, pg?.length, pg?.[0]?.slice(0, 90));
    if (pg?.[0]) {
      const r = await fetch(pg[0], { headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36', ...(src.imageHeaders || {}) } });
      log('image0', r.status, r.headers.get('content-type'), (await r.arrayBuffer()).byteLength, 'bytes');
    }
  }
}
process.exit(fail ? 1 : 0);
