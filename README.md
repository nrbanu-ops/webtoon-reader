# Webtoon Okuyucu

Android için (Capacitor + saf JavaScript/Vite) webtoon / manga okuyucu. Birden çok kaynaktan keşfet, ara, kütüphaneye ekle, kaldığın yerden devam et.

## APK indir

**[Son APK'yı indir](https://github.com/nrbanu-ops/webtoon-reader/releases/latest/download/webtoon-okuyucu.apk)** — depo özel olduğu için indirmek için GitHub'a giriş yapmış olman gerekir
(Releases sayfası: https://github.com/nrbanu-ops/webtoon-reader/releases/tag/latest).
Telefonda "bilinmeyen kaynaklardan yüklemeye izin ver" demen gerekir. APK, depodaki sabit anahtarla imzalanır; yeni sürümler eskisinin üstüne kurulur.

Her `main` push'unda GitHub Actions APK'yı derler ve `latest` release'ine yükler (ayrıca workflow artifact'ı olarak).

## Özellikler

- **Kaynaklar** (Ayarlar'dan tek tek açılıp kapatılır): MGRead, MangaDex (resmi API: tr/de/en), WEBTOON (resmi, de/en), Fastest Manga (tr), MangaRead, ManhuaPlus, MangaForFree, LHTranslation (en). Bir kaynak çökerse diğerleri çalışmaya devam eder, uyarı gösterilir.
- **Keşfet**: popüler / son güncellenen, kaynak seçimi veya "Tümü" (birleşik), arama, sonsuz kaydırma.
- **Dil filtresi**: Türkçe, Almanca, İngilizce ayrı ayrı seçilir (kalıcı). Seçili olmayan dildeki içerik gösterilmez.
- **Tür filtresi**: çoklu seçim (Romance, Fantasy, Action, Comedy, Drama, Isekai, BL…); her kaynağın etiketleri ortak listeye eşlenir (kalıcı).
- **Kütüphane**: ekle/çıkar, "yeni bölüm" rozeti (açılışta ve yenilemede kontrol), son okunan bölüm, tek dokunuşla devam.
- **Okuyucu**: dikey webtoon kaydırma (boşluksuz, tembel yükleme), önceki/sonraki bölüm, bölüm + kaydırma konumu otomatik kaydı, okunan bölümler işaretli.
- **Okur yorumları** (salt okunur): bölüm sonunda katlanabilir "Yorumlar" bölümü. Şimdilik yalnızca MGRead destekliyor (site REST ucu); yorum ucu olmayan kaynaklarda bölüm gizlenir. Kaynak dosyasına `comments(chapterId, seriesId, cursor)` eklemek yeterli.
- **Okundu işaretleri** (bölüme ⋮ / uzun basma; öncesini/tümünü okundu-okunmadı), **Sonra oku** listesi (takipten bağımsız), geçmişten tek kayıt silme, **JSON yedek** (dışa/içe aktar), **uygulama içi güncelleme denetimi** (Release `latest`; depo public olunca çalışır).
- Geçmiş, karanlık/aydınlık tema, arayüz TR/DE/EN, veriler `localStorage`'da.

## Nasıl çalışır (proxy mantığı)

Tüm kaynak istekleri `src/http.js` üzerinden çıkar. Android'de `CapacitorHttp` (native HTTP) kullanılır; böylece CORS ve Referer/User-Agent engeli olmaz. Resimler gerekirse kaynağın istediği `Referer` başlığıyla native olarak çekilip blob'a çevrilir (`src/imgloader.js`).
Tarayıcıda geliştirirken `npm run proxy` ile yerel bir proxy (`dev/proxy.mjs`) kullanılır.

## Geliştirme

```bash
npm install
npm run proxy          # ayrı terminal: tarayıcı testi için yerel proxy (:8899)
npm run dev            # http://localhost:5173
npm run test:sources   # ayrıştırıcıları gerçek sitelere karşı Node'da dener
npm run build && npx cap sync android   # android/ projesini günceller
```

APK'yı yerelde derlemek için JDK 21 + Android SDK gerekir (`cd android && ./gradlew assembleRelease`; Capacitor 7 için JDK 21); normalde CI yapar.

## Yeni kaynak ekleme

`src/sources/` altına bir dosya eklemek yeterli (alt çizgiyle başlamayan her `.js` otomatik yüklenir).

**Madara tabanlı (WordPress `wp-manga`) site** — tek satırlık dosya:

```js
// src/sources/ornek.js
import madara from './_madara.js';
export default madara({ id: 'ornek', name: 'Örnek Site', langs: ['tr'], base: 'https://ornek.com' /*, root: 'https://ornek.com/tr', mangaPath: 'manga', genreMap: { action: 'aksiyon', ... } */ });
```

**MangaThemesia tabanlı site**: `import mangathemesia from './_mangathemesia.js'` ve aynı biçimde (`mangaPath: 'series'` gibi). *Bu fabrika yazıldı ancak çalışan bir örnek site bulunamadığı için gerçek siteye karşı sınanmadı.*

**Özel site**: şu arayüzü olan bir nesne dışa aktarın (bkz. `mgread.js`, `mangadex.js`, `webtoons.js`):

```js
export default {
  id, name, langs: ['en'], imageHeaders: { Referer: '...' } /* resimler için */,
  popular(page, { langs, genres }) -> { items: [{ id, title, cover, langs, genres }], hasMore },
  latest(page, opts), search(q, page, opts),
  details(id, { langs }) -> { title, cover, description, genres, chapters: [{ id, title, date }] /* yeni -> eski */ },
  pages(chapterId, seriesId) -> [resimUrl, ...],
};
```
Siteyi Node'da denemek için: `npm run test:sources -- kaynak-id`.

## Bilinen sınırlar

- Cloudflare / bot koruması olan siteler (ör. Toonily, ManhwaTop, Afrodit Scans, MangaOkulu) çalışmadığı için eklenmedi. TRManga HTML'i bot tuzakları içerdiğinden eklenmedi.
- Türkçe içerik: MangaDex (tr) ve Fastest Manga (tr). Almanca içerik: MangaDex (de) ve WEBTOON (de).
- WEBTOON'da ücretli/kilitli bölümler açılmaz. MangaDex'te harici bağlantılı (siteye yönlendiren) bölümler listelenmez.
- Kaynak siteleri HTML'ini değiştirirse ayrıştırıcılar bozulabilir; `npm run test:sources` ile kontrol edilir.

## Hukuki not

Bu uygulama içerik barındırmaz; yalnızca üçüncü taraf sitelerin herkese açık sayfalarını gösterir. Okuduğun içeriğin telif ve kullanım koşullarına uygunluğu, ilgili sitelerin şartlarına uyum ve yasal sorumluluk tamamen kullanıcıya aittir. Mümkünse yazarları resmi kanallardan da destekle.
