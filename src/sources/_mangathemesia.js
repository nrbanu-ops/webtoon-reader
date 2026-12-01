// Genel MangaThemesia (eski adıyla "MangaReader"/ts-post) ayrıştırıcı.
import { http, abs } from '../http.js';
import { text, attr, imgSrc, normGenres, normGenre, lastNum } from './_util.js';

export default function mangathemesia(cfg) {
  const base = cfg.base.replace(/\/$/, '');
  const mp = cfg.mangaPath || 'manga';
  const H = cfg.headers || {};
  let genreIds = null; // ortak tür id -> sitedeki sayısal/slug değer

  const loadGenres = async () => {
    if (genreIds) return genreIds;
    genreIds = {};
    try {
      const doc = await http.html(`${base}/${mp}/`, { headers: H });
      for (const li of doc.querySelectorAll('ul.genrez li, .genrez li')) {
        const inp = li.querySelector('input');
        const label = text(li.querySelector('label')) || text(li);
        const id = normGenre(label.replace(/\s*\(\d+\)\s*$/, ''));
        if (inp && id && !genreIds[id]) genreIds[id] = attr(inp, 'value');
      }
    } catch { /* tür filtresi çalışmaz */ }
    return genreIds;
  };

  const parse = (doc) => {
    const items = [], seen = new Set();
    for (const c of doc.querySelectorAll('.listupd .bs, .listupd .bsx')) {
      const a = c.querySelector('a[href*="/' + mp + '/"]') || c.querySelector('a');
      if (!a) continue;
      const m = abs(a.getAttribute('href'), base).match(new RegExp('/' + mp + '/([^/]+)/?$'));
      if (!m || seen.has(m[1])) continue;
      seen.add(m[1]);
      items.push({
        id: m[1], title: text(c.querySelector('.tt')) || attr(a, 'title') || attr(c.querySelector('img'), 'alt'),
        cover: abs(imgSrc(c.querySelector('img')), base), langs: cfg.langs.slice(), genres: [],
      });
    }
    return items;
  };

  async function list(page, { order, genres = [], q = '' }) {
    let url;
    if (q) url = `${base}/page/${page}/?s=${encodeURIComponent(q)}`;
    else {
      let g = [];
      if (genres.length) {
        const ids = await loadGenres();
        g = genres.map((x) => ids[x]).filter(Boolean);
        if (!g.length) return { items: [], hasMore: false };
      }
      url = `${base}/${mp}/?page=${page}&order=${order}` + g.map((x) => `&genre[]=${encodeURIComponent(x)}`).join('');
    }
    const doc = await http.html(url, { headers: H });
    const items = parse(doc);
    return { items, hasMore: items.length > 0 && !!doc.querySelector('.hpage a.r, a.next.page-numbers, .pagination a.next') };
  }

  return {
    id: cfg.id, name: cfg.name, langs: cfg.langs, experimental: !!cfg.experimental, note: cfg.note || '',
    imageHeaders: { Referer: base + '/' },
    popular: (page, o) => list(page, { ...o, order: 'popular' }),
    latest: (page, o) => list(page, { ...o, order: 'update' }),
    search: (q, page, o) => list(page, { ...o, q }),

    async details(id) {
      const url = `${base}/${mp}/${id}/`;
      const doc = await http.html(url, { headers: H });
      const chapters = [], seen = new Set();
      for (const li of doc.querySelectorAll('#chapterlist li, .eplister li')) {
        const a = li.querySelector('a');
        const href = abs(a?.getAttribute('href'), base);
        if (!href) continue;
        const path = new URL(href).pathname.replace(/^\/|\/$/g, '');
        if (seen.has(path)) continue;
        seen.add(path);
        const t = text(li.querySelector('.chapternum')) || text(a);
        chapters.push({ id: path, title: t, number: lastNum(attr(li, 'data-num') || t), date: text(li.querySelector('.chapterdate')) });
      }
      const genreLabels = [...doc.querySelectorAll('.mgen a, .seriestugenre a')].map(text);
      return {
        id, title: text(doc.querySelector('h1.entry-title, .entry-title')),
        cover: abs(imgSrc(doc.querySelector('.thumb img')) || attr(doc.querySelector('meta[property="og:image"]'), 'content'), base),
        description: text(doc.querySelector('.entry-content[itemprop="description"], .entry-content-single, .wd-full .entry-content')),
        genres: normGenres(genreLabels), genreLabels, author: '', status: '', url, langs: cfg.langs, chapters,
      };
    },

    async pages(chapterId) {
      const doc = await http.html(`${base}/${chapterId}/`, { headers: { ...H, Referer: base + '/' } });
      let out = [...doc.querySelectorAll('#readerarea img')].map((i) => abs(imgSrc(i), base))
        .filter((u) => u && !/readerarea|loading|placeholder/i.test(u));
      if (out.length < 2) {
        for (const s of doc.querySelectorAll('script')) {
          const m = s.textContent.match(/"images"\s*:\s*(\[[^\]]+\])/);
          if (m) { try { out = JSON.parse(m[1]).map((u) => abs(u, base)); break; } catch { /* sonraki */ } }
        }
      }
      if (!out.length) throw new Error('Bölüm sayfaları bulunamadı (kilitli veya koruma altında olabilir)');
      return out;
    },
  };
}
