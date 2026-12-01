// MangaDex resmi API'si — çok dilli (tr / de / en).
import { http } from '../http.js';
import { normGenres } from '../genres.js';

const API = 'https://api.mangadex.org';
const H = { 'User-Agent': 'WebtoonReader/1.0 (personal reader app)' };
const LANGS = ['tr', 'de', 'en'];
const TAG_NAMES = {
  action: 'Action', adventure: 'Adventure', comedy: 'Comedy', drama: 'Drama', fantasy: 'Fantasy',
  romance: 'Romance', isekai: 'Isekai', bl: "Boys' Love", gl: "Girls' Love", horror: 'Horror',
  mystery: 'Mystery', scifi: 'Sci-Fi', slice: 'Slice of Life', historical: 'Historical',
  supernatural: 'Supernatural', thriller: 'Thriller', martial: 'Martial Arts', school: 'School Life',
  sports: 'Sports', psychological: 'Psychological',
};
let tagCache = null;
async function tagIds(selected) {
  if (!selected.length) return [];
  if (!tagCache) {
    const j = await http.json(`${API}/manga/tag`, { headers: H });
    tagCache = {};
    for (const t of j.data) tagCache[t.attributes.name.en] = t.id;
  }
  return selected.map((g) => tagCache[TAG_NAMES[g]]).filter(Boolean);
}

const qs = (o) => Object.entries(o).flatMap(([k, v]) =>
  Array.isArray(v) ? v.map((x) => `${encodeURIComponent(k)}[]=${encodeURIComponent(x)}`) : [`${encodeURIComponent(k)}=${encodeURIComponent(v)}`]).join('&');

const pickLang = (obj, prefer) => {
  if (!obj) return '';
  for (const l of prefer) if (obj[l]) return obj[l];
  return obj.en || Object.values(obj)[0] || '';
};

function toItem(m, langs) {
  const a = m.attributes;
  const cover = m.relationships.find((r) => r.type === 'cover_art')?.attributes?.fileName;
  const alt = {};
  for (const t of a.altTitles || []) Object.assign(alt, t);
  const title = pickLang({ ...alt, ...a.title }, [...langs, 'en']) ;
  const avail = (a.availableTranslatedLanguages || []).filter((l) => LANGS.includes(l));
  return {
    id: m.id, title,
    cover: cover ? `https://uploads.mangadex.org/covers/${m.id}/${cover}.256.jpg` : '',
    langs: avail.filter((l) => langs.includes(l)),
    genres: normGenres(a.tags.map((t) => t.attributes.name.en)),
  };
}

async function list(page, { order, genres = [], q = '', langs = LANGS } = {}) {
  const L = langs.filter((l) => LANGS.includes(l));
  if (!L.length) return { items: [], hasMore: false };
  const limit = 24;
  const params = {
    limit, offset: (page - 1) * limit, 'includes': ['cover_art'],
    availableTranslatedLanguage: L, hasAvailableChapters: 'true',
    contentRating: ['safe', 'suggestive'],
  };
  if (q) params.title = q; else params[`order[${order}]`] = 'desc';
  if (q) params['order[relevance]'] = 'desc';
  const ids = await tagIds(genres);
  if (genres.length && !ids.length) return { items: [], hasMore: false };
  if (ids.length) { params.includedTags = ids; params.includedTagsMode = 'AND'; }
  const j = await http.json(`${API}/manga?${qs(params)}`, { headers: H });
  return { items: j.data.map((m) => toItem(m, L)), hasMore: j.offset + j.data.length < Math.min(j.total, 10000 - limit) };
}

export default {
  id: 'mangadex',
  name: 'MangaDex',
  langs: LANGS,
  imageHeaders: { 'User-Agent': H['User-Agent'] },
  popular: (page, o) => list(page, { ...o, order: 'followedCount' }),
  latest: (page, o) => list(page, { ...o, order: 'latestUploadedChapter' }),
  search: (q, page, o) => list(page, { ...o, q }),

  async details(id, { langs = LANGS } = {}) {
    const L = langs.filter((l) => LANGS.includes(l));
    const j = await http.json(`${API}/manga/${id}?${qs({ includes: ['cover_art', 'author'] })}`, { headers: H });
    const item = toItem(j.data, L);
    const a = j.data.attributes;
    const author = j.data.relationships.filter((r) => r.type === 'author').map((r) => r.attributes?.name).filter(Boolean).join(', ');
    const chapters = [];
    const seen = new Set();
    for (let offset = 0; offset < 3000; offset += 500) {
      const f = await http.json(`${API}/manga/${id}/feed?${qs({
        limit: 500, offset, translatedLanguage: L, 'order[chapter]': 'desc', 'order[volume]': 'desc',
        includeExternalUrl: 0, includeFuturePublishAt: 0, contentRating: ['safe', 'suggestive', 'erotica', 'pornographic'],
      })}`, { headers: H });
      for (const c of f.data) {
        const at = c.attributes;
        if (at.externalUrl || !at.pages) continue;
        const key = `${at.translatedLanguage}:${at.chapter ?? c.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const num = at.chapter != null && at.chapter !== '' ? parseFloat(at.chapter) : null;
        chapters.push({
          id: c.id, lang: at.translatedLanguage, number: Number.isFinite(num) ? num : null,
          title: [num != null ? `Ch. ${at.chapter}` : 'Oneshot', at.title].filter(Boolean).join(' – '),
          date: at.publishAt || '',
        });
      }
      if (offset + f.data.length >= f.total || !f.data.length) break;
    }
    chapters.sort((x, y) => (y.number ?? -1) - (x.number ?? -1) || (x.lang < y.lang ? -1 : 1));
    return {
      ...item, description: pickLang(a.description, [...L, 'en']), author,
      status: a.status || '', url: `https://mangadex.org/title/${id}`, chapters,
    };
  },

  async pages(chapterId) {
    const j = await http.json(`${API}/at-home/server/${chapterId}`, { headers: H });
    const { hash, data } = j.chapter;
    if (!data?.length) throw new Error('Bu bölümün sayfası yok');
    return data.map((f) => `${j.baseUrl}/data/${hash}/${f}`);
  },
};
