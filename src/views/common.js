import { h, clear } from '../dom.js';
import { loadImage, needsLoader } from '../imgloader.js';
import { t, langName } from '../i18n.js';
import { keyOf, state } from '../store.js';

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

export function seriesCard(it, { badge = 0, onclick } = {}) {
  const key = keyOf(it.source, it.id);
  const lang = it.langs?.length ? it.langs : [];
  return h('a', { class: 'card', href: `#/series/${encodeURIComponent(it.source)}/${encodeURIComponent(it.id)}`, onclick },
    h('div', { class: 'thumb' },
      coverImg(it.cover, it.source),
      badge > 0 && h('span', { class: 'badge new' }, `${badge} ${t('newCh')}`),
      h('span', { class: 'badge src' }, (it.sourceName || '').slice(0, 14)),
      lang.length > 0 && h('span', { class: 'badge lang' }, lang.slice(0, 3).join(' ').toUpperCase()),
      state.progress[key] && h('span', { class: 'badge prog' }, '▶'),
    ),
    h('div', { class: 'ctitle' }, it.title));
}

export const spinner = () => h('div', { class: 'spin' }, t('loading'));
export const empty = (msg) => h('div', { class: 'empty' }, msg);
export const errorBox = (msg, retry) => h('div', { class: 'errbox' }, h('p', null, msg), retry && h('button', { class: 'btn', onclick: retry }, t('retry')));

export const chip = (label, on, onclick) => h('button', { class: 'chip' + (on ? ' on' : ''), onclick }, label);
export { clear, h };
