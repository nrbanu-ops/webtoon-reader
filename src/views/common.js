import { h, clear } from '../dom.js';
import { loadImage, needsLoader } from '../imgloader.js';
import { t, langName } from '../i18n.js';
import { keyOf, state, inLibrary, toggleLibrary, inLater, toggleLater } from '../store.js';

const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); e.target.__load?.(); }
}, { rootMargin: '400px' });

export function coverImg(url, source, cls = 'cover') {
  const img = h('img', { class: cls, alt: '', decoding: 'async', referrerpolicy: 'no-referrer' });
  img.onerror = () => img.classList.add('broken');
  if (!url) { img.classList.add('broken'); return img; }
  if (needsLoader(source)) {
    img.__load = () => loadImage(url, source).then((b) => { img.src = b; }, () => img.classList.add('broken'));
    io.observe(img);
  } else { img.loading = 'lazy'; img.src = url; }
  return img;
}

// Alttan açılan basit menü
export function openMenu(title, actions) {
  const wrap = h('div', { class: 'sheet-wrap', onclick: (e) => { if (e.target === wrap) wrap.remove(); } });
  wrap.append(h('div', { class: 'sheet menu' }, h('div', { class: 'menu-title' }, title),
    ...actions.filter(Boolean).map((a) => h('button', { class: 'menu-item' + (a.danger ? ' danger' : ''), onclick: () => { wrap.remove(); a.run(); } }, a.label)),
    h('button', { class: 'menu-item', onclick: () => wrap.remove() }, '✕')));
  document.body.append(wrap);
}
// Uzun basma (dokunmatik) ya da sağ tık
export function onLongPress(el, fn) {
  let tm = null, fired = false;
  const cancel = () => { clearTimeout(tm); tm = null; };
  el.addEventListener('touchstart', () => { fired = false; tm = setTimeout(() => { fired = true; fn(); }, 550); }, { passive: true });
  ['touchend', 'touchmove', 'touchcancel'].forEach((ev) => el.addEventListener(ev, cancel, { passive: true }));
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); fn(); });
  el.addEventListener('click', (e) => { if (fired) { e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
}
export function cardMenu(it, after) {
  const key = keyOf(it.source, it.id);
  openMenu(it.title, [
    { label: inLater(key) ? 'Sonra oku listesinden çıkar' : '🕒 Sonra oku', run: () => { toggleLater(it); after?.(); } },
    { label: inLibrary(key) ? 'Kütüphaneden çıkar' : '♥ Kütüphaneye ekle', run: () => { toggleLibrary(it, 0); after?.(); } },
  ]);
}

export function seriesCard(it, { badge = 0, onclick, onchange } = {}) {
  const key = keyOf(it.source, it.id);
  const lang = it.langs?.length ? it.langs : [];
  const a = h('a', { class: 'card', href: `#/series/${encodeURIComponent(it.source)}/${encodeURIComponent(it.id)}`, onclick },
    h('div', { class: 'thumb' },
      coverImg(it.cover, it.source),
      badge > 0 && h('span', { class: 'badge new' }, `${badge} ${t('newCh')}`),
      h('span', { class: 'badge src' }, (it.sourceName || '').slice(0, 14)),
      lang.length > 0 && h('span', { class: 'badge lang' }, lang.slice(0, 3).join(' ').toUpperCase()),
      state.progress[key] && h('span', { class: 'badge prog' }, '▶'),
    ),
    h('div', { class: 'ctitle' }, it.title),
    h('button', { class: 'cmore', 'aria-label': 'Menü', onclick: (e) => { e.preventDefault(); e.stopPropagation(); cardMenu(it, onchange); } }, '⋮'));
  onLongPress(a, () => cardMenu(it, onchange));
  if (inLater(key)) a.querySelector('.thumb').append(h('span', { class: 'badge later' }, '🕒'));
  return a;
}

export const spinner = () => h('div', { class: 'spin' }, t('loading'));
export const empty = (msg) => h('div', { class: 'empty' }, msg);
export const errorBox = (msg, retry) => h('div', { class: 'errbox' }, h('p', null, msg), retry && h('button', { class: 'btn', onclick: retry }, t('retry')));

export const chip = (label, on, onclick) => h('button', { class: 'chip' + (on ? ' on' : ''), onclick }, label);
export { clear, h };
