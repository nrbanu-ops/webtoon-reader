import { h, clear, icon } from '../dom.js';
import { t, langName } from '../i18n.js';
import { state, setting, splitKey, metaOf } from '../store.js';
import { createFeed, enabledSources, targetSources } from '../api.js';
import { seriesCard, spinner, empty, chip } from './common.js';
import { GENRES, GENRE_LABELS } from '../genres.js';

export function openFilterSheet(onChange) {
  const sheet = h('div', { class: 'sheet-wrap', onclick: (e) => { if (e.target === sheet) close(); } });
  const close = () => { sheet.remove(); onChange?.(); };
  const body = h('div', { class: 'sheet' });
  const render = () => {
    clear(body).append(
      h('div', { class: 'sheet-head' }, h('b', null, t('filters')), h('button', { class: 'btn', onclick: close }, t('apply'))),
      h('h4', null, t('languages')), h('p', { class: 'hint' }, t('langHint')),
      h('div', { class: 'chips' }, ['tr', 'de', 'en'].map((l) => chip(langName(l), state.settings.langs.includes(l), () => {
        const s = new Set(state.settings.langs); s.has(l) ? s.delete(l) : s.add(l);
        setting('langs', [...s]); render();
      }))),
      h('h4', null, t('genres'), ' ', h('button', { class: 'link', onclick: () => { setting('genres', []); render(); } }, t('clear'))),
      h('div', { class: 'chips' }, GENRES.map((g) => chip(GENRE_LABELS[state.settings.uiLang]?.[g] || GENRE_LABELS.tr[g], state.settings.genres.includes(g), () => {
        const s = new Set(state.settings.genres); s.has(g) ? s.delete(g) : s.add(g);
        setting('genres', [...s]); render();
      }))));
  };
  render();
  sheet.append(body);
  document.body.append(sheet);
}

export function discoverView(root) {
  let feed, token = 0, q = '';
  const input = h('input', { type: 'search', placeholder: t('search'), class: 'search', enterkeyhint: 'search' });
  const sel = h('select', { class: 'sel', onchange: () => { setting('sourceSel', sel.value); reset(); } });
  const fillSel = () => {
    clear(sel).append(h('option', { value: 'all' }, t('all')), ...enabledSources().map((s) => h('option', { value: s.id }, s.name + (s.experimental ? ' *' : ''))));
    sel.value = enabledSources().some((s) => s.id === state.settings.sourceSel) ? state.settings.sourceSel : 'all';
  };
  const sortBtns = h('div', { class: 'seg' });
  const renderSort = () => clear(sortBtns).append(...['popular', 'latest'].map((m) =>
    h('button', { class: state.settings.sort === m ? 'on' : '', onclick: () => { setting('sort', m); renderSort(); reset(); } }, t(m))));
  const filterBtn = h('button', { class: 'iconbtn', 'aria-label': t('filters'), onclick: () => openFilterSheet(() => { fillBadge(); reset(); }) }, icon('filter'));
  const fbadge = h('span', { class: 'fb' });
  filterBtn.append(fbadge);
  const fillBadge = () => { const n = state.settings.genres.length + (state.settings.langs.length < 3 ? 1 : 0); fbadge.textContent = n || ''; fbadge.style.display = n ? '' : 'none'; };

  const cont = h('div', { class: 'continue-wrap' });
  const errs = h('div', { class: 'errs' });
  const grid = h('div', { class: 'grid' });
  const sentinel = h('div', { class: 'sentinel' });
  const status = h('div', { class: 'status' });

  const renderContinue = () => {
    clear(cont);
    const last = state.history[0];
    if (!last || q) return;
    const m = metaOf(last.key);
    if (!m) return;
    const { source, id } = splitKey(last.key);
    cont.append(h('a', { class: 'continue', href: `#/read/${encodeURIComponent(source)}/${encodeURIComponent(id)}/${encodeURIComponent(last.chId)}` },
      h('div', { class: 'ct-text' }, h('small', null, t('continue')), h('b', null, m.title), h('span', null, last.chTitle)),
      h('span', { class: 'play' }, icon('play'))));
  };

  async function more() {
    if (!feed || feed.done) { status.textContent = ''; return; }
    const my = token;
    status.replaceChildren(spinner());
    const res = await feed.next();
    if (!res || my !== token) return;
    const { items, errors } = res;
    for (const e of errors) errs.append(h('div', { class: 'warn' }, `${e.source}: ${e.message} ${t('sourceFail')}. ${t('othersOk')}`));
    for (const it of items) grid.append(seriesCard(it, { onclick: () => stash(it) }));
    status.textContent = '';
    if (!grid.children.length && feed.done) status.replaceChildren(empty(feed.empty ? (enabledSources().length ? t('noLangSource') : t('allSourcesOff')) : t('noResults')));
    else if (feed.done) status.textContent = '';
    else if (items.length < 6) more(); // az sonuç geldiyse devam et
  }
  const stash = (it) => { sessionStorage.setItem('wr:item', JSON.stringify(it)); };
  function reset() {
    token++;
    q = input.value.trim();
    clear(grid); clear(errs); status.textContent = '';
    renderContinue();
    feed = createFeed({ mode: state.settings.sort, q });
    more();
  }
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { input.blur(); reset(); } });
  input.addEventListener('search', reset);

  const obs = new IntersectionObserver((es) => { if (es[0].isIntersecting) more(); }, { rootMargin: '900px' });
  obs.observe(sentinel);

  root.__refresh = renderContinue;
  fillSel(); renderSort(); fillBadge();
  root.append(
    h('div', { class: 'topbar' }, input, filterBtn),
    h('div', { class: 'toolbar' }, sel, sortBtns),
    cont, errs, grid, status, sentinel);
  reset();
  return () => { obs.disconnect(); token++; };
}
