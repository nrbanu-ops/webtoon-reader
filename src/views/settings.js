import { h, clear } from '../dom.js';
import { t, langName } from '../i18n.js';
import { state, setting, clearHistory, resetAll, exportData, importData } from '../store.js';
import { checkForUpdate, isNative, BUILD, openDownload } from '../update.js';
import { allSources } from '../sources/index.js';
import { chip } from './common.js';

export const applyTheme = () => {
  const th = state.settings.theme;
  document.documentElement.dataset.theme = th === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : th;
};

export function settingsView(root, rerender) {
  const body = h('div', { class: 'settings' });
  const msg = (m) => { const el = body.querySelector('.bk-msg'); if (el) el.textContent = m; };
  async function doExport() {
    const json = exportData();
    const name = `webtoon-okuyucu-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    try {
      if (isNative()) {
        const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
        const { Share } = await import('@capacitor/share');
        const r = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
        await Share.share({ title: name, url: r.uri });
      } else {
        const a = h('a', { href: URL.createObjectURL(new Blob([json], { type: 'application/json' })), download: name });
        document.body.append(a); a.click(); a.remove();
      }
      msg('Dışa aktarıldı.');
    } catch (e) { msg('Dışa aktarılamadı: ' + e.message); }
  }
  function doImport(text) {
    try { const r = importData(text); msg(`İçe aktarıldı: ${r.library} takip, ${r.later} sonra oku, ${r.history} geçmiş.`); }
    catch (e) { msg('İçe aktarılamadı: ' + e.message); }
  }
  const render = () => {
    clear(body).append(
      h('h4', null, t('theme')),
      h('div', { class: 'chips' }, ['auto', 'dark', 'light'].map((m) => chip(t(m), state.settings.theme === m, () => { setting('theme', m); applyTheme(); render(); }))),
      h('h4', null, t('uiLang')),
      h('div', { class: 'chips' }, [['tr', 'Türkçe'], ['de', 'Deutsch'], ['en', 'English']].map(([l, n]) => chip(n, state.settings.uiLang === l, () => { setting('uiLang', l); rerender(); }))),
      h('h4', null, t('languages')), h('p', { class: 'hint' }, t('langHint')),
      h('div', { class: 'chips' }, ['tr', 'de', 'en'].map((l) => chip(langName(l), state.settings.langs.includes(l), () => {
        const s = new Set(state.settings.langs); s.has(l) ? s.delete(l) : s.add(l); setting('langs', [...s]); render();
      }))),
      h('h4', null, t('sources')), h('p', { class: 'hint' }, t('sourcesHint')),
      h('div', { class: 'srclist' }, allSources.map((s) => {
        const off = state.settings.disabledSources.includes(s.id);
        return h('label', { class: 'srcrow' },
          h('div', null, h('b', null, s.name), s.experimental && h('span', { class: 'tag' }, t('experimental')),
            h('small', null, s.langs.map((l) => l.toUpperCase()).join(' · '), s.note ? ' · ' + s.note : '')),
          h('input', { type: 'checkbox', checked: !off || null, onchange: (e) => {
            const d = new Set(state.settings.disabledSources); e.target.checked ? d.delete(s.id) : d.add(s.id);
            setting('disabledSources', [...d]);
          } }));
      })),
      h('h4', null, 'Güncelleme'),
      h('label', { class: 'srcrow' }, h('div', null, h('b', null, 'Açılışta güncellemeyi kontrol et'), h('small', null, 'Günde en fazla bir kez (yalnızca APK)')),
        h('input', { type: 'checkbox', checked: state.settings.autoUpdate || null, onchange: (e) => setting('autoUpdate', e.target.checked) })),
      h('div', { class: 'setrow' }, h('button', { class: 'btn', onclick: async (e) => {
        const out = e.target.closest('.setrow').querySelector('.upd-msg');
        if (!isNative()) { out.textContent = 'Güncelleme denetimi yalnızca Android uygulamasında çalışır.'; return; }
        out.textContent = t('loading');
        const r = await checkForUpdate({ manual: true });
        window.__showUpdate?.(r);
        out.textContent = r.status === 'available' ? `Yeni sürüm var (${r.build}). Üstteki çubuktan indir.`
          : r.status === 'current' ? 'Uygulama güncel.' : 'Kontrol edilemedi' + (r.message ? ` (${r.message})` : '');
      } }, 'Güncellemeleri kontrol et'), h('span', { class: 'upd-msg hint' }, '')),
      h('h4', null, 'Yedek'),
      h('p', { class: 'hint' }, 'Kütüphane, geçmiş, sonra oku, okundu ve ilerleme verisini JSON olarak dışa/içe aktar.'),
      h('div', { class: 'setrow' },
        h('button', { class: 'btn', onclick: doExport }, 'Dışa aktar'),
        h('label', { class: 'btn' }, 'İçe aktar (dosya)', h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async (e) => {
          const f = e.target.files[0]; if (!f) return; doImport(await f.text()); } })),
        h('span', { class: 'bk-msg hint' }, '')),
      h('textarea', { class: 'bk-paste', placeholder: 'Ya da yedek JSON\'unu buraya yapıştır', rows: 3 }),
      h('button', { class: 'btn', onclick: () => doImport(body.querySelector('.bk-paste').value) }, 'Yapıştırılanı içe aktar'),
      h('h4', null, t('data')),
      h('div', { class: 'chips' },
        h('button', { class: 'btn', onclick: () => { if (confirm(t('confirm'))) { clearHistory(); } } }, t('clearHistory')),
        h('button', { class: 'btn danger', onclick: () => { if (confirm(t('confirm'))) resetAll(); } }, t('clearAll'))),
      h('p', { class: 'hint about' }, t('about')),
      h('p', { class: 'hint' }, 'Webtoon Okuyucu v' + (typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev') + (BUILD ? ` (derleme ${BUILD})` : '')));
  };
  root.append(h('div', { class: 'appbar' }, h('h2', null, t('settings'))), body);
  render();
}
