import { h, clear, icon } from '../dom.js';
import { t, langName } from '../i18n.js';
import { state, keyOf, inLibrary, toggleLibrary, remember, inLater, toggleLater, setRead, recalcUnread } from '../store.js';
import { sourceById } from '../sources/index.js';
import { activeLangs, getDetails } from '../api.js';
import { coverImg, spinner, errorBox, openMenu, onLongPress } from './common.js';
import { GENRE_LABELS } from '../genres.js';

const fmtDate = (s) => { if (!s || !/^\d{4}-\d\d-\d\d/.test(s)) return s || ''; const d = new Date(s); return isNaN(d) ? s : d.toLocaleDateString(state.settings.uiLang === 'tr' ? 'tr-TR' : state.settings.uiLang === 'de' ? 'de-DE' : 'en-GB'); };

export function detailView(root, sourceId, id) {
  const src = sourceById(sourceId);
  const key = keyOf(sourceId, id);
  const body = h('div', { class: 'detail' });
  root.append(
    h('div', { class: 'appbar' }, h('button', { class: 'iconbtn', onclick: () => history.back() }, icon('back')), h('b', null, src?.name || sourceId)),
    body);
  if (!src) { body.append(errorBox('Kaynak bulunamadı: ' + sourceId)); return; }
  let cached = null;
  try { cached = JSON.parse(sessionStorage.getItem('wr:item')); } catch { /* */ }
  if (cached && (cached.id !== id || cached.source !== sourceId)) cached = null;

  const load = async (fresh = false) => {
    clear(body).append(spinner());
    try {
      const d = await getDetails(src, id, { fresh });
      const item = { source: sourceId, id, title: d.title || cached?.title || id, cover: d.cover || cached?.cover, langs: d.langs || cached?.langs || src.langs, sourceName: src.name };
      remember(item);
      recalcUnread(key, d.chapters);
      if (state.library[key]) { state.library[key].title = item.title; if (item.cover) state.library[key].cover = item.cover; }
      render(d, item);
    } catch (e) {
      clear(body).append(errorBox(`${src.name}: ${e.message}`, () => load(true)));
    }
  };

  function render(d, item) {
    const chs = d.chapters;
    const libBtn = h('button', { class: 'btn' }), laterBtn = h('button', { class: 'btn' });
    const paintBtns = () => {
      libBtn.className = 'btn ' + (inLibrary(key) ? 'on' : ''); libBtn.replaceChildren(icon('heart'), ' ', inLibrary(key) ? t('inLib') : t('addLib'));
      laterBtn.className = 'btn ' + (inLater(key) ? 'on' : ''); laterBtn.replaceChildren('🕒 ', inLater(key) ? 'Sonra okunacak' : 'Sonra oku');
    };
    libBtn.onclick = () => { toggleLibrary(item, chs.length); recalcUnread(key, chs); paintBtns(); };
    laterBtn.onclick = () => { toggleLater(item); paintBtns(); };
    const go = (c) => { location.hash = `#/read/${encodeURIComponent(sourceId)}/${encodeURIComponent(id)}/${encodeURIComponent(c.id)}`; };
    const list = h('div', { class: 'chlist' });
    const actions = h('div', { class: 'actions' });
    const paint = () => {
      const prog = state.progress[key];
      const read = prog?.read || {};
      const resumeId = prog?.chId && chs.some((c) => c.id === prog.chId) ? prog.chId : null;
      const first = chs[chs.length - 1];
      const nRead = chs.filter((c) => read[c.id]).length;
      clear(actions).append(
        chs.length > 0 && h('button', { class: 'btn primary', onclick: () => go(resumeId ? chs.find((c) => c.id === resumeId) : first) },
          icon('play'), ' ', resumeId ? `${t('continueBtn')}: ${prog.chTitle || ''}` : t('start')),
        libBtn, laterBtn,
        chs.length > 0 && h('button', { class: 'btn', onclick: () => openMenu(`${item.title} — ${nRead}/${chs.length} ${t('read')}`, [
          { label: '✓ Tümünü okundu yap', run: () => { setRead(key, chs.map((c) => c.id), true); recalcUnread(key, chs); paint(); } },
          { label: 'Tümünü okunmadı yap', run: () => { setRead(key, chs.map((c) => c.id), false); recalcUnread(key, chs); paint(); } },
        ]) }, '✓ ⋮'),
        d.url && h('a', { class: 'btn', href: d.url, target: '_blank', rel: 'noopener' }, '↗'));
      clear(list).append(...chs.map((c, i) => {
        const isRead = !!read[c.id];
        const menu = () => openMenu(c.title || c.id, [
          { label: isRead ? 'Okunmadı olarak işaretle' : '✓ Okundu olarak işaretle', run: () => { setRead(key, [c.id], !isRead); recalcUnread(key, chs); paint(); } },
          i < chs.length - 1 && { label: 'Bunun öncesini okundu yap', run: () => { setRead(key, chs.slice(i).map((x) => x.id), true); recalcUnread(key, chs); paint(); } },
          { label: 'Bundan sonrasını okunmadı yap', run: () => { setRead(key, chs.slice(0, i + 1).map((x) => x.id), false); recalcUnread(key, chs); paint(); } },
        ]);
        const row = h('a', {
          class: 'ch' + (isRead ? ' read' : '') + (c.id === prog?.chId ? ' cur' : ''),
          href: `#/read/${encodeURIComponent(sourceId)}/${encodeURIComponent(id)}/${encodeURIComponent(c.id)}`,
        }, h('span', { class: 'ch-t' }, c.title || c.id, c.lang && h('span', { class: 'tag lang' }, c.lang.toUpperCase())),
          h('span', { class: 'ch-r' }, h('span', { class: 'ch-d' }, isRead ? '✓ ' + t('read') : fmtDate(c.date)),
            h('button', { class: 'ch-more', 'aria-label': 'Menü', onclick: (e) => { e.preventDefault(); e.stopPropagation(); menu(); } }, '⋮')));
        onLongPress(row, menu);
        return row;
      }));
    };
    paintBtns(); paint();
    clear(body).append(
      h('div', { class: 'dhead' },
        coverImg(item.cover, sourceId, 'dcover'),
        h('div', { class: 'dinfo' },
          h('h2', null, item.title),
          d.author && h('div', { class: 'muted' }, d.author),
          d.status && h('div', { class: 'muted' }, d.status),
          h('div', { class: 'chips small' }, (d.genres || []).map((g) => h('span', { class: 'tag' }, GENRE_LABELS[state.settings.uiLang]?.[g] || g)),
            (item.langs || []).map((l) => h('span', { class: 'tag lang' }, l.toUpperCase()))))),
      actions,
      d.description && h('p', { class: 'desc' }, d.description.slice(0, 700)),
      h('h3', null, `${t('chapters')} (${chs.length})`),
      chs.length === 0 ? h('div', { class: 'empty' }, t('noChapters')) : list);
  }
  load();
}
