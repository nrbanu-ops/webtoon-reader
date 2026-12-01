import { h, clear } from '../dom.js';
import { t, langName } from '../i18n.js';
import { state, setting, clearHistory, resetAll } from '../store.js';
import { allSources } from '../sources/index.js';
import { chip } from './common.js';

export const applyTheme = () => {
  const th = state.settings.theme;
  document.documentElement.dataset.theme = th === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : th;
};

export function settingsView(root, rerender) {
  const body = h('div', { class: 'settings' });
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
      h('h4', null, t('data')),
      h('div', { class: 'chips' },
        h('button', { class: 'btn', onclick: () => { if (confirm(t('confirm'))) { clearHistory(); } } }, t('clearHistory')),
        h('button', { class: 'btn danger', onclick: () => { if (confirm(t('confirm'))) resetAll(); } }, t('clearAll'))),
      h('p', { class: 'hint about' }, t('about')),
      h('p', { class: 'hint' }, 'Webtoon Okuyucu v' + (typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev')));
  };
  root.append(h('div', { class: 'appbar' }, h('h2', null, t('settings'))), body);
  render();
}
