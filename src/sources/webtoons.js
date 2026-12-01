// WEBTOON (resmi site) — Almanca ve İngilizce. Masaüstü HTML'i sunucu tarafında üretildiği için ayrıştırılabilir.
import { http, abs, DESKTOP_UA } from '../http.js';
import { text, attr, mapSelected, normGenres, pool } from './_util.js';

const BASE = 'https://www.webtoons.com';
const H = { 'User-Agent': DESKTOP_UA };
const REF = { Referer: BASE + '/' };
const LANGS = ['de', 'en'];
const GENRES = {
  action: 'action', comedy: 'comedy', drama: 'drama', fantasy: 'fantasy', romance: 'romance',
  slice: 'slice-of-life', scifi: 'sci-fi', thriller: 'thriller', supernatural: 'supernatural',
  mystery: 'mystery', sports: 'sports', historical: 'historical', horror: 'horror',
};
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const PAGE = 24;

const parseId = (href) => {
  const m = String(href).match(/webtoons\.com\/([a-z-]+)\/([^/]+)\/([^/]+)\/list\?title_no=(\d+)/);
  return m ? { lang: m[1], id: `${m[1]}~${m[2]}~${m[3]}~${m[4]}`, genre: m[2] } : null;
};
const split = (id) => { const [lang, genre, slug, no] = id.split('~'); return { lang, genre, slug, no }; };
const seriesUrl = (id) => { const s = split(id); return `${BASE}/${s.lang}/${s.genre}/${s.slug}/list?title_no=${s.no}`; };

function parseCards(doc, lang) {
  const items = [], seen = new Set();
  for (const a of doc.querySelectorAll('ul.webtoon_list li a[href*="title_no="]')) {
    const p = parseId(a.getAttribute('href'));
    if (!p || seen.has(p.id)) continue;
    seen.add(p.id);
    items.push({
      id: p.id, title: text(a.querySelector('.title')) || attr(a.querySelector('img'), 'alt'),
      cover: attr(a.querySelector('img'), 'src'), langs: [p.lang], genres: normGenres([p.genre.replace(/-/g, ' ')]),
    });
  }
  return items;
}

// Webtoons genel listeleri sayfalamaz; tam listeyi bir kez çekip dilimliyoruz.
const cache = new Map();
async function listPaged(url, page, lang) {
  let items = cache.get(url);
  if (!items) { items = parseCards(await http.html(url, { headers: H }), lang); cache.set(url, items); }
  const slice = items.slice((page - 1) * PAGE, page * PAGE);
  return { items: slice, hasMore: page * PAGE < items.length };
}

async function forLangs(langs, fn) {
  const L = (langs || LANGS).filter((l) => LANGS.includes(l));
  const res = await Promise.all(L.map((l) => fn(l).catch(() => ({ items: [], hasMore: false }))));
  const n = Math.max(...res.map((r) => r.items.length), 0);
  const items = [];
  for (let i = 0; i < n; i++) for (const r of res) if (r.items[i]) items.push(r.items[i]);
  return { items, hasMore: res.some((r) => r.hasMore) };
}

async function browse(page, { langs, genres = [], mode }) {
  const g = mapSelected(GENRES, genres);
  if (g === null) return { items: [], hasMore: false };
  return forLangs(langs, (l) => {
    if (g.length) return listPaged(`${BASE}/${l}/genres/${g[0]}?sortOrder=${mode === 'popular' ? 'MANA' : 'UPDATE'}`, page, l);
    if (mode === 'popular') return listPaged(`${BASE}/${l}/ranking/popular`, page, l);
    return listPaged(`${BASE}/${l}/originals/${DAYS[new Date().getDay()]}`, page, l);
  });
}

export default {
  id: 'webtoons',
  name: 'WEBTOON',
  langs: LANGS,
  imageHeaders: REF,
  popular: (page, o) => browse(page, { ...o, mode: 'popular' }),
  latest: (page, o) => browse(page, { ...o, mode: 'latest' }),
  async search(q, page, o = {}) {
    if (page > 1) return { items: [], hasMore: false };
    return forLangs(o.langs, async (l) => {
      const doc = await http.html(`${BASE}/${l}/search?keyword=${encodeURIComponent(q)}`, { headers: H });
      return { items: parseCards(doc, l), hasMore: false };
    });
  },

  async details(id) {
    const s = split(id);
    const url = seriesUrl(id);
    const doc = await http.html(url, { headers: H });
    const epNo = (li) => parseInt(li.getAttribute('data-episode-no'), 10);
    const readEps = (d) => [...d.querySelectorAll('#_listUl li._episodeItem')].map((li) => ({
      id: String(epNo(li)), number: epNo(li),
      title: text(li.querySelector('.subj span')) || `#${epNo(li)}`,
      date: text(li.querySelector('.date')),
      url: attr(li.querySelector('a'), 'href'),
    }));
    let chapters = readEps(doc);
    const max = chapters.length ? Math.max(...chapters.map((c) => c.number)) : 0;
    const perPage = chapters.length || 10;
    const pages = Math.min(Math.ceil(max / perPage), 120);
    const rest = await pool(Array.from({ length: Math.max(pages - 1, 0) }, (_, i) => i + 2), 5,
      (p) => http.html(`${url}&page=${p}`, { headers: H }).then(readEps).catch(() => []));
    chapters = chapters.concat(...rest);
    const seen = new Set();
    chapters = chapters.filter((c) => !seen.has(c.id) && seen.add(c.id)).sort((a, b) => b.number - a.number);
    const genreLabel = text(doc.querySelector('.detail_header .genre')) || s.genre;
    return {
      id, title: text(doc.querySelector('h1.subj')) || attr(doc.querySelector('meta[property="og:title"]'), 'content'),
      cover: attr(doc.querySelector('meta[property="og:image"]'), 'content'),
      description: text(doc.querySelector('p.summary')) || attr(doc.querySelector('meta[property="og:description"]'), 'content'),
      genres: normGenres([genreLabel, s.genre.replace(/-/g, ' ')]), genreLabels: [genreLabel],
      author: text(doc.querySelector('.detail_header .author_area')).replace(/\s*author info.*$/i, ''),
      status: '', url, lang: s.lang, chapters,
    };
  },

  async pages(chapterId, seriesId) {
    const s = split(seriesId);
    const url = `${BASE}/${s.lang}/${s.genre}/${s.slug}/ep${chapterId}/viewer?title_no=${s.no}&episode_no=${chapterId}`;
    const doc = await http.html(url, { headers: { ...H, ...REF } });
    const out = [...doc.querySelectorAll('#_imageList img._images')]
      .map((i) => attr(i, 'data-url')).filter(Boolean).map((u) => abs(u, BASE));
    if (!out.length) throw new Error('Bu bölüm görüntülenemiyor (ücretli/kilitli olabilir)');
    return out;
  },
};
