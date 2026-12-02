// Kalıcı durum (localStorage). Tek nesne, debounce'lu kayıt.
const KEY = 'webtoon-reader:v1';
const defaults = () => ({
  settings: { theme: 'auto', uiLang: 'tr', langs: ['tr', 'en', 'de'], genres: [], disabledSources: [], sourceSel: 'all', sort: 'popular', libSort: 'recent', autoUpdate: true, lastUpdateCheck: 0 },
  library: {},   // key -> {source,id,title,cover,addedAt,seenCount,latestCount,latestTitle,lastCheck}
  progress: {},  // key -> {chId,chTitle,idx,off,ts,read:{chId:1}}
  history: [],   // [{key,chId,chTitle,ts}]
  meta: {},      // key -> {source,id,title,cover}
  later: {},     // key -> {addedAt}  ('Sonra oku' listesi, takipten bağımsız)
});
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    const d = defaults();
    return s ? { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } } : d;
  } catch { return defaults(); }
}
export const state = load();
let timer;
export const save = () => {
  clearTimeout(timer);
  timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* dolu */ } }, 250);
};
window.addEventListener('pagehide', () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* */ } });
document.addEventListener('visibilitychange', () => { if (document.hidden) { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* */ } } });

export const keyOf = (source, id) => `${source}::${id}`;
export const splitKey = (k) => { const i = k.indexOf('::'); return { source: k.slice(0, i), id: k.slice(i + 2) }; };

export const setting = (k, v) => { state.settings[k] = v; save(); };
export const remember = (it) => { state.meta[keyOf(it.source, it.id)] = { source: it.source, id: it.id, title: it.title, cover: it.cover, langs: it.langs }; save(); };
export const metaOf = (key) => state.library[key] || state.meta[key];

export const inLibrary = (key) => !!state.library[key];
export function toggleLibrary(item, chaptersCount = 0) {
  const k = keyOf(item.source, item.id);
  if (state.library[k]) delete state.library[k];
  else state.library[k] = { source: item.source, id: item.id, title: item.title, cover: item.cover, langs: item.langs, addedAt: Date.now(), baseCount: chaptersCount || null, unread: 0, latestCount: chaptersCount, latestTitle: '', lastCheck: 0 };
  save();
  return !!state.library[k];
}

export function saveProgress(key, p) {
  const cur = state.progress[key] || { read: {} };
  state.progress[key] = { ...cur, ...p, ts: Date.now() };
  save();
}
export function markRead(key, chId) {
  const cur = state.progress[key] || { read: {} };
  cur.read = { ...(cur.read || {}), [chId]: 1 };
  state.progress[key] = cur;
  save();
}
export function pushHistory(key, chId, chTitle) {
  state.history = [{ key, chId, chTitle, ts: Date.now() }, ...state.history.filter((h) => h.key !== key)].slice(0, 200);
  save();
}
export const removeHistory = (key) => { state.history = state.history.filter((h) => h.key !== key); save(); };
export const inLater = (key) => !!state.later[key];
export function toggleLater(item) {
  const k = keyOf(item.source, item.id);
  if (state.later[k]) delete state.later[k];
  else { state.later[k] = { addedAt: Date.now() }; state.meta[k] = { ...(state.meta[k] || {}), source: item.source, id: item.id, title: item.title, cover: item.cover, langs: item.langs }; }
  save();
  return !!state.later[k];
}
// Okundu işaretleri
export const isRead = (key, chId) => !!state.progress[key]?.read?.[chId];
export function setRead(key, ids, on) {
  const cur = state.progress[key] || { read: {} };
  const read = { ...(cur.read || {}) };
  for (const id of ids) on ? (read[id] = 1) : delete read[id];
  state.progress[key] = { ...cur, read };
  save();
}
// Okunmamış sayısı: son okunan bölümden yeni olanlar (okunmuş işaretliler hariç); ilerleme yoksa eklemeden beri gelenler.
export function recalcUnread(key, chapters) {
  const e = state.library[key];
  if (!e) return;
  const p = state.progress[key];
  const read = p?.read || {};
  if (e.baseCount == null) e.baseCount = chapters.length;
  const i = p?.chId ? chapters.findIndex((c) => c.id === p.chId) : -1;
  e.unread = i >= 0 ? chapters.slice(0, i).filter((c) => !read[c.id]).length
    : Math.max(0, chapters.length - (e.baseCount ?? chapters.length));
  e.latestCount = chapters.length; e.latestTitle = chapters[0]?.title || '';
  save();
}
export const clearHistory = () => { state.history = []; save(); };
export const resetAll = () => { localStorage.removeItem(KEY); location.reload(); };

// Dışa / içe aktarma (kütüphane, geçmiş, sonra oku, okundu ve ilerleme)
export const exportData = () => JSON.stringify({ app: 'webtoon-reader', version: 1, exportedAt: new Date().toISOString(),
  library: state.library, history: state.history, later: state.later, progress: state.progress, meta: state.meta }, null, 1);
export function importData(text) {
  const d = JSON.parse(text);
  if (d.app !== 'webtoon-reader' || typeof d.library !== 'object') throw new Error('Geçersiz yedek dosyası');
  Object.assign(state.library, d.library || {});
  Object.assign(state.later, d.later || {});
  Object.assign(state.meta, d.meta || {});
  for (const [k, p] of Object.entries(d.progress || {})) {
    const cur = state.progress[k];
    state.progress[k] = !cur || (p.ts || 0) > (cur.ts || 0) ? { ...p, read: { ...(cur?.read || {}), ...(p.read || {}) } } : { ...cur, read: { ...(p.read || {}), ...(cur.read || {}) } };
  }
  const seen = new Set(state.history.map((h) => h.key));
  state.history = [...state.history, ...(d.history || []).filter((h) => !seen.has(h.key))].sort((a, b) => b.ts - a.ts).slice(0, 200);
  save();
  return { library: Object.keys(d.library || {}).length, later: Object.keys(d.later || {}).length, history: (d.history || []).length };
}
