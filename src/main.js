import './style.css';
import { h, clear, icon, $ } from './dom.js';
import { t } from './i18n.js';
import { state } from './store.js';
import { discoverView } from './views/discover.js';
import { libraryView, historyView } from './views/library.js';
import { settingsView, applyTheme } from './views/settings.js';
import { detailView } from './views/detail.js';
import { readerView } from './views/reader.js';

applyTheme();
matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', applyTheme);

const app = $('#app');
const tabs = [['discover', 'compass', discoverView], ['library', 'book', libraryView], ['history', 'clock', historyView], ['settings', 'gear', null]];
const pane = h('main', { class: 'pane' });
const nav = h('nav', { class: 'tabbar' });
const overlay = h('div', { class: 'overlay', hidden: true });
app.append(pane, nav, overlay);

let discoverRoot = null, discoverDispose = null, currentTab = null, disposeOverlay = null;

function buildNav() {
  clear(nav).append(...tabs.map(([id, ic]) => h('a', { href: '#/' + id, class: 'tab' + (currentTab === id ? ' on' : ''), 'data-id': id }, icon(ic), h('span', null, t(id)))));
}
function showTab(id) {
  currentTab = id;
  buildNav();
  if (id === 'discover') {
    if (!discoverRoot) { discoverRoot = h('div', { class: 'view' }); discoverDispose = discoverView(discoverRoot); }
    pane.replaceChildren(discoverRoot);
    // devam kartını tazele
    return;
  }
  const root = h('div', { class: 'view' });
  pane.replaceChildren(root);
  if (id === 'library') libraryView(root);
  else if (id === 'history') historyView(root);
  else settingsView(root, () => { discoverRoot = null; buildNav(); showTab('settings'); });
}
function closeOverlay() {
  disposeOverlay?.(); disposeOverlay = null;
  overlay.hidden = true; clear(overlay);
  document.body.classList.remove('noscroll');
}
const scrollPos = {};
function route() {
  const hash = location.hash || '#/discover';
  const parts = hash.slice(2).split('/').map(decodeURIComponent);
  if (parts[0] === 'series' || parts[0] === 'read') {
    closeOverlay();
    overlay.hidden = false;
    document.body.classList.add('noscroll');
    const root = h('div', { class: parts[0] === 'read' ? 'view full' : 'view' });
    overlay.append(root);
    if (parts[0] === 'series') detailView(root, parts[1], parts[2]);
    else disposeOverlay = readerView(root, parts[1], parts[2], parts[3]);
    return;
  }
  closeOverlay();
  const id = tabs.some((x) => x[0] === parts[0]) ? parts[0] : 'discover';
  if (id === 'discover' && currentTab === 'discover') { discoverRoot?.__refresh?.(); return; }
  showTab(id);
}
window.addEventListener('hashchange', route);
if (!location.hash) location.hash = '#/discover';
route();

// Android geri tuşu: önce overlay'i kapat (hash geri)
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !overlay.hidden) history.back(); });
