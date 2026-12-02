// Güncelleme denetimi testi (Node): saf mantık + gerçek GitHub yanıtı (özel repoda 404 yolu)
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = { addEventListener() {} }; globalThis.document = { addEventListener() {}, hidden: false };
const { evaluateRelease, checkForUpdate } = await import('../src/update.js');
const rel = (b) => ({ body: `x\n\nbuild-info: {"build":${b},"sha":"abc"}`, assets: [{ name: 'webtoon-okuyucu.apk', browser_download_url: 'https://x/a.apk' }] });
const eq = (a, b, m) => { console.log(JSON.stringify(a) === JSON.stringify(b) ? 'OK  ' : 'FAIL', m); if (JSON.stringify(a) !== JSON.stringify(b)) process.exitCode = 1; };
eq(evaluateRelease(rel(12), 10).status, 'available', 'yeni sürüm algılanır');
eq(evaluateRelease(rel(10), 10).status, 'current', 'aynı sürüm güncel');
eq(evaluateRelease({ body: 'eski', assets: [] }, 1).status, 'unknown', 'build-info yoksa bilinmiyor');
const r = await fetch('https://api.github.com/repos/nrbanu-ops/webtoon-reader/releases/tags/latest', { headers: { 'User-Agent': 'wr-test' } });
console.log('GitHub gerçek yanıt (anonim):', r.status);
if (r.status === 200) { const j = await r.json(); console.log('değerlendirme:', JSON.stringify(evaluateRelease(j, 0)).slice(0, 160)); }

// özel repoda 404 yolu: fetcher 404 fırlatır -> sessiz 'error'
const e404 = Object.assign(new Error('HTTP 404 (api.github.com)'), { status: 404 });
const out = await checkForUpdate({ manual: true, fetcher: async () => { throw e404; } });
eq(out.status, 'error', '404 -> kontrol edilemedi (sessiz)'); console.log('mesaj:', out.message);
const live = await checkForUpdate({ manual: true, fetcher: async (u) => { const x = await fetch(u, { headers: { 'User-Agent': 'wr-test' } }); if (!x.ok) throw Object.assign(new Error('HTTP ' + x.status), { status: x.status }); return x.text(); } });
console.log('checkForUpdate gerçek:', JSON.stringify(live).slice(0, 200));