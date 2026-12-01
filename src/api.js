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
    async next() {
      if (busy) return null;
      busy = true;
      try {
        const opts = { langs: activeLangs(), genres: state.settings.genres };
        const errors = [];
        const results = await Promise.all(srcs.map(async (x) => {
          if (x.done) return [];
          x.page += 1;
          try {
            const r = q ? await x.s.search(q, x.page, opts) : await x.s[mode](x.page, opts);
            if (!r.hasMore) x.done = true;
            return r.items.filter((it) => !x.seen.has(it.id) && x.seen.add(it.id)).filter((it) => itemOk(it, x.s))
              .map((it) => ({ ...it, source: x.s.id, sourceName: x.s.name }));
          } catch (e) {
            x.done = true;
            errors.push({ source: x.s.name, message: e.message });
            return [];
          }
        }));
        const items = [];
        for (let i = 0; i < Math.max(0, ...results.map((r) => r.length)); i++) for (const r of results) if (r[i]) items.push(r[i]);
        return { items, errors };
      } finally { busy = false; }
    },
  };
}
