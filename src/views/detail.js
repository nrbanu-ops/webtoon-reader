import { h, clear, icon } from '../dom.js';
import { t, langName } from '../i18n.js';
import { state, keyOf, inLibrary, toggleLibrary, remember, saveProgress } from '../store.js';
import { sourceById } from '../sources/index.js';
import { activeLangs, getDetails } from '../api.js';
import { coverImg, spinner, errorBox, chip } from './common.js';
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
      if (state.library[key]) {
        const lib = state.library[key];
        lib.seenCount = d.chapters.length; lib.latestCount = d.chapters.length; lib.latestTitle = d.chapters[0]?.title || '';
        lib.title = item.title; if (item.cover) lib.cover = item.cover;
      }
      render(d, item);
    } catch (e) {
      clear(body).append(errorBox(`${src.name}: ${e.message}`, () => load(true)));
    }
  };

  function render(d, item) {
    const prog = state.progress[key];
    const read = prog?.read || {};
    const chs = d.chapters;
    const libBtn = h('button', { class: 'btn ' + (inLibrary(key) ? 'on' : ''), onclick: () => {
      const on = toggleLibrary(item, chs.length);
      libBtn.className = 'btn ' + (on ? 'on' : ''); libBtn.replaceChildren(icon('heart'), ' ', on ? t('inLib') : t('addLib'));
    } }, icon('heart'), ' ', inLibrary(key) ? t('inLib') : t('addLib'));
    const resumeId = prog?.chId && chs.some((c) => c.id === prog.chId) ? prog.chId : null;
    const first = chs[chs.length - 1];
    const go = (c) => { location.hash = `#/read/${encodeURIComponent(sourceId)}/${encodeURIComponent(id)}/${encodeURIComponent(c.id)}`; };
    clear(body).append(
      h('div', { class: 'dhead' },
        coverImg(item.cover, sourceId, 'dcover'),
        h('div', { class: 'dinfo' },
          h('h2', null, item.title),
          d.author && h('div', { class: 'muted' }, d.author),
          d.status && h('div', { class: 'muted' }, d.status),
          h('div', { class: 'chips small' }, (d.genres || []).map((g) => h('span', { class: 'tag' }, GENRE_LABELS[state.settings.uiLang]?.[g] || g)),
            (item.langs || []).map((l) => h('span', { class: 'tag lang' }, l.toUpperCase()))))),
      h('div', { class: 'actions' },
        chs.length > 0 && h('button', { class: 'btn primary', onclick: () => go(resumeId ? chs.find((c) => c.id === resumeId) : first) },
          icon('play'), ' ', resumeId ? `${t('continueBtn')}: ${prog.chTitle || ''}` : t('start')),
        libBtn,
        d.url && h('a', { class: 'btn', href: d.url, target: '_blank', rel: 'noopener' }, '↗')),
      d.description && h('p', { class: 'desc' }, d.description.slice(0, 700)),
      h('h3', null, `${t('chapters')} (${chs.length})`),
      chs.length === 0 ? h('div', { class: 'empty' }, t('noChapters')) :
        h('div', { class: 'chlist' }, chs.map((c) => h('a', {
          class: 'ch' + (read[c.id] ? ' read' : '') + (c.id === prog?.chId ? ' cur' : ''),
          href: `#/read/${encodeURIComponent(sourceId)}/${encodeURIComponent(id)}/${encodeURIComponent(c.id)}`,
        }, h('span', { class: 'ch-t' }, c.title || c.id, c.lang && h('span', { class: 'tag lang' }, c.lang.toUpperCase())),
          h('span', { class: 'ch-d' }, read[c.id] ? '✓ ' + t('read') : fmtDate(c.date))))));
  }
  load();
}
