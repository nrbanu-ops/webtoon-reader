import { h, clear, icon, timeAgo } from '../dom.js';
import { t } from '../i18n.js';
import { state, keyOf, splitKey, metaOf, clearHistory, setting } from '../store.js';
import { sourceById } from '../sources/index.js';
import { activeLangs, getDetails } from '../api.js';
import { seriesCard, empty, coverImg } from './common.js';
import { pool } from '../sources/_util.js';

let checking = false;
export async function checkUpdates(force, onProgress) {
  if (checking) return;
  checking = true;
  try {
    const entries = Object.entries(state.library).filter(([, e]) => force || Date.now() - (e.lastCheck || 0) > 20 * 60 * 1000);
    await pool(entries, 3, async ([k, e]) => {
      const src = sourceById(e.source);
      if (!src) return;
      try {
        const d = await getDetails(src, e.id, { fresh: true });
        e.latestCount = d.chapters.length; e.latestTitle = d.chapters[0]?.title || '';
        if (!e.seenCount) e.seenCount = e.latestCount;
        e.lastCheck = Date.now();
        e.error = '';
      } catch (err) { e.error = err.message; }
      onProgress?.();
    });
  } finally { checking = false; }
}

export function libraryView(root) {
  const grid = h('div', { class: 'grid' });
  const status = h('div', { class: 'status' });
  const sortRow = h('div', { class: 'chiprow' });
  const render = () => {
    clear(grid);
    const mode = state.settings.libSort || 'recent';
    const newOf = (e) => Math.max(0, (e.latestCount || 0) - (e.seenCount || 0));
    const recent = (k, e) => state.progress[k]?.ts || e.addedAt;
    const entries = Object.entries(state.library).sort((a, b) =>
      mode === 'name' ? a[1].title.localeCompare(b[1].title)
        : mode === 'new' ? (newOf(b[1]) - newOf(a[1])) || (recent(b[0], b[1]) - recent(a[0], a[1]))
          : recent(b[0], b[1]) - recent(a[0], a[1]));
    clear(sortRow).append(...[['recent', 'sortRecent'], ['new', 'sortNew'], ['name', 'sortName']].map(([m, k]) =>
      h('button', { class: 'chip' + (mode === m ? ' on' : ''), onclick: () => { setting('libSort', m); render(); } }, t(k))));
    if (!entries.length) { grid.append(empty(t('emptyLib'))); return; }
    for (const [k, e] of entries) {
      const nNew = Math.max(0, (e.latestCount || 0) - (e.seenCount || 0));
      const p = state.progress[k];
      const card = seriesCard({ ...e, sourceName: sourceById(e.source)?.name || e.source }, { badge: nNew });
      const wrap = h('div', { class: 'libitem' }, card,
        p?.chTitle && h('a', { class: 'resume', href: `#/read/${encodeURIComponent(e.source)}/${encodeURIComponent(e.id)}/${encodeURIComponent(p.chId)}` },
          icon('play'), ' ', h('span', null, p.chTitle)),
        e.error && h('div', { class: 'warn small' }, e.error));
      grid.append(wrap);
    }
  };
  const refresh = async (force) => {
    if (!Object.keys(state.library).length) return;
    status.textContent = t('checking');
    await checkUpdates(force, render);
    status.textContent = '';
    render();
  };
  root.append(h('div', { class: 'appbar' }, h('h2', null, t('library')), h('button', { class: 'iconbtn', onclick: () => refresh(true), 'aria-label': t('refresh') }, icon('refresh'))), status, sortRow, grid);
  render();
  refresh(false);
}

export function historyView(root) {
  const list = h('div', { class: 'hist' });
  const render = () => {
    clear(list);
    if (!state.history.length) { list.append(empty(t('emptyHist'))); return; }
    for (const e of state.history) {
      const m = metaOf(e.key); if (!m) continue;
      const { source, id } = splitKey(e.key);
      const prog = state.progress[e.key];
      list.append(h('a', { class: 'hrow', href: `#/read/${encodeURIComponent(source)}/${encodeURIComponent(id)}/${encodeURIComponent(e.chId)}` },
        coverImg(m.cover, source, 'hcover'),
        h('div', { class: 'hinfo' }, h('b', null, m.title), h('span', null, e.chTitle), h('small', null, `${timeAgo(e.ts)} · ${sourceById(source)?.name || source}`)),
        h('span', { class: 'play' }, icon('play'))));
    }
  };
  root.append(h('div', { class: 'appbar' }, h('h2', null, t('history')),
    h('button', { class: 'btn', onclick: () => { clearHistory(); render(); } }, t('clearHistory'))), list);
  render();
}
