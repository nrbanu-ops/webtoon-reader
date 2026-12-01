// Tek giriş noktası: tüm kaynak istekleri buradan çıkar.
// Android (Capacitor): CapacitorHttp ile native katmandan (CORS/Referer sorunu yok).
// Tarayıcı geliştirme: dev/proxy.mjs (yerel proxy). Node testleri: doğrudan fetch.
import { Capacitor, CapacitorHttp } from '@capacitor/core';

export const BROWSER_UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
export const DESKTOP_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const isNative = () => {
  try { return typeof window !== 'undefined' && Capacitor.isNativePlatform(); } catch { return false; }
};
const isNode = typeof window === 'undefined';
const PROXY = (typeof window !== 'undefined' && window.__PROXY__) || 'http://localhost:8899';

const b64ToBlob = (b64, type) => {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: type || 'application/octet-stream' });
};

const TIMEOUT = 25000;

async function nativeReq(method, url, { headers = {}, body, as = 'text' }) {
  const h = { 'User-Agent': BROWSER_UA, ...headers };
  // Capacitor, form içeriğini nesne olarak bekler
  const isForm = body != null && /x-www-form-urlencoded/i.test(h['Content-Type'] || '');
  const res = await CapacitorHttp.request({
    url, method, headers: h, data: isForm ? Object.fromEntries(new URLSearchParams(body)) : body,
    responseType: as === 'blob' ? 'blob' : 'text',
    connectTimeout: TIMEOUT, readTimeout: TIMEOUT,
  });
  if (res.status >= 400) throw httpErr(res.status, url);
  if (as === 'blob') {
    const ct = (res.headers && (res.headers['Content-Type'] || res.headers['content-type'])) || 'image/jpeg';
    return b64ToBlob(res.data, ct.split(';')[0]);
  }
  return typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
}

async function fetchReq(method, url, { headers = {}, body, as = 'text' }) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    let res;
    if (isNode) {
      res = await fetch(url, { method, headers: { 'User-Agent': BROWSER_UA, ...headers }, body, signal: ctl.signal, redirect: 'follow' });
    } else {
      const h = btoa(unescape(encodeURIComponent(JSON.stringify({ 'User-Agent': BROWSER_UA, ...headers }))));
      res = await fetch(`${PROXY}/p?u=${encodeURIComponent(url)}&m=${method}&h=${encodeURIComponent(h)}`, { method: 'POST', body, signal: ctl.signal });
    }
    if (res.status >= 400) throw httpErr(res.status, url);
    if (as === 'blob') return await res.blob();
    return await res.text();
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Zaman aşımı: ' + hostOf(url));
    throw e;
  } finally { clearTimeout(t); }
}

const hostOf = (u) => { try { return new URL(u).host; } catch { return u; } };
const httpErr = (status, url) => {
  const e = new Error(`HTTP ${status} (${hostOf(url)})`);
  e.status = status;
  return e;
};

async function request(method, url, opts = {}) {
  let lastErr;
  for (let i = 0; i < 2; i++) {
    try {
      return await (isNative() ? nativeReq : fetchReq)(method, url, opts);
    } catch (e) {
      lastErr = e;
      if (e.status && e.status < 500 && e.status !== 429) break; // tekrar denemeye değmez
    }
  }
  throw lastErr;
}

export const http = {
  text: (url, o) => request('GET', url, o),
  json: async (url, o) => JSON.parse(await request('GET', url, o)),
  blob: (url, o) => request('GET', url, { ...o, as: 'blob' }),
  post: (url, body, o = {}) => request('POST', url, {
    ...o, body: typeof body === 'string' ? body : new URLSearchParams(body).toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', ...(o.headers || {}) },
  }),
  html: async (url, o) => parseHtml(await request('GET', url, o), url),
  postHtml: async (url, body, o) => parseHtml(await http.post(url, body, o), url),
};

export function parseHtml(text, base) {
  const doc = new DOMParser().parseFromString(text, 'text/html');
  doc.__base = base;
  return doc;
}

// Göreli URL -> mutlak
export const abs = (u, base) => {
  if (!u) return '';
  u = u.trim();
  if (u.startsWith('//')) return 'https:' + u;
  try { return new URL(u, base).href; } catch { return u; }
};
