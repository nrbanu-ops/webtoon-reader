import { h, clear, icon } from '../dom.js';
import { t } from '../i18n.js';
import { state, keyOf, saveProgress, markRead, pushHistory, metaOf, remember } from '../store.js';
import { sourceById } from '../sources/index.js';
import { activeLangs } from '../api.js';
import { loadImage } from '../imgloader.js';
import { spinner, errorBox } from './common.js';

export function readerView(root, sourceId, seriesId, chId) {
  const src = sourceById(sourceId);
  const key = keyOf(sourceId, seriesId);
  const bars = h('div', { class: 'rbars' });
  const strip = h('div', { class: 'strip' });
  const wrap = h('div', { class: 'reader' });
  const top = h('div', { class: 'rtop' });
  const bottom = h('div', { class: 'rbottom' });
  wrap.append(top, strip, bottom);
  root.append(wrap);
  let disposed = false, chapters = [], cur = null, pages = [], imgs = [], restoreDone = false, readMarked = false;

  const toggleBars = () => wrap.classList.toggle('hide-bars');
  strip.addEventListener('click', (e) => { if (!e.target.closest('.imgfail, button, a')) toggleBars(); });

  const nav = (c) => { if (c) location.replace(`#/read/${encodeURIComponent(sourceId)}/${encodeURIComponent(seriesId)}/${encodeURIComponent(c.id)}`); };

  async function init() {
    strip.replaceChildren(spinner());
    try {
      const d = await src.details(seriesId, { langs: activeLangs() });
      chapters = d.chapters;
      remember({ source: sourceId, id: seriesId, title: d.title, cover: d.cover, langs: d.langs });
      cur = chapters.find((c) => c.id === chId) || { id: chId, title: chId };
      await loadChapter(d);
    } catch (e) {
      if (!disposed) strip.replaceChildren(errorBox(`${src.name}: ${e.message}`, init));
    }
  }

  async function loadChapter(d) {
    const idx = chapters.findIndex((c) => c.id === cur.id);
    const next = idx > 0 ? chapters[idx - 1] : null;   // liste yeni -> eski sıralı
    const prev = idx >= 0 && idx < chapters.length - 1 ? chapters[idx + 1] : null;
    const meta = metaOf(key);
    clear(top).append(
      h('button', { class: 'iconbtn', onclick: () => history.back() }, icon('back')),
      h('div', { class: 'rtitle' }, h('b', null, meta?.title || d.title), h('small', null, cur.title || '')));
    clear(bottom).append(
      h('button', { class: 'btn', disabled: !prev, onclick: () => nav(prev) }, '‹ ', t('prev')),
      h('span', { class: 'pgind' }, ''),
      h('button', { class: 'btn', disabled: !next, onclick: () => nav(next) }, t('next'), ' ›'));
    const ind = bottom.querySelector('.pgind');
    try {
      pages = await src.pages(cur.id, seriesId);
    } catch (e) { strip.replaceChildren(errorBox(`${t('noPages')}: ${e.message}`, () => loadChapter(d))); return; }
    if (disposed) return;
    pushHistory(key, cur.id, cur.title);
    saveProgress(key, { chId: cur.id, chTitle: cur.title });
    const saved = state.progress[key];
    const resume = saved && saved.chId === cur.id && saved.idx != null ? saved : null;

    strip.replaceChildren();
    imgs = pages.map((url, i) => {
      const box = h('div', { class: 'pg', 'data-i': i });
      box.__url = url;
      strip.append(box);
      return box;
    });
    const endCard = h('div', { class: 'endcard' },
      h('p', null, t('chapterEnd')),
      next ? h('button', { class: 'btn primary', onclick: () => nav(next) }, t('next') + ' ›') : h('p', { class: 'muted' }, t('nothingNext')),
      h('button', { class: 'btn', onclick: () => history.back() }, t('back')));
    strip.append(endCard);

    const load = (box, priority) => {
      if (box.__state) return Promise.resolve();
      box.__state = 'loading';
      box.classList.add('loading');
      return loadImage(box.__url, sourceId, { priority }).then((b) => {
        const img = h('img', { src: b, alt: '', decoding: 'async', draggable: 'false' });
        return new Promise((res) => { img.onload = res; img.onerror = res; box.replaceChildren(img); box.__state = 'done'; box.classList.remove('loading'); box.style.minHeight = ''; });
      }, () => {
        box.__state = null; box.classList.remove('loading');
        box.replaceChildren(h('button', { class: 'imgfail', onclick: () => { box.replaceChildren(); load(box, true); } }, t('imgFail')));
      });
    };
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) load(e.target); }, { root: wrap, rootMargin: '1800px 0px' });
    imgs.forEach((b) => io.observe(b));
    cleanup.push(() => io.disconnect());

    // Kaldığın yer: önce hedefe kadar olan resimleri yükle, sonra kaydır
    if (resume && resume.idx > 0) {
      const target = Math.min(resume.idx, imgs.length - 1);
      for (let i = 0; i <= target && !disposed; i++) await load(imgs[i], true);
      const b = imgs[target];
      wrap.scrollTop = b.offsetTop + (resume.off || 0) * b.offsetHeight;
    } else if (resume) { wrap.scrollTop = resume.off ? imgs[0].offsetTop + resume.off * imgs[0].offsetHeight : 0; }
    else wrap.scrollTop = 0;
    restoreDone = true;

    let tick = null;
    const onScroll = () => {
      if (tick || !restoreDone) return;
      tick = setTimeout(() => {
        tick = null;
        const y = wrap.scrollTop + 4;
        let i = 0;
        for (let k = 0; k < imgs.length; k++) { if (imgs[k].offsetTop <= y) i = k; else break; }
        const b = imgs[i];
        const off = b.offsetHeight ? Math.min(1, Math.max(0, (y - b.offsetTop) / b.offsetHeight)) : 0;
        saveProgress(key, { chId: cur.id, chTitle: cur.title, idx: i, off });
        ind.textContent = `${i + 1}/${imgs.length}`;
        const frac = (wrap.scrollTop + wrap.clientHeight) / wrap.scrollHeight;
        if (!readMarked && (frac > 0.9 || i >= imgs.length - 1)) { readMarked = true; markRead(key, cur.id); }
      }, 400);
    };
    wrap.addEventListener('scroll', onScroll, { passive: true });
    cleanup.push(() => wrap.removeEventListener('scroll', onScroll));
    onScroll();
  }

  const cleanup = [];
  init();
  return () => { disposed = true; cleanup.forEach((f) => f()); };
}
