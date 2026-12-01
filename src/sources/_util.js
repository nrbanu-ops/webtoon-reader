import { normGenres } from '../genres.js';

export const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
export const attr = (el, ...names) => {
  if (!el) return '';
  for (const n of names) { const v = el.getAttribute(n); if (v && v.trim()) return v.trim(); }
  return '';
};
// srcset'in ilk/son adayı
export const fromSrcset = (s) => {
  if (!s) return '';
  const parts = s.split(',').map((x) => x.trim().split(/\s+/)[0]).filter(Boolean);
  return parts[parts.length - 1] || '';
};
export const imgSrc = (img) =>
  attr(img, 'data-src', 'data-lazy-src', 'data-original', 'data-cfsrc') ||
  fromSrcset(attr(img, 'data-srcset', 'srcset')) ||
  (/^data:/.test(attr(img, 'src')) ? '' : attr(img, 'src'));

// Seçilen ortak türleri kaynak slug'larına çevirir. Hepsi desteksizse null döner (boş sonuç).
export function mapSelected(map, selected) {
  if (!selected || !selected.length) return [];
  const ok = selected.filter((g) => map[g]).map((g) => map[g]);
  return ok.length ? ok : null;
}
export const lastNum = (s) => {
  const m = String(s || '').match(/(\d+(?:[.,]\d+)?)(?!.*\d)/);
  return m ? parseFloat(m[1].replace(',', '.')) : null;
};
export { normGenres };
export { primaryName, normGenre } from '../genres.js';

export const pool = async (items, n, fn) => {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
};

// "Read Manhwa X", "X manga free", "HOT X" gibi site eklerini temizler
export const cleanTitle = (t) => String(t || '')
  .replace(/^(HOT|NEW|UP)\s+/i, '')
  .replace(/^Read\s+(Manhwa|Manhua|Manga)\s+/i, '')
  .replace(/\s+Read\s+(Manhwa|Manhua|Manga)$/i, '')
  .replace(/\s+manga\s+(free|net|online)$/i, '')
  .trim();
