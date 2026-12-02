import { h, clear } from '../dom.js';
import { t, langName } from '../i18n.js';
import { state, setting, splitKey, metaOf } from '../store.js';
import { createFeed, enabledSources } from '../api.js';
import { seriesCard, spinner, empty, chip } from './common.js';
import { GENRES, GENRE_LABELS } from '../genres.js';
import { icon } from '../dom.js';

export function discoverView(root) {
  let feed, token = 0, q = '', timer;
  const input = h('input', { type: 'search', placeholder: t('search'), class: 'search', enterkeyhint: 'search' });
  const sel = h('select', { class: 'sel', onchange: () => { setting('sourceSel', sel.value); reset(); } });
  const fillSel = () => {
    clear(sel).append(h('option', { value: 'all' }, t('all')), ...enabledSources().map((s) => h('option', { value: s.id }, s.name + (s.experimental ? ' *' : ''))));
    sel.value = enabledSources().some((s) => s.id === state.settings.sourceSel) ? state.settings.sourceSel : 'all';
  };
  const sortBtns = h('div', { class: 'seg' });
  const renderSort = () => clear(sortBtns).append(...['popular', 'latest'].map((m) =>
    h('button', { class: state.settings.sort === m ? 'on' : '', onclick: () => { setting('sort', m); renderSort(); reset(); } }, t(m))));

  // Dil ve tür çipleri: tek dokunuş, kalıcı, küçük gecikmeyle listeyi yeniler
  const langRow = h('div', { class: 'chiprow langrow' });
  const genreRow = h('div', { class: 'chiprow genrerow' });
  const later = () => { clearTimeout(timer); timer = setTimeout(reset, 350); };
  const renderChips = () => {
    clear(langRow).append(...['tr', 'de', 'en'].map((l) => {
      const on = state.settings.langs.includes(l);
      return h('button', { class: 'chip lang' + (on ? ' on' : ''), 'aria-pressed': on, onclick: () => {
        const s = new Set(state.settings.langs);
        if (s.has(l)) { if (s.size === 1) return; s.delete(l); } else s.add(l);
        setting('langs', [...s]); renderChips(); later();
      }, title: langName(l), 'aria-label': langName(l) }, (on ? '✓ ' : '') + l.toUpperCase());
    }));
    const none = !state.settings.genres.length;
    const lab = (g) => GENRE_LABELS[state.settings.uiLang]?.[g] || GENRE_LABELS.tr[g];
    clear(genreRow).append(
      h('button', { class: 'chip' + (none ? ' on' : ''), onclick: () => { setting('genres', []); renderChips(); later(); } }, t('all')),
      ...GENRES.map((g) => {
        const on = state.settings.genres.includes(g);
        return h('button', { class: 'chip' + (on ? ' on' : ''), 'aria-pressed': on, onclick: () => {
          const s = new Set(state.settings.genres); s.has(g) ? s.delete(g) : s.add(g);
          setting('genres', [...s]); renderChips(); later();
        } }, lab(g));
      }));
  };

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

  const stash = (it) => { sessionStorage.setItem('wr:item', JSON.stringify(it)); };
  async function more() {
    if (!feed || feed.done) return;
    const my = token;
    status.replaceChildren(spinner());
    const res = await feed.next((part) => {
      if (my !== token) return;
      for (const e of part.errors) errs.append(h('div', { class: 'warn' },
        h('span', null, `${e.source}: ${e.message} — ${t('sourceFail')}. ${t('othersOk')}`),
        h('button', { class: 'link', onclick: (ev) => { ev.target.closest('.warn').remove(); reset(); } }, t('retry'))));
      for (const it of part.items) grid.append(seriesCard(it, { onclick: () => stash(it) }));
    });
    if (!res || my !== token) return;
    status.textContent = '';
    if (!grid.children.length && feed.done) {
      status.replaceChildren(empty(feed.empty ? (enabledSources().length ? t('noLangSource') : t('allSourcesOff')) : t('noResults')),
        h('button', { class: 'btn', onclick: reset }, t('retry')));
    } else if (!feed.done && res.total < 6) more();
  }
  function reset() {
    clearTimeout(timer);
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
  fillSel(); renderSort(); renderChips();
  root.append(
    h('div', { class: 'topbar' }, input),
    langRow, genreRow,
    h('div', { class: 'toolbar' }, sel, sortBtns),
    cont, errs, grid, status,
    h('div', { class: 'morewrap' }, h('button', { class: 'btn', onclick: more }, t('loadMore'))),
    sentinel);
  reset();
  return () => { obs.disconnect(); token++; };
}
