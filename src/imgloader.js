// Resimleri (gerekirse Referer ile) native/proxy katmanından çekip blob URL'ye çevirir.
import { http } from './http.js';
import { sourceById } from './sources/index.js';

const cache = new Map();   // url -> Promise<blobUrl>
const queue = [];
let active = 0;
const MAX = 4;

function pump() {
  while (active < MAX && queue.length) {
    const job = queue.shift();
    active++;
    http.blob(job.url, { headers: job.headers }).then((b) => job.resolve(URL.createObjectURL(b)), job.reject)
      .finally(() => { active--; pump(); });
  }
}
export function loadImage(url, sourceId, { priority = false } = {}) {
  if (cache.has(url)) return cache.get(url);
  const headers = { Accept: 'image/avif,image/webp,image/*,*/*;q=0.8', ...(sourceById(sourceId)?.imageHeaders || {}) };
  const p = new Promise((resolve, reject) => {
    const job = { url, headers, resolve, reject };
    priority ? queue.unshift(job) : queue.push(job);
    pump();
  });
  p.catch(() => cache.delete(url));
  cache.set(url, p);
  return p;
}
export const needsLoader = (sourceId) => !!sourceById(sourceId)?.imageHeaders;
