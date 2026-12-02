import { h, clear, icon } from '../dom.js';
import { t } from '../i18n.js';
import { state, keyOf, saveProgress, markRead, pushHistory, metaOf, remember, recalcUnread } from '../store.js';
import { sourceById } from '../sources/index.js';
import { activeLangs, getDetails } from '../api.js';
import { loadImage } from '../imgloader.js';
import { spinner, errorBox } from './common.js';

function commentsSection(src, chId, seriesId) {
  const list = h('div', { class: 'cm-list' });
  const more = h('button', { class: 'btn', hidden: true }, t('loadMore'));
  const msg = h('div', { class: 'cm-msg' });
  const box = h('div', { class: 'cm-body', hidden: true }, list, msg, more);
  let cursor = 0, started = false, busy = false;
  const load = async () => {
    if (busy) return; busy = true; more.hidden = true;
    msg.textContent = t('loading');
    try {
      const r = await src.comments(chId, seriesId, cursor);
      for (const c of r.items) list.append(h('div', { class: 'cm cm-d' + c.depth },
        c.avatar ? h('img', { class: 'cm-av', src: c.avatar, alt: '', referrerpolicy: 'no-referrer', loading: 'lazy' }) : h('span', { class: 'cm-av' }),
        h('div', { class: 'cm-main' }, h('div', { class: 'cm-head' }, h('b', null, c.author), h('small', null, c.date)), h('p', null, c.text))));
      cursor = r.next; msg.textContent = list.children.length ? '' : t('noComments');
      more.hidden = !r.hasMore;
    } catch (e) { msg.textContent = `${t('commentsFail')}: ${e.message}`; more.hidden = false; more.textContent = t('retry'); }
    busy = false;
  };
  more.addEventListener('click', load);
  const head = h('button', { class: 'cm-toggle', onclick: () => {
    box.hidden = !box.hidden;
    head.classList.toggle('open', !box.hidden);
    if (!box.hidden && !started) { started = true; load(); }
  } }, t('comments'), ' ▾');
  return h('section', { class: 'comments' }, head, box);
}

export function readerView(root, sourceId, seriesId, chId) {
  const src = sourceById(sourceId);
  const key = keyOf(sourceId, seriesId);
  const bars = h('div', { class: 'rbars' });
  const strip = h('div', { class: 'strip' });
  const wrap = h('div', { class: 'reader' });
  const top = h('div', { class: 'rtop' });
  const bottom = h('div', { class: 'rbottom' });
  const jump = (end) => {
    if (!end) { wrap.scrollTo({ top: 0 }); return; }
    // Tembel yüklenen resimler yüksekliği değiştirir: birkaç kez sona git
    let n = 0;
    const go = () => { wrap.scrollTop = wrap.scrollHeight; if (++n < 4) setTimeout(go, 350); };
    go();
  };
  const fab = h('div', { class: 'fab' },
    h('button', { 'aria-label': 'En üste', onclick: () => jump(false) }, '⤒'),
    h('button', { 'aria-label': 'En alta', onclick: () => jump(true) }, '⤓'));
  wrap.append(top, strip, bottom, fab);
  root.append(wrap);
  let disposed = false, chapters = [], cur = null, pages = [], imgs = [], restoreDone = false, readMarked = false;

  const toggleBars = () => wrap.classList.toggle('hide-bars');
  strip.addEventListener('click', (e) => { if (!e.target.closest('.imgfail, button, a')) toggleBars(); });

  const nav = (c) => { if (c) location.replace(`#/read/${encodeURIComponent(sourceId)}/${encodeURIComponent(seriesId)}/${encodeURIComponent(c.id)}`); };

  async function init() {
    strip.replaceChildren(spinner());
    try {
      const d = await getDetails(src, seriesId);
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
      h('div', { class: 'rtitle' }, h('b', null, meta?.title || d.title), h('small', null, cur.title || '')),
      h('button', { class: 'iconbtn', 'aria-label': t('prev'), disabled: !prev, onclick: () => nav(prev) }, '‹'),
      h('button', { class: 'iconbtn', 'aria-label': t('next'), disabled: !next, onclick: () => nav(next) }, '›'));
    clear(bottom).append(
      h('button', { class: 'btn', disabled: !prev, onclick: () => nav(prev) }, '‹ ', t('prev')),
      h('span', { class: 'pgind' }, ''),
      h('button', { class: 'btn', disabled: !next, onclick: () => nav(next) }, t('next'), ' ›'));
    const ind = bottom.querySelector('.pgind');
    try {
      pages = await src.pages(cur.id, seriesId);
    } catch (e) { strip.replaceChildren(errorBox(`${t('noPages')}: ${e.message}`, () => loadChapter(d))); return; }
    if (disposed) return;
    const saved = state.progress[key];
    // Yalnızca aynı bölümde kaydedilmiş, bitmemiş bir konum varsa oradan devam et; aksi halde en üstten başla.
    const finished = saved && saved.idx >= pages.length - 1 && (saved.off || 0) > 0.8;
    const resume = saved && saved.chId === cur.id && saved.idx != null && !finished ? saved : null;
    pushHistory(key, cur.id, cur.title);
    saveProgress(key, { chId: cur.id, chTitle: cur.title, ...(resume ? {} : { idx: 0, off: 0 }) });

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
    if (typeof src.comments === 'function') endCard.after(commentsSection(src, cur.id, seriesId));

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
        if (!readMarked && (frac > 0.9 || i >= imgs.length - 1)) { readMarked = true; markRead(key, cur.id); recalcUnread(key, chapters); }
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
