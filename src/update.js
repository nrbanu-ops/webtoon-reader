// Uygulama içi güncelleme denetimi: GitHub Release "latest" açıklamasındaki build-info satırına bakar.
import { Capacitor } from '@capacitor/core';
import { http } from './http.js';
import { state, setting } from './store.js';

export const REPO = 'nrbanu-ops/webtoon-reader';
export const BUILD = Number(import.meta.env?.VITE_BUILD_NUM || 0);
export const SHA = import.meta.env?.VITE_BUILD_SHA || '';
const API = `https://api.github.com/repos/${REPO}/releases/tags/latest`;

export const isNative = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };

// Saf: release JSON'unu mevcut sürümle karşılaştırır
export function evaluateRelease(rel, current = BUILD) {
  const m = String(rel?.body || '').match(/build-info:\s*(\{[^}]*\})/);
  let info = null;
  try { info = m ? JSON.parse(m[1]) : null; } catch { /* yoksay */ }
  const asset = (rel?.assets || []).find((a) => /\.apk$/i.test(a.name));
  if (!info?.build || !asset) return { status: 'unknown' };
  return { status: info.build > current ? 'available' : 'current', build: info.build, sha: info.sha, url: asset.browser_download_url };
}

// {status: 'available'|'current'|'error'|'skipped', ...}
export async function checkForUpdate({ manual = false, fetcher = (u) => http.text(u, { headers: { Accept: 'application/vnd.github+json' } }) } = {}) {
  if (!manual && !isNative()) return { status: 'skipped' };
  if (!BUILD && !manual) return { status: 'skipped' };
  try {
    const rel = JSON.parse(await fetcher(API));
    const r = evaluateRelease(rel);
    setting('lastUpdateCheck', Date.now());
    return r;
  } catch (e) {
    // Depo özel iken 404 döner: sessizce "kontrol edilemedi"
    return { status: 'error', message: e.status === 404 ? 'Sürüm bilgisine ulaşılamadı' : e.message };
  }
}

export const dueForAutoCheck = () => state.settings.autoUpdate && Date.now() - (state.settings.lastUpdateCheck || 0) > 24 * 3600 * 1000;
// Sistem tarayıcısı/indiricisi APK'yı indirir; kurulumu Android başlatır.
export const openDownload = (url) => { location.href = url; };
