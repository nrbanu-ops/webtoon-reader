// MGRead.io — "Init Manga" WordPress teması. Dil: İngilizce.
import { http, abs } from '../http.js';
import { text, attr, imgSrc, mapSelected, normGenres, lastNum, pool } from './_util.js';

const BASE = 'https://mgread.io';
const postIds = new Map();
const REF = { Referer: BASE + '/' };
const GENRES = {
  action: 'action', adventure: 'adventure', comedy: 'comedy', drama: 'drama', fantasy: 'fantasy',
  romance: 'romance', isekai: 'isekai', horror: 'horror', mystery: 'mystery', slice: 'slice-of-life',
  historical: 'historical', supernatural: 'supernatural', martial: 'martial-arts', school: 'school-life',
  sports: 'sports',
};

const decodeEntities = (t) => String(t).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&hellip;/g, '…');

function parseList(doc) {
  const items = [];
  for (const card of doc.querySelectorAll('.manga-item-grid, .manga-item-details')) {
    const a = card.querySelector('h2 a[href*="/manga/"]') || card.querySelector('a[href*="/manga/"]');
    if (!a) continue;
    const href = abs(a.getAttribute('href'), BASE);
    const slug = (href.match(/\/manga\/([^/]+)\/?/) || [])[1];
    if (!slug) continue;
    items.push({ id: slug, title: text(a) || attr(card.querySelector('img'), 'alt').replace(/^Cover image of /, ''), cover: abs(imgSrc(card.querySelector('img')), BASE), langs: ['en'], genres: normGenres([...card.querySelectorAll('a[href*="/genre/"]')].map(text)) });
  }
  return items;
}
const hasNext = (doc, page) => !!doc.querySelector(`a[href*="/page/${page + 1}/"]`);

async function list(page, { sort = 'updated', genres = [], q = '' } = {}) {
  let url;
  if (q) {
    // Site içi arama sonucu sayfası kenar çubuğu döndürüyor; WP REST araması kullanılır.
    const per = 20;
    const j = await http.json(`${BASE}/wp-json/wp/v2/manga?search=${encodeURIComponent(q)}&per_page=${per}&page=${page}&_embed=wp:featuredmedia&_fields=slug,title,_embedded`);
    const items = j.map((m) => ({
      id: m.slug, title: decodeEntities(m.title.rendered), langs: ['en'], genres: [],
      cover: m._embedded?.['wp:featuredmedia']?.[0]?.media_details?.sizes?.medium?.source_url || m._embedded?.['wp:featuredmedia']?.[0]?.source_url || '',
    }));
    return { items, hasMore: items.length === per };
  } else {
    const g = mapSelected(GENRES, genres);
    if (g === null) return { items: [], hasMore: false };
    const qs = `sort=${sort}` + g.map((x) => `&genre[]=${x}`).join('');
    url = `${BASE}/advanced-filter/page/${page}/?${qs}`;
  }
  const doc = await http.html(url);
  const items = parseList(doc);
  return { items, hasMore: items.length > 0 && hasNext(doc, page) };
}

export default {
  id: 'mgread',
  name: 'MGRead',
  langs: ['en'],
  imageHeaders: REF,
  popular: (page, o) => list(page, { ...o, sort: 'views' }),
  latest: (page, o) => list(page, { ...o, sort: 'updated' }),
  search: (q, page, o) => list(page, { ...o, q }),

  async details(id) {
    const url = `${BASE}/manga/${id}/`;
    const doc = await http.html(url);
    let ld = null;
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const j = JSON.parse(s.textContent);
        const g = j['@graph'] || [j];
        ld = g.find((x) => String(x['@type']).includes('ComicSeries')) || ld;
      } catch { /* yoksay */ }
    }
    const title = text(doc.querySelector('#manga-title')) || ld?.name || id;
    const genres = ld?.genre || [...doc.querySelectorAll('a[href*="/genre/"]')].map(text);
    const chapters = [];
    const seen = new Set();
    for (const a of doc.querySelectorAll('#chapter-list .chapter-item a[href*="/chapter-"]')) {
      const href = abs(a.getAttribute('href'), BASE);
      const m = href.match(/\/manga\/[^/]+\/(chapter-[^/]+)\/?/);
      if (!m || seen.has(m[1])) continue;
      seen.add(m[1]);
      const t = text(a.querySelector('h3')) || m[1];
      chapters.push({
        id: m[1], title: t.replace(/^.*?–\s*/, '') || t, number: lastNum(m[1].replace('chapter-', '').replace('-', '.')),
        date: attr(a.querySelector('time'), 'datetime') || '',
      });
    }
    // Bölümlerin tamamı (DOM yalnızca ilk 24'ü verir) — sitenin REST ucundan.
    const mid = attr(doc.querySelector('[data-manga-id]'), 'data-manga-id');
    if (mid) {
      try {
        const per = 50;
        const first = await http.json(`${BASE}/wp-json/initmanga/v1/chapters?manga_id=${mid}&per_page=${per}&paged=1`);
        const pages = Math.min(first.total_pages || 1, 40);
        const rest = await pool(Array.from({ length: pages - 1 }, (_, i) => i + 2), 5, (n) =>
          http.json(`${BASE}/wp-json/initmanga/v1/chapters?manga_id=${mid}&per_page=${per}&paged=${n}`).then((r) => r.items).catch(() => []));
        const all = [...first.items, ...rest.flat()];
        const full = [];
        const s2 = new Set();
        for (const c of all) {
          if (!c.slug || s2.has(c.slug) || (c.lock_type && c.lock_type !== 'none')) continue;
          s2.add(c.slug);
          full.push({ id: c.slug, title: c.title || `Chapter ${c.number}`, number: Number(c.number), date: (c.created_at || '').replace(' ', 'T') });
        }
        if (full.length) { chapters.length = 0; chapters.push(...full); }
      } catch { /* DOM listesiyle devam */ }
    }
    if (!chapters.length && ld?.hasPart) {
      for (const p of ld.hasPart) {
        const m = String(p.url || '').match(/\/(chapter-[^/]+)\/?$/);
        if (m) chapters.push({ id: m[1], title: p.name || m[1], number: p.issueNumber ?? null, date: p.datePublished || '' });
      }
    }
    return {
      id, title, cover: abs(ld?.image?.url || attr(doc.querySelector('meta[property="og:image"]'), 'content'), BASE),
      description: (ld?.description || '').trim(), genres: normGenres(genres), genreLabels: genres,
      status: '', author: '', url, chapters,
    };
  },

  // Okur yorumları: sitenin REST ucu (yalnızca okuma). cursor = offset (0'dan başlar).
  async comments(chapterId, seriesId, cursor = 0) {
    let pid = postIds.get(`${seriesId}/${chapterId}`);
    if (!pid) {
      const doc = await http.html(`${BASE}/manga/${seriesId}/${chapterId}/`);
      pid = ((doc.body?.className || '').match(/postid-(\d+)/) || [])[1];
      if (pid) postIds.set(`${seriesId}/${chapterId}`, pid);
    }
    if (!pid) return { items: [], next: 0, hasMore: false };
    const j = await http.json(`${BASE}/wp-json/initmanga/v1/comments?post_id=${pid}&offset=${cursor}`);
    const doc = new DOMParser().parseFromString(`<ul>${j.html || ''}</ul>`, 'text/html');
    const items = [];
    for (const li of doc.querySelectorAll('li.comment')) {
      const a = li.querySelector('.uk-comment-title');
      if (!a) continue;
      const nameEl = a.querySelector('a') || a;
      const clone = nameEl.cloneNode(true);
      for (const x of clone.querySelectorAll('.im-presence, .iue-badge-level, [class*=badge]')) x.remove();
      const body = li.querySelector('.init-comment-content');
      items.push({
        id: (li.getAttribute('id') || '').replace('comment-', ''),
        author: text(clone), date: text(li.querySelector('.uk-comment-meta')),
        avatar: attr(li.querySelector('img.avatar'), 'src'),
        text: body ? [...body.querySelectorAll('p')].map(text).filter(Boolean).join('\n') || text(body) : '',
        depth: Math.min(3, parseInt((li.className.match(/depth-(\d+)/) || [])[1] || '1', 10) - 1),
      });
    }
    return { items, next: j.offset ?? cursor + items.length, hasMore: !!j.has_more, total: j.total };
  },

  async pages(chapterId, seriesId) {
    const doc = await http.html(`${BASE}/manga/${seriesId}/${chapterId}/`);
    const pid = ((doc.body?.className || '').match(/postid-(\d+)/) || [])[1];
    if (pid) postIds.set(`${seriesId}/${chapterId}`, pid);
    const out = [];
    for (const img of doc.querySelectorAll('#chapter-content img')) {
      const u = attr(img, 'data-original-src', 'data-src') || attr(img, 'src');
      if (u && !u.startsWith('data:')) out.push(abs(u, BASE));
    }
    if (!out.length) throw new Error('Bölüm sayfaları bulunamadı');
    return out;
  },
};
