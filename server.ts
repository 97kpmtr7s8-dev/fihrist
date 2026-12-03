import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { EDITIONS, SURAH_BY_NUMBER, SURAHS } from './src/data/surahs.ts';
import { CURATED_DUA_SEEDS } from './src/data/duas.ts';
import {
  extractTopWords,
  highlightArabicText,
  highlightTranslitText,
  highlightTurkishText,
  isArabicQuery,
  normalizeArabic,
} from './src/lib/textSearch.ts';
import {
  IBN_KATHIR_BY_SURAH,
  IBN_KATHIR_MAX_PAGE,
} from './src/data/ibnKathirIndex.ts';
import {
  fetchShamelaIbnKathirPage,
  locateIbnKathirPageForAyah,
  toPublicShamelaPage,
} from './src/lib/shamelaTafsir.ts';
import {
  buildElmaliliPageResponse,
  fetchElmaliliSurah,
  locateElmaliliAyah,
} from './src/lib/elmaliliTafsir.ts';
import type {
  CompareAyahResponse,
  EditionId,
  HydratedDuaItem,
  MatchMode,
  RevelationFilter,
  SearchResponse,
  SearchScope,
  SearchVerseResult,
  SortOrder,
  SurahDetailResponse,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALQURAN_API_BASE = 'https://api.alquran.cloud/v1';

interface ApiAyah {
  number: number;
  text: string;
  numberInSurah: number;
  juz: number;
  page: number;
}

interface ApiSurah {
  number: number;
  name: string;
  revelationType: string;
  ayahs: ApiAyah[];
}

interface CachedAyah {
  globalNumber: number;
  surahNumber: number;
  ayahNumber: number;
  juz: number;
  page: number;
  text: string;
}

type CorpusEditionKey = EditionId | 'quran-uthmani' | 'tr.transliteration';

const VALID_EDITIONS = new Set<EditionId>(['tr.diyanet', 'tr.vakfi', 'tr.yazir', 'tr.ates']);

const editionCache = new Map<CorpusEditionKey, CachedAyah[]>();
const editionInflight = new Map<CorpusEditionKey, Promise<CachedAyah[]>>();

async function loadEdition(editionKey: CorpusEditionKey): Promise<CachedAyah[]> {
  const cached = editionCache.get(editionKey);
  if (cached) return cached;

  const inflight = editionInflight.get(editionKey);
  if (inflight) return inflight;

  const loader = (async () => {
    const url = `${ALQURAN_API_BASE}/quran/${editionKey}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Kur'an verisi alınamadı (${editionKey}: HTTP ${res.status})`);
    }
    const payload = (await res.json()) as {
      code: number;
      status: string;
      data?: { surahs: ApiSurah[] };
    };
    if (!payload.data?.surahs) {
      throw new Error(`Beklenmeyen API yanıtı (${editionKey})`);
    }

    const ayahs: CachedAyah[] = [];
    for (const surah of payload.data.surahs) {
      for (const ayah of surah.ayahs) {
        ayahs.push({
          globalNumber: ayah.number,
          surahNumber: surah.number,
          ayahNumber: ayah.numberInSurah,
          juz: ayah.juz,
          page: ayah.page,
          // Remove BOM if present on Al-Fatiha 1:1
          text: ayah.text.replace(/^\uFEFF/, '').trim(),
        });
      }
    }

    editionCache.set(editionKey, ayahs);
    return ayahs;
  })().finally(() => {
    editionInflight.delete(editionKey);
  });

  editionInflight.set(editionKey, loader);
  return loader;
}

async function ensureCoreEditions(edition: EditionId) {
  const [arabic, translation, transliteration] = await Promise.all([
    loadEdition('quran-uthmani'),
    loadEdition(edition),
    loadEdition('tr.transliteration'),
  ]);
  return { arabic, translation, transliteration };
}

function parseEdition(raw: unknown): EditionId {
  if (typeof raw === 'string' && VALID_EDITIONS.has(raw as EditionId)) {
    return raw as EditionId;
  }
  return 'tr.diyanet';
}

function parseScope(raw: unknown): SearchScope {
  if (raw === 'tr' || raw === 'ar' || raw === 'translit' || raw === 'auto') {
    return raw;
  }
  return 'auto';
}

function parseMode(raw: unknown): MatchMode {
  return raw === 'exact' ? 'exact' : 'stem';
}

function parseRevelation(raw: unknown): RevelationFilter {
  if (raw === 'Mekki' || raw === 'Medeni') return raw;
  return 'all';
}

function parseSort(raw: unknown): SortOrder {
  if (raw === 'surahFreq' || raw === 'shortest') return raw;
  return 'mushaf';
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Pre-warm core Quran editions quietly on startup so first user search is instant
  void Promise.all([
    loadEdition('quran-uthmani'),
    loadEdition('tr.diyanet'),
    loadEdition('tr.transliteration'),
  ]).catch((err) => {
    console.warn('Initial Quran cache warmup skipped:', err instanceof Error ? err.message : err);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      cachedEditions: Array.from(editionCache.keys()),
    });
  });

  app.get('/api/search', async (req, res) => {
    try {
      const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const edition = parseEdition(req.query.edition);
      const requestedScope = parseScope(req.query.scope);
      const mode = parseMode(req.query.mode);
      const revelation = parseRevelation(req.query.revelation);
      const sort = parseSort(req.query.sort);
      const surahFilterRaw = typeof req.query.surah === 'string' ? Number(req.query.surah) : NaN;
      const surahFilter =
        Number.isInteger(surahFilterRaw) && surahFilterRaw >= 1 && surahFilterRaw <= 114
          ? surahFilterRaw
          : null;
      const juzFilterRaw = typeof req.query.juz === 'string' ? Number(req.query.juz) : NaN;
      const juzFilter =
        Number.isInteger(juzFilterRaw) && juzFilterRaw >= 1 && juzFilterRaw <= 30
          ? juzFilterRaw
          : null;

      const pageRaw = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
      const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
      const pageSizeRaw = typeof req.query.pageSize === 'string' ? Number(req.query.pageSize) : 25;
      const pageSize =
        Number.isInteger(pageSizeRaw) && pageSizeRaw >= 5 && pageSizeRaw <= 100 ? pageSizeRaw : 25;

      const detectedScope: 'tr' | 'ar' | 'translit' =
        requestedScope === 'auto'
          ? isArabicQuery(rawQuery)
            ? 'ar'
            : 'tr'
          : requestedScope;

      if (!rawQuery || rawQuery.length > 120) {
        const emptyResponse: SearchResponse = {
          query: rawQuery,
          edition,
          detectedScope,
          mode,
          revelation,
          surahFilter,
          juzFilter,
          sort,
          page: 1,
          pageSize,
          totalAyahs: 0,
          totalOccurrences: 0,
          surahCount: 0,
          mekkiCount: 0,
          medeniCount: 0,
          surahDistribution: [],
          juzDistribution: [],
          matchedForms: [],
          topWords: [],
          results: [],
        };
        res.json(emptyResponse);
        return;
      }

      const { arabic, translation, transliteration } = await ensureCoreEditions(edition);

      const allMatches: SearchVerseResult[] = [];
      const surahCounts = new Map<
        number,
        { turkishName: string; ayahCount: number; occurrenceCount: number }
      >();
      const juzCounts = new Map<number, { ayahCount: number; occurrenceCount: number }>();
      for (let j = 1; j <= 30; j++) {
        juzCounts.set(j, { ayahCount: 0, occurrenceCount: 0 });
      }
      const formCounts = new Map<string, number>();

      let totalOccurrences = 0;
      let mekkiCount = 0;
      let medeniCount = 0;

      for (let i = 0; i < translation.length; i++) {
        const trAyah = translation[i];
        const arAyah = arabic[i];
        const tlAyah = transliteration[i];
        const surahMeta = SURAH_BY_NUMBER.get(trAyah.surahNumber);
        if (!surahMeta) continue;

        let matchResult: { matchCount: number; matchedForms: string[] };
        if (detectedScope === 'ar') {
          matchResult = highlightArabicText(arAyah.text, rawQuery, mode);
        } else if (detectedScope === 'translit') {
          matchResult = highlightTranslitText(tlAyah.text, rawQuery, mode);
        } else {
          matchResult = highlightTurkishText(trAyah.text, rawQuery, mode);
        }

        if (matchResult.matchCount === 0) continue;

        // Track Mekki / Medeni and Surah/Juz distribution across ALL matches for this query
        // (respecting revelation filter for distribution charts, keeping global breakdown accurate)
        if (surahMeta.revelationType === 'Mekki') {
          mekkiCount++;
        } else {
          medeniCount++;
        }

        if (revelation !== 'all' && surahMeta.revelationType !== revelation) {
          continue;
        }

        const existingSurah = surahCounts.get(surahMeta.number);
        if (existingSurah) {
          existingSurah.ayahCount += 1;
          existingSurah.occurrenceCount += matchResult.matchCount;
        } else {
          surahCounts.set(surahMeta.number, {
            turkishName: surahMeta.turkishName,
            ayahCount: 1,
            occurrenceCount: matchResult.matchCount,
          });
        }

        const existingJuz = juzCounts.get(trAyah.juz);
        if (existingJuz) {
          existingJuz.ayahCount += 1;
          existingJuz.occurrenceCount += matchResult.matchCount;
        }

        for (const form of matchResult.matchedForms) {
          const cleanForm = form.trim();
          if (cleanForm) {
            formCounts.set(cleanForm, (formCounts.get(cleanForm) ?? 0) + 1);
          }
        }

        if (surahFilter !== null && surahMeta.number !== surahFilter) {
          continue;
        }

        if (juzFilter !== null && trAyah.juz !== juzFilter) {
          continue;
        }

        totalOccurrences += matchResult.matchCount;
        allMatches.push({
          globalNumber: trAyah.globalNumber,
          surahNumber: surahMeta.number,
          ayahNumber: trAyah.ayahNumber,
          turkishSurahName: surahMeta.turkishName,
          arabicSurahName: surahMeta.arabicName,
          revelationType: surahMeta.revelationType,
          juz: trAyah.juz,
          page: trAyah.page,
          arabicText: arAyah.text,
          translationText: trAyah.text,
          transliterationText: tlAyah.text,
          matchCount: matchResult.matchCount,
        });
      }

      if (sort === 'surahFreq') {
        allMatches.sort((a, b) => {
          const freqA = surahCounts.get(a.surahNumber)?.ayahCount ?? 0;
          const freqB = surahCounts.get(b.surahNumber)?.ayahCount ?? 0;
          if (freqB !== freqA) return freqB - freqA;
          return a.globalNumber - b.globalNumber;
        });
      } else if (sort === 'shortest') {
        allMatches.sort((a, b) => a.translationText.length - b.translationText.length);
      }

      const surahDistribution = Array.from(surahCounts.entries())
        .map(([surahNumber, info]) => ({
          surahNumber,
          turkishName: info.turkishName,
          ayahCount: info.ayahCount,
          occurrenceCount: info.occurrenceCount,
        }))
        .sort((a, b) => b.ayahCount - a.ayahCount || a.surahNumber - b.surahNumber)
        .slice(0, 12);

      const juzDistribution = Array.from(juzCounts.entries()).map(([juz, info]) => ({
        juz,
        ayahCount: info.ayahCount,
        occurrenceCount: info.occurrenceCount,
      }));

      const matchedForms = Array.from(formCounts.entries())
        .map(([form, count]) => ({ form, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 16);

      const topWords = extractTopWords(allMatches, detectedScope, rawQuery, 5);

      const startIndex = (page - 1) * pageSize;
      const paginated = allMatches.slice(startIndex, startIndex + pageSize);

      const response: SearchResponse = {
        query: rawQuery,
        edition,
        detectedScope,
        mode,
        revelation,
        surahFilter,
        juzFilter,
        sort,
        page,
        pageSize,
        totalAyahs: allMatches.length,
        totalOccurrences,
        surahCount: surahCounts.size,
        mekkiCount,
        medeniCount,
        surahDistribution,
        juzDistribution,
        matchedForms,
        topWords,
        results: paginated,
      };

      res.json(response);
    } catch (error) {
      console.error('Search error:', error);
      res.status(502).json({
        error: 'Kur’an verilerine erişilirken bir sorun oluştu. Lütfen tekrar deneyin.',
      });
    }
  });

  app.get('/api/ayah/:surahNumber/:ayahNumber/compare', async (req, res) => {
    try {
      const surahNumber = Number(req.params.surahNumber);
      const ayahNumber = Number(req.params.ayahNumber);
      const surahMeta = SURAH_BY_NUMBER.get(surahNumber);
      if (!surahMeta || !Number.isInteger(ayahNumber) || ayahNumber < 1 || ayahNumber > surahMeta.ayahCount) {
        res.status(400).json({ error: 'Geçersiz sure veya ayet numarası.' });
        return;
      }

      const [arabic, transliteration, ...editionLists] = await Promise.all([
        loadEdition('quran-uthmani'),
        loadEdition('tr.transliteration'),
        ...EDITIONS.map((ed) => loadEdition(ed.id)),
      ]);

      const idx = arabic.findIndex(
        (a) => a.surahNumber === surahNumber && a.ayahNumber === ayahNumber
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Ayet bulunamadı.' });
        return;
      }

      const arAyah = arabic[idx];
      const tlAyah = transliteration[idx];

      const response: CompareAyahResponse = {
        globalNumber: arAyah.globalNumber,
        surahNumber,
        ayahNumber,
        turkishSurahName: surahMeta.turkishName,
        arabicSurahName: surahMeta.arabicName,
        revelationType: surahMeta.revelationType,
        juz: arAyah.juz,
        page: arAyah.page,
        arabicText: arAyah.text,
        transliterationText: tlAyah.text,
        translations: EDITIONS.map((ed, i) => ({
          edition: ed.id,
          name: ed.name,
          text: editionLists[i][idx].text,
        })),
      };

      res.json(response);
    } catch (error) {
      console.error('Compare error:', error);
      res.status(502).json({ error: 'Meal karşılaştırması yüklenemedi.' });
    }
  });

  app.get('/api/ayah/:surahNumber/:ayahNumber', async (req, res) => {
    try {
      const surahNumber = Number(req.params.surahNumber);
      const ayahNumber = Number(req.params.ayahNumber);
      const surahMeta = SURAH_BY_NUMBER.get(surahNumber);
      if (
        !surahMeta ||
        !Number.isInteger(ayahNumber) ||
        ayahNumber < 1 ||
        ayahNumber > surahMeta.ayahCount
      ) {
        res.status(400).json({ error: 'Geçersiz sure veya ayet numarası.' });
        return;
      }

      const edition = parseEdition(req.query.edition);
      const { arabic, translation, transliteration } = await ensureCoreEditions(edition);
      const idx = arabic.findIndex(
        (a) => a.surahNumber === surahNumber && a.ayahNumber === ayahNumber
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Ayet bulunamadı.' });
        return;
      }

      const arAyah = arabic[idx];
      const trAyah = translation[idx];
      const tlAyah = transliteration[idx];

      const result: SearchVerseResult = {
        globalNumber: arAyah.globalNumber,
        surahNumber,
        ayahNumber,
        turkishSurahName: surahMeta.turkishName,
        arabicSurahName: surahMeta.arabicName,
        revelationType: surahMeta.revelationType,
        juz: arAyah.juz,
        page: arAyah.page,
        arabicText: arAyah.text,
        translationText: trAyah.text,
        transliterationText: tlAyah.text,
        matchCount: 0,
      };
      res.json(result);
    } catch (error) {
      console.error('Single ayah fetch error:', error);
      res.status(502).json({ error: 'Ayet metni yüklenemedi.' });
    }
  });

  app.get('/api/duas/catalog', async (req, res) => {
    try {
      const edition = parseEdition(req.query.edition);
      const { arabic, translation, transliteration } = await ensureCoreEditions(edition);

      const ayahIndex = new Map<string, number>();
      for (let i = 0; i < arabic.length; i++) {
        ayahIndex.set(`${arabic[i].surahNumber}:${arabic[i].ayahNumber}`, i);
      }

      const items: HydratedDuaItem[] = [];
      for (const seed of CURATED_DUA_SEEDS) {
        const key = `${seed.surahNumber}:${seed.ayahNumber}`;
        const idx = ayahIndex.get(key);
        const surahMeta = SURAH_BY_NUMBER.get(seed.surahNumber);
        if (idx === undefined || !surahMeta) continue;

        items.push({
          ...seed,
          key,
          globalNumber: arabic[idx].globalNumber,
          turkishSurahName: surahMeta.turkishName,
          arabicSurahName: surahMeta.arabicName,
          revelationType: surahMeta.revelationType,
          juz: arabic[idx].juz,
          page: arabic[idx].page,
          arabicText: arabic[idx].text,
          translationText: translation[idx].text,
          transliterationText: transliteration[idx].text,
          edition,
        });
      }

      res.json({ edition, items });
    } catch (error) {
      console.error('Duas catalog error:', error);
      res.status(502).json({ error: 'Kur’an duaları şu an yüklenemedi.' });
    }
  });

  app.get('/api/surah/:surahNumber', async (req, res) => {
    try {
      const surahNumber = Number(req.params.surahNumber);
      const surahMeta = SURAH_BY_NUMBER.get(surahNumber);
      if (!surahMeta) {
        res.status(400).json({ error: 'Geçersiz sure numarası.' });
        return;
      }
      const edition = parseEdition(req.query.edition);
      const { arabic, translation, transliteration } = await ensureCoreEditions(edition);

      const ayahs = [];
      for (let i = 0; i < arabic.length; i++) {
        if (arabic[i].surahNumber === surahNumber) {
          ayahs.push({
            globalNumber: arabic[i].globalNumber,
            ayahNumber: arabic[i].ayahNumber,
            juz: arabic[i].juz,
            page: arabic[i].page,
            arabicText: arabic[i].text,
            translationText: translation[i].text,
            transliterationText: transliteration[i].text,
          });
        }
      }

      const response: SurahDetailResponse = {
        surah: surahMeta,
        edition,
        ayahs,
      };
      res.json(response);
    } catch (error) {
      console.error('Surah load error:', error);
      res.status(502).json({ error: 'Sure içeriği yüklenemedi.' });
    }
  });

  app.get('/api/random', async (req, res) => {
    try {
      const edition = parseEdition(req.query.edition);
      const { arabic, translation, transliteration } = await ensureCoreEditions(edition);
      const idx = Math.floor(Math.random() * translation.length);
      const trAyah = translation[idx];
      const arAyah = arabic[idx];
      const tlAyah = transliteration[idx];
      const surahMeta = SURAH_BY_NUMBER.get(trAyah.surahNumber) ?? SURAHS[0];

      const result: SearchVerseResult = {
        globalNumber: trAyah.globalNumber,
        surahNumber: surahMeta.number,
        ayahNumber: trAyah.ayahNumber,
        turkishSurahName: surahMeta.turkishName,
        arabicSurahName: surahMeta.arabicName,
        revelationType: surahMeta.revelationType,
        juz: trAyah.juz,
        page: trAyah.page,
        arabicText: arAyah.text,
        translationText: trAyah.text,
        transliterationText: tlAyah.text,
        matchCount: 0,
      };
      res.json(result);
    } catch (error) {
      console.error('Random ayah error:', error);
      res.status(502).json({ error: 'Rastgele ayet alınamadı.' });
    }
  });

  app.get('/api/tafsir/ibn-kathir/page/:pageId', async (req, res) => {
    try {
      const pageId = Number(req.params.pageId);
      if (!Number.isInteger(pageId) || pageId < 1 || pageId > IBN_KATHIR_MAX_PAGE) {
        res.status(400).json({
          error: `Geçersiz sayfa numarası (1-${IBN_KATHIR_MAX_PAGE} arası olmalıdır).`,
        });
        return;
      }
      const page = await fetchShamelaIbnKathirPage(pageId);
      res.json(toPublicShamelaPage(page));
    } catch (error) {
      console.error('Shamela page error:', error);
      res.status(502).json({
        error: 'shamela.ws üzerinden İbn Kesîr tefsir sayfası yüklenemedi.',
      });
    }
  });

  app.get('/api/tafsir/ibn-kathir/surah/:surahNumber', async (req, res) => {
    try {
      const surahNumber = Number(req.params.surahNumber);
      const range = IBN_KATHIR_BY_SURAH.get(surahNumber);
      if (!range) {
        res.status(400).json({ error: 'Geçersiz sure numarası (0-114 arası olmalıdır).' });
        return;
      }
      const page = await fetchShamelaIbnKathirPage(range.startPage);
      res.json(toPublicShamelaPage(page));
    } catch (error) {
      console.error('Shamela surah error:', error);
      res.status(502).json({
        error: 'shamela.ws üzerinden sure tefsiri yüklenemedi.',
      });
    }
  });

  app.get('/api/tafsir/ibn-kathir/ayah/:surahNumber/:ayahNumber', async (req, res) => {
    try {
      const surahNumber = Number(req.params.surahNumber);
      const ayahNumber = Number(req.params.ayahNumber);
      const edition = parseEdition(req.query.edition);
      const surahMeta = SURAH_BY_NUMBER.get(surahNumber);
      if (
        !surahMeta ||
        !Number.isInteger(ayahNumber) ||
        ayahNumber < 1 ||
        ayahNumber > surahMeta.ayahCount
      ) {
        res.status(400).json({ error: 'Geçersiz sure veya ayet numarası.' });
        return;
      }

      const { arabic, translation } = await ensureCoreEditions(edition);
      const surahAyahNormTexts = new Map<number, string>();
      let refArabic = '';
      let refTranslation = '';

      for (let i = 0; i < arabic.length; i++) {
        if (arabic[i].surahNumber === surahNumber) {
          surahAyahNormTexts.set(arabic[i].ayahNumber, normalizeArabic(arabic[i].text));
          if (arabic[i].ayahNumber === ayahNumber) {
            refArabic = arabic[i].text;
            refTranslation = translation[i].text;
          }
        }
      }

      const page = await locateIbnKathirPageForAyah(
        surahNumber,
        ayahNumber,
        surahAyahNormTexts
      );

      res.json(
        toPublicShamelaPage(page, {
          requestedAyah: ayahNumber,
          referenceVerse: {
            surahNumber,
            ayahNumber,
            turkishSurahName: surahMeta.turkishName,
            arabicText: refArabic,
            translationText: refTranslation,
          },
        })
      );
    } catch (error) {
      console.error('Shamela ayah lookup error:', error);
      res.status(502).json({
        error: 'shamela.ws üzerinden ilgili ayetin tefsiri yüklenemedi.',
      });
    }
  });

  app.get('/api/tafsir/elmalili/surah/:surahNumber', async (req, res) => {
    try {
      const surahNumber = Number(req.params.surahNumber);
      const surahMeta = SURAH_BY_NUMBER.get(surahNumber);
      if (!surahMeta) {
        res.status(400).json({ error: 'Geçersiz sure numarası (1-114 arası olmalıdır).' });
        return;
      }
      const pageRaw = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
      const requestedPage = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;

      const parsed = await fetchElmaliliSurah(surahNumber);
      res.json(buildElmaliliPageResponse(parsed, requestedPage));
    } catch (error) {
      console.error('Elmalili surah error:', error);
      res.status(502).json({
        error: 'Elmalılı Hamdi Yazır tefsiri şu an yüklenemedi.',
      });
    }
  });

  app.get('/api/tafsir/elmalili/ayah/:surahNumber/:ayahNumber', async (req, res) => {
    try {
      const surahNumber = Number(req.params.surahNumber);
      const ayahNumber = Number(req.params.ayahNumber);
      const edition = parseEdition(req.query.edition);
      const surahMeta = SURAH_BY_NUMBER.get(surahNumber);
      if (
        !surahMeta ||
        !Number.isInteger(ayahNumber) ||
        ayahNumber < 1 ||
        ayahNumber > surahMeta.ayahCount
      ) {
        res.status(400).json({ error: 'Geçersiz sure veya ayet numarası.' });
        return;
      }

      const [parsed, core, yazirList] = await Promise.all([
        fetchElmaliliSurah(surahNumber),
        ensureCoreEditions(edition),
        loadEdition('tr.yazir'),
      ]);

      const idx = core.arabic.findIndex(
        (a) => a.surahNumber === surahNumber && a.ayahNumber === ayahNumber
      );
      const refArabic = idx !== -1 ? core.arabic[idx].text : '';
      const refTranslation = idx !== -1 ? core.translation[idx].text : '';
      const yazirMealText = idx !== -1 ? yazirList[idx]?.text : undefined;

      const { page, matchedParagraphId } = locateElmaliliAyah(
        parsed,
        ayahNumber,
        yazirMealText
      );

      res.json(
        buildElmaliliPageResponse(parsed, page, {
          requestedAyah: ayahNumber,
          matchedParagraphId,
          referenceVerse: {
            surahNumber,
            ayahNumber,
            turkishSurahName: surahMeta.turkishName,
            arabicText: refArabic,
            translationText: refTranslation,
          },
        })
      );
    } catch (error) {
      console.error('Elmalili ayah lookup error:', error);
      res.status(502).json({
        error: 'Elmalılı Hamdi Yazır tefsirinde ilgili ayet yüklenemedi.',
      });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API uç noktası bulunamadı.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      plugins: [
        {
          name: 'disable-hmr-client-ws',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs')) {
              return code.replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR WebSocket disabled */'
              );
            }
          },
        },
      ],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kur'an Fihristi sunucusu http://localhost:${PORT} adresinde çalışıyor`);
  });
}

startServer();
