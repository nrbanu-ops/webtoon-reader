// Ortak tür listesi. Kaynaklar kendi etiketlerini bu id'lere eşler.
export const GENRES = [
  'action', 'adventure', 'comedy', 'drama', 'fantasy', 'romance', 'isekai', 'bl', 'gl',
  'horror', 'mystery', 'scifi', 'slice', 'historical', 'supernatural', 'thriller',
  'martial', 'school', 'sports', 'psychological',
];

export const GENRE_LABELS = {
  tr: { action: 'Aksiyon', adventure: 'Macera', comedy: 'Komedi', drama: 'Dram', fantasy: 'Fantastik', romance: 'Romantik', isekai: 'Isekai', bl: 'BL / Yaoi', gl: 'GL / Yuri', horror: 'Korku', mystery: 'Gizem', scifi: 'Bilim Kurgu', slice: 'Günlük Yaşam', historical: 'Tarihi', supernatural: 'Doğaüstü', thriller: 'Gerilim', martial: 'Dövüş Sanatları', school: 'Okul', sports: 'Spor', psychological: 'Psikolojik' },
  en: { action: 'Action', adventure: 'Adventure', comedy: 'Comedy', drama: 'Drama', fantasy: 'Fantasy', romance: 'Romance', isekai: 'Isekai', bl: 'BL / Yaoi', gl: 'GL / Yuri', horror: 'Horror', mystery: 'Mystery', scifi: 'Sci-Fi', slice: 'Slice of Life', historical: 'Historical', supernatural: 'Supernatural', thriller: 'Thriller', martial: 'Martial Arts', school: 'School', sports: 'Sports', psychological: 'Psychological' },
  de: { action: 'Action', adventure: 'Abenteuer', comedy: 'Comedy', drama: 'Drama', fantasy: 'Fantasy', romance: 'Romantik', isekai: 'Isekai', bl: 'BL / Yaoi', gl: 'GL / Yuri', horror: 'Horror', mystery: 'Mystery', scifi: 'Sci-Fi', slice: 'Alltag', historical: 'Historisch', supernatural: 'Übernatürlich', thriller: 'Thriller', martial: 'Kampfkunst', school: 'Schule', sports: 'Sport', psychological: 'Psychologisch' },
};

// Serbest metin etiketi (herhangi dil) -> ortak id
const ALIASES = {
  action: ['action', 'aksiyon', 'aktion'],
  adventure: ['adventure', 'macera', 'abenteuer'],
  comedy: ['comedy', 'komedi', 'humor', 'komödie'],
  drama: ['drama', 'dram'],
  fantasy: ['fantasy', 'fantastik', 'fantezi'],
  romance: ['romance', 'romantik', 'romantisch', 'romantic', 'romantizm', 'love'],
  isekai: ['isekai'],
  bl: ['bl', 'boys love', "boys' love", 'boyslove', 'yaoi', 'shounen ai', 'shonen ai'],
  gl: ['gl', 'girls love', "girls' love", 'yuri', 'shoujo ai'],
  horror: ['horror', 'korku'],
  mystery: ['mystery', 'gizem', 'mystère'],
  scifi: ['sci-fi', 'scifi', 'sci fi', 'science fiction', 'bilim kurgu', 'science-fiction'],
  slice: ['slice of life', 'slice-of-life', 'günlük yaşam', 'gunluk yasam', 'alltag', 'everyday life'],
  historical: ['historical', 'tarihi', 'tarihî', 'historisch', 'history'],
  supernatural: ['supernatural', 'doğaüstü', 'dogaustu', 'übernatürlich', 'paranormal'],
  thriller: ['thriller', 'gerilim', 'suspense'],
  martial: ['martial arts', 'martial-arts', 'dövüş sanatları', 'dovus sanatlari', 'kampfkunst', 'wuxia'],
  school: ['school life', 'school', 'okul', 'schule'],
  sports: ['sports', 'sport', 'spor'],
  psychological: ['psychological', 'psikolojik', 'psychologisch'],
};
const REV = {};
for (const [id, list] of Object.entries(ALIASES)) for (const a of list) REV[a] = id;

export const normGenre = (s) => REV[String(s || '').trim().toLowerCase().replace(/\s+/g, ' ')] || null;
export const normGenres = (arr) => [...new Set((arr || []).map(normGenre).filter(Boolean))];
// Ortak id -> kaynak slug'ı (varsayılan: id'nin kendisi yerine alias listesinin ilki)
export const primaryName = (id) => (ALIASES[id] || [id])[0];
