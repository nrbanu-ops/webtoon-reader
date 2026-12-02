import { h, clear, icon, timeAgo } from '../dom.js';
import { t } from '../i18n.js';
import { state, keyOf, splitKey, metaOf, clearHistory, setting, removeHistory, recalcUnread } from '../store.js';
import { sourceById } from '../sources/index.js';
import { activeLangs, getDetails } from '../api.js';
import { seriesCard, empty, coverImg, openMenu } from './common.js';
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
        recalcUnread(k, d.chapters);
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
  const tabs = h('div', { class: 'tabs2' });
  const tabNow = () => state.settings.libTab || 'follow';
  const render = () => {
    clear(grid);
    const nF = Object.keys(state.library).length, nL = Object.keys(state.later).length;
    clear(tabs).append(...[['follow', `Takip (${nF})`], ['later', `🕒 Sonra oku (${nL})`]].map(([m, lab]) =>
      h('button', { class: tabNow() === m ? 'on' : '', onclick: () => { setting('libTab', m); render(); } }, lab)));
    if (tabNow() === 'later') {
      clear(sortRow);
      const items = Object.entries(state.later).sort((a, b) => b[1].addedAt - a[1].addedAt).map(([k]) => metaOf(k)).filter(Boolean);
      if (!items.length) { grid.append(empty('Sonra okunacak seri yok. Kartlardaki ⋮ ya da uzun basma ile ekle.')); return; }
      for (const m of items) grid.append(seriesCard({ ...m, sourceName: sourceById(m.source)?.name || m.source }, { onchange: render }));
      return;
    }
    const mode = state.settings.libSort || 'recent';
    const newOf = (e) => e.unread || 0;
    const recent = (k, e) => state.progress[k]?.ts || e.addedAt;
    const entries = Object.entries(state.library).sort((a, b) =>
      mode === 'name' ? a[1].title.localeCompare(b[1].title)
        : mode === 'new' ? (newOf(b[1]) - newOf(a[1])) || (recent(b[0], b[1]) - recent(a[0], a[1]))
          : recent(b[0], b[1]) - recent(a[0], a[1]));
    clear(sortRow).append(...[['recent', 'sortRecent'], ['new', 'sortNew'], ['name', 'sortName']].map(([m, k]) =>
      h('button', { class: 'chip' + (mode === m ? ' on' : ''), onclick: () => { setting('libSort', m); render(); } }, t(k))));
    if (!entries.length) { grid.append(empty(t('emptyLib'))); return; }
    for (const [k, e] of entries) {
      const p = state.progress[k];
      const card = seriesCard({ ...e, sourceName: sourceById(e.source)?.name || e.source }, { badge: e.unread || 0, onchange: render });
      grid.append(h('div', { class: 'libitem' }, card,
        p?.chTitle && h('a', { class: 'resume', href: `#/read/${encodeURIComponent(e.source)}/${encodeURIComponent(e.id)}/${encodeURIComponent(p.chId)}` },
          icon('play'), ' ', h('span', null, p.chTitle)),
        e.error && h('div', { class: 'warn small' }, e.error)));
    }
  };
  const refresh = async (force) => {
    if (!Object.keys(state.library).length) return;
    status.textContent = t('checking');
    await checkUpdates(force, render);
    status.textContent = '';
    render();
  };
  root.append(h('div', { class: 'appbar' }, h('h2', null, t('library')), h('button', { class: 'iconbtn', onclick: () => refresh(true), 'aria-label': t('refresh') }, icon('refresh'))), tabs, status, sortRow, grid);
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
      list.append(h('div', { class: 'hrow' },
        h('a', { class: 'hlink', href: `#/read/${encodeURIComponent(source)}/${encodeURIComponent(id)}/${encodeURIComponent(e.chId)}` },
          coverImg(m.cover, source, 'hcover'),
          h('div', { class: 'hinfo' }, h('b', null, m.title), h('span', null, e.chTitle), h('small', null, `${timeAgo(e.ts)} · ${sourceById(source)?.name || source}`))),
        h('button', { class: 'hmore', 'aria-label': 'Menü', onclick: () => openMenu(m.title, [
          { label: 'Geçmişten sil', danger: true, run: () => { removeHistory(e.key); render(); } },
          { label: 'Seri sayfasını aç', run: () => { location.hash = `#/series/${encodeURIComponent(source)}/${encodeURIComponent(id)}`; } },
        ]) }, '⋮')));
    }
  };
  root.append(h('div', { class: 'appbar' }, h('h2', null, t('history')),
    h('button', { class: 'btn', onclick: () => { if (state.history.length && confirm(t('clearHistory') + '? ' + t('confirm'))) { clearHistory(); render(); } } }, t('clearHistory'))), list);
  render();
}
