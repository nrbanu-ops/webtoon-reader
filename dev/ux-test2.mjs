// Okundu işaretleri, Sonra oku, geçmiş düzenleme, çip boyutları, yedek dışa/içe aktarma, güncelleme düğmesi.
import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
const URL0 = process.env.URL || 'http://localhost:4173/';
const b = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, acceptDownloads: true });
const p = await ctx.newPage();
let fails = 0, errs = 0;
p.on('pageerror', (e) => { errs++; console.log('PAGEERROR', e.message); });
p.on('dialog', (d) => d.accept());
const ok = (c, m) => { if (!c) fails++; console.log(c ? 'OK  ' : 'FAIL', m); };
const shot = (n) => p.screenshot({ path: `/tmp/shots/ux2-${n}.png` });
const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('webtoon-reader:v1') || '{}'));
const W = (ms) => p.waitForTimeout(ms);
const menu = async (label) => { await p.locator('.menu-item', { hasText: label }).first().tap(); await W(400); };

await p.goto(URL0);
await p.waitForSelector('.grid .card', { timeout: 90000 }); await W(2500);
// çip: görsel 28-32px, hedef >=44px
const chip = await p.evaluate(() => { const c = document.querySelector('.genrerow .chip'); const r = c.getBoundingClientRect(); return { hit: Math.round(r.height), vis: parseFloat(getComputedStyle(c, '::before').height) }; });
ok(chip.hit >= 44 && chip.vis >= 28 && chip.vis <= 32, `Çip: dokunma alanı ${chip.hit}px, görsel ${chip.vis}px`);
const sc = await p.evaluate(() => { const r = document.querySelector('.genrerow'); return r.scrollWidth > r.clientWidth; });
ok(sc, 'Tür satırı yatay kaydırılabilir');
await shot('1-chips');

// kart ⋮ -> Sonra oku
await p.selectOption('.sel', 'mgread'); await W(5000);
await p.locator('.grid .card .cmore').first().tap(); await W(300); await shot('2-cardmenu');
await menu('Sonra oku');
ok(Object.keys((await st()).later).length === 1, 'Karttan Sonra oku eklendi');
// uzun basma ile ikinci kart (contextmenu = uzun basma eşdeğeri)
await p.locator('.grid .card').nth(1).dispatchEvent('contextmenu'); await W(300);
ok(await p.locator('.menu-item').count() >= 3, 'Uzun basma menüsü açıldı'); await menu('Kütüphaneye ekle');
ok(Object.keys((await st()).library).length === 1, 'Karttan kütüphaneye eklendi');

// detay: okundu işaretleri
await p.locator('.grid .card').nth(2).tap(); await p.waitForSelector('.chlist .ch', { timeout: 60000 });
const total = await p.locator('.chlist .ch').count();
await p.locator('.ch-more').nth(3).tap(); await menu('Okundu olarak işaretle');
ok(await p.locator('.ch.read').count() === 1, 'Tek bölüm okundu işaretlendi (soluk)');
await p.locator('.ch-more').nth(8).tap(); await menu('Bunun öncesini okundu yap');
const nr = await p.locator('.ch.read').count(); ok(nr === total - 8 + 1, `Öncesi okundu: ${nr}/${total}`);
await shot('3-read-marks');
await p.locator('.actions .btn', { hasText: '✓ ⋮' }).tap(); await menu('Tümünü okunmadı');
ok(await p.locator('.ch.read').count() === 0, 'Tümü okunmadı yapıldı');
await p.locator('.actions .btn', { hasText: '✓ ⋮' }).tap(); await menu('Tümünü okundu');
ok(await p.locator('.ch.read').count() === total, 'Tümü okundu yapıldı');
await p.locator('.ch-more').nth(0).tap(); await menu('Okunmadı olarak işaretle');
ok(await p.locator('.ch.read').count() === total - 1, 'En yeni bölüm okunmadı');
// detayda Sonra oku / takip düğmeleri
await p.locator('.actions .btn', { hasText: 'Sonra oku' }).tap(); await W(300);
const s1 = await st(); ok(Object.keys(s1.later).length === 2, 'Detaydan Sonra oku eklendi');
// kütüphane: okunmamış rozeti
await p.goBack(); await W(600);
await p.locator('.tab[data-id=library]').tap(); await W(4000);
await shot('4-library');
ok(await p.locator('.tabs2 button').count() === 2, 'Kütüphane: Takip | Sonra oku sekmeleri');
const lib = Object.values((await st()).library)[0]; ok((lib.unread || 0) < 50, 'Kütüphane okunmamış rozeti makul: ' + lib.unread);
await p.locator('.tabs2 button').nth(1).tap(); await W(500);
ok(await p.locator('.grid .card').count() === 2, 'Sonra oku sekmesi 2 seri gösteriyor'); await shot('5-later');
await p.locator('.grid .card .cmore').first().tap(); await menu('Sonra oku listesinden çıkar');
ok(await p.locator('.grid .card').count() === 1, 'Sonra oku listesinden çıkarıldı');
// geçmiş: tek kayıt sil + temizle
await p.addInitScript(() => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); const s = JSON.parse(localStorage.getItem('webtoon-reader:v1')); s.history = Object.keys(s.meta).slice(0, 3).map((k, i) => ({ key: k, chId: 'c' + i, chTitle: 'Bölüm ' + i, ts: Date.now() - i * 1000 })); localStorage.setItem('webtoon-reader:v1', JSON.stringify(s)); });
await p.reload(); await W(800); await p.locator('.tab[data-id=history]').tap(); await W(500);
const h0 = await p.locator('.hrow').count(); await shot('6-history');
await p.locator('.hmore').first().tap(); await menu('Geçmişten sil');
ok(await p.locator('.hrow').count() === h0 - 1, `Geçmişten tek kayıt silindi (${h0} -> ${h0 - 1})`);
await p.locator('.appbar .btn').tap(); await W(400);
ok(await p.locator('.hrow').count() === 0, 'Geçmiş temizlendi (onaylı)');
// yedek
await p.locator('.tab[data-id=settings]').tap(); await W(400);
const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('.btn', { hasText: 'Dışa aktar' }).tap()]);
const path = await dl.path(); const fs = await import('node:fs'); const json = fs.readFileSync(path, 'utf8');
const parsed = JSON.parse(json); ok(parsed.app === 'webtoon-reader' && Object.keys(parsed.library).length === 1 && Object.keys(parsed.later).length === 1, 'Dışa aktarma JSON: ' + Object.keys(parsed).join(','));
await p.evaluate(() => localStorage.clear()); await p.reload(); await W(600);
await p.locator('.tab[data-id=settings]').tap(); await W(300);
await shot('7a'); console.log('ta', await p.locator('.bk-paste').count(), await p.locator('.bk-paste').isVisible()); await p.locator('.bk-paste').evaluate((el, v) => { el.value = v; }, json); await p.locator('.btn', { hasText: 'Yapıştırılanı' }).tap(); await W(400);
const s2 = await st(); ok(Object.keys(s2.library).length === 1 && Object.keys(s2.later).length === 1, 'İçe aktarma sonrası veriler geri geldi');
await shot('7-settings');
await p.locator('.btn', { hasText: 'Güncellemeleri kontrol et' }).tap(); await W(400);
ok((await p.locator('.upd-msg').textContent()).includes('yalnızca Android'), 'Web\'de güncelleme düğmesi sessiz bilgi veriyor');
console.log(fails ? `${fails} BAŞARISIZ` : 'HEPSİ GEÇTİ', '| js hataları:', errs);
await b.close(); process.exit(fails ? 1 : 0);
