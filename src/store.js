// Kalıcı durum (localStorage). Tek nesne, debounce'lu kayıt.
const KEY = 'webtoon-reader:v1';
const defaults = () => ({
  settings: { theme: 'auto', uiLang: 'tr', langs: ['tr', 'en', 'de'], genres: [], disabledSources: [], sourceSel: 'all', sort: 'popular' },
  library: {},   // key -> {source,id,title,cover,addedAt,seenCount,latestCount,latestTitle,lastCheck}
  progress: {},  // key -> {chId,chTitle,idx,off,ts,read:{chId:1}}
  history: [],   // [{key,chId,chTitle,ts}]
  meta: {},      // key -> {source,id,title,cover}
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
  else state.library[k] = { source: item.source, id: item.id, title: item.title, cover: item.cover, langs: item.langs, addedAt: Date.now(), seenCount: chaptersCount, latestCount: chaptersCount, latestTitle: '', lastCheck: 0 };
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
export const clearHistory = () => { state.history = []; save(); };
export const resetAll = () => { localStorage.removeItem(KEY); location.reload(); };
