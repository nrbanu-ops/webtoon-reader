// Genel Madara (WordPress "wp-manga") ayrıştırıcı. Yeni site = tek dosyada fabrika çağrısı.
import { http, abs } from '../http.js';
import { text, attr, imgSrc, normGenres, primaryName, lastNum, cleanTitle } from './_util.js';

const DEFAULT_GENRE = (g) => primaryName(g).replace(/[ ]/g, '-');
const ORDER = { popular: 'views', latest: 'latest' };

export default function madara(cfg) {
  const base = cfg.base.replace(/\/$/, '');
  const root = (cfg.root || base).replace(/\/$/, '');          // dil önekli kök (ör. /tr)
  const mp = cfg.mangaPath || 'manga';
  const H = cfg.headers || {};
  const genreSlug = (g) => (cfg.genreMap ? cfg.genreMap[g] : DEFAULT_GENRE(g));
  const refHeaders = { Referer: base + '/' };

  const cardParse = (doc) => {
    const items = [], seen = new Set();
    const cards = doc.querySelectorAll('.page-item-detail, .c-tabs-item__content, .manga-item, .popular-item-wrap');
    for (const c of cards) {
      const sel = ['.post-title a', 'h3 a', 'h5 a', 'h4 a', 'h2 a', `.item-summary a[href*="/${mp}/"]`, `a[href*="/${mp}/"]`];
      let a = null;
      for (const q of sel) { const e = c.querySelector(q); if (e && text(e)) { a = e; break; } }
      if (!a) continue;
      const href = abs(a.getAttribute('href'), base);
      const m = href.match(new RegExp('/' + mp + '/([^/]+)/?$'));
      if (!m || seen.has(m[1])) continue;
      seen.add(m[1]);
      const title = cleanTitle(text(a)) || attr(c.querySelector('img'), 'alt', 'title');
      items.push({
        id: m[1], title, cover: abs(imgSrc(c.querySelector('img')), base), langs: cfg.langs.slice(),
        genres: normGenres([...c.querySelectorAll('.mg_genres a, .genres a')].map(text)),
      });
    }
    return items;
  };

  async function list(page, { mode, genres = [], q = '' }) {
    let url;
    const order = mode ? ORDER[mode] : 'relevance';
    const g = genres.map(genreSlug).filter(Boolean);
    if (genres.length && !g.length) return { items: [], hasMore: false };
    if (q || g.length) {
      url = `${root}/page/${page}/?s=${encodeURIComponent(q)}&post_type=wp-manga` +
        g.map((x) => `&genre[]=${encodeURIComponent(x)}`).join('') + (g.length ? '&op=1' : '') + (mode ? `&m_orderby=${order}` : '');
    } else {
      url = `${root}/${mp}/page/${page}/?m_orderby=${order}`;
    }
    let doc;
    try { doc = await http.html(url, { headers: H }); } catch (e) {
      if (e.status === 404 && page > 1) return { items: [], hasMore: false }; // listenin sonu
      throw e;
    }
    const items = cardParse(doc);
    return { items, hasMore: items.length > 0 };
  }

  return {
    id: cfg.id, name: cfg.name, langs: cfg.langs, experimental: !!cfg.experimental, note: cfg.note || '',
    imageHeaders: refHeaders,
    popular: (page, o) => list(page, { ...o, mode: 'popular' }),
    latest: (page, o) => list(page, { ...o, mode: 'latest' }),
    search: (q, page, o) => list(page, { ...o, q }),

    async details(id) {
      const url = `${root}/${mp}/${id}/`;
      const doc = await http.html(url, { headers: H });
      let rows = [...doc.querySelectorAll('li.wp-manga-chapter')];
      if (!rows.length) {
        try {
          const d2 = await http.postHtml(url + 'ajax/chapters/', {}, { headers: { ...H, Referer: url } });
          rows = [...d2.querySelectorAll('li.wp-manga-chapter')];
        } catch { /* eski tema */ }
      }
      if (!rows.length) {
        const pid = attr(doc.querySelector('[data-post]'), 'data-post') || (doc.body?.className.match(/postid-(\d+)/) || [])[1];
        if (pid) {
          try {
            const d3 = await http.postHtml(`${base}/wp-admin/admin-ajax.php`, { action: 'manga_get_chapters', manga: pid }, { headers: { ...H, Referer: url } });
            rows = [...d3.querySelectorAll('li.wp-manga-chapter')];
          } catch { /* yoksay */ }
        }
      }
      const chapters = [];
      const seen = new Set();
      for (const li of rows) {
        const a = li.querySelector('a');
        const href = abs(a?.getAttribute('href'), base);
        const m = href.match(new RegExp('/' + mp + '/' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/([^/?#]+)'));
        if (!m || seen.has(m[1])) continue;
        seen.add(m[1]);
        const t = text(a);
        chapters.push({
          id: m[1], title: t, number: lastNum(t),
          date: text(li.querySelector('.chapter-release-date')) || attr(li.querySelector('.chapter-release-date img'), 'alt'),
        });
      }
      const genreLabels = [...doc.querySelectorAll('.genres-content a')].map(text);
      const summary = text(doc.querySelector('.summary__content, .description-summary, .manga-excerpt'));
      return {
        id, title: cleanTitle(text(doc.querySelector('.post-title h1, .post-title h3, h1'))),
        cover: abs(imgSrc(doc.querySelector('.summary_image img')) || attr(doc.querySelector('meta[property="og:image"]'), 'content'), base),
        description: summary, genres: normGenres(genreLabels), genreLabels,
        author: text(doc.querySelector('.author-content')),
        status: text(doc.querySelector('.post-status .post-content_item:last-child .summary-content')),
        url, langs: cfg.langs, chapters,
      };
    },

    async pages(chapterId, seriesId) {
      const url = `${root}/${mp}/${seriesId}/${chapterId}/`;
      let doc = await http.html(url + '?style=list', { headers: { ...H, Referer: base + '/' } });
      let imgs = [...doc.querySelectorAll('.reading-content img, .page-break img')];
      if (!imgs.length) imgs = [...doc.querySelectorAll('img.wp-manga-chapter-img')];
      const out = imgs.map((i) => abs(imgSrc(i), base)).filter(Boolean);
      if (!out.length) throw new Error('Bölüm sayfaları bulunamadı (kilitli veya koruma altında olabilir)');
      return out;
    },
  };
}
