import { allSources, sourceById } from './sources/index.js';
import { state } from './store.js';

export const enabledSources = () => allSources.filter((s) => !state.settings.disabledSources.includes(s.id));
export const activeLangs = () => state.settings.langs;
const langOk = (s) => s.langs.some((l) => activeLangs().includes(l));

// Seçime göre sorgulanacak kaynaklar
export function targetSources(sel = state.settings.sourceSel) {
  const list = sel === 'all' ? enabledSources() : [sourceById(sel)].filter(Boolean);
  return list.filter(langOk);
}

// İlgili öğenin dili seçili dillerden biriyle kesişiyor mu?
const itemOk = (it, s) => {
  const ls = it.langs?.length ? it.langs : s.langs;
  return ls.some((l) => activeLangs().includes(l));
};

// Kaynaklar arası sonsuz kaydırmalı akış
export function createFeed({ mode, q = '', sel = state.settings.sourceSel }) {
  const srcs = targetSources(sel).map((s) => ({ s, page: 0, done: false, seen: new Set() }));
  let busy = false;
  return {
    get done() { return srcs.every((x) => x.done); },
    get empty() { return srcs.length === 0; },
    // Her kaynak yanıtlayınca onPart({items, errors}) çağrılır (yavaş kaynak diğerlerini bekletmez).
    async next(onPart) {
      if (busy) return null;
      busy = true;
      try {
        const opts = { langs: activeLangs(), genres: state.settings.genres };
        let total = 0;
        await Promise.all(srcs.map(async (x) => {
          if (x.done) return;
          x.page += 1;
          let part;
          try {
            const call = q ? x.s.search(q, x.page, opts) : x.s[mode](x.page, opts);
            const r = await Promise.race([call, new Promise((_, rej) => setTimeout(() => rej(new Error('Zaman aşımı')), 20000))]);
            if (!r.hasMore) x.done = true;
            const items = r.items.filter((it) => !x.seen.has(it.id) && x.seen.add(it.id)).filter((it) => itemOk(it, x.s))
              .map((it) => ({ ...it, source: x.s.id, sourceName: x.s.name }));
            total += items.length;
            part = { items, errors: [] };
          } catch (e) {
            x.done = true;
            part = { items: [], errors: [{ source: x.s.name, message: e.message }] };
          }
          onPart(part);
        }));
        return { total };
      } finally { busy = false; }
    },
  };
}

// Seri ayrıntısı + bölüm listesi önbelleği (10 dk, aynı anda tek istek). Okuyucu/geri dönüşler anında açılır.
const dcache = new Map();
export function getDetails(src, id, { fresh = false } = {}) {
  const k = `${src.id}::${id}::${activeLangs().join(',')}`;
  const hit = dcache.get(k);
  if (!fresh && hit && (hit.pending || Date.now() - hit.ts < 10 * 60 * 1000)) return hit.p;
  const entry = { ts: Date.now(), pending: true };
  entry.p = src.details(id, { langs: activeLangs() }).then((d) => { entry.pending = false; entry.ts = Date.now(); return d; },
    (e) => { dcache.delete(k); throw e; });
  dcache.set(k, entry);
  return entry.p;
}
