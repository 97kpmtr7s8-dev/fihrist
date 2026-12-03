import { EDITIONS, SURAH_BY_NUMBER, SURAHS } from '../data/surahs.ts';
import { CURATED_DUA_SEEDS } from '../data/duas.ts';
import {
  extractTopWords,
  highlightArabicText,
  highlightTranslitText,
  highlightTurkishText,
  isArabicQuery,
  normalizeArabic,
} from './textSearch.ts';
import {
  IBN_KATHIR_BY_SURAH,
  IBN_KATHIR_MAX_PAGE,
} from '../data/ibnKathirIndex.ts';
import {
  fetchShamelaIbnKathirPage,
  locateIbnKathirPageForAyah,
  toPublicShamelaPage,
} from './shamelaTafsir.ts';
import {
  buildElmaliliPageResponse,
  fetchElmaliliSurah,
  locateElmaliliAyah,
} from './elmaliliTafsir.ts';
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
} from '../types.ts';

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

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

async function loadEdition(editionKey: CorpusEditionKey, originalFetch: typeof window.fetch): Promise<CachedAyah[]> {
  const cached = editionCache.get(editionKey);
  if (cached) return cached;

  const inflight = editionInflight.get(editionKey);
  if (inflight) return inflight;

  const loader = (async () => {
    const url = `${ALQURAN_API_BASE}/quran/${editionKey}`;
    const res = await originalFetch(url);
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

async function ensureCoreEditions(edition: EditionId, originalFetch: typeof window.fetch) {
  const [arabic, translation, transliteration] = await Promise.all([
    loadEdition('quran-uthmani', originalFetch),
    loadEdition(edition, originalFetch),
    loadEdition('tr.transliteration', originalFetch),
  ]);
  return { arabic, translation, transliteration };
}

function parseEdition(raw: string | null): EditionId {
  if (raw && VALID_EDITIONS.has(raw as EditionId)) {
    return raw as EditionId;
  }
  return 'tr.diyanet';
}

function parseScope(raw: string | null): SearchScope {
  if (raw === 'tr' || raw === 'ar' || raw === 'translit' || raw === 'auto') {
    return raw;
  }
  return 'auto';
}

function parseMode(raw: string | null): MatchMode {
  return raw === 'exact' ? 'exact' : 'stem';
}

function parseRevelation(raw: string | null): RevelationFilter {
  if (raw === 'Mekki' || raw === 'Medeni') return raw;
  return 'all';
}

function parseSort(raw: string | null): SortOrder {
  if (raw === 'surahFreq' || raw === 'shortest') return raw;
  return 'mushaf';
}

export function installClientApiInterceptor() {
  const originalFetch = window.fetch.bind(window);

  // Arka planda temel Kur'an verilerini önceden ısıt
  void Promise.all([
    loadEdition('quran-uthmani', originalFetch),
    loadEdition('tr.diyanet', originalFetch),
    loadEdition('tr.transliteration', originalFetch),
  ]).catch(() => {});

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const parsedUrl = new URL(rawUrl, window.location.origin);
    const pathname = parsedUrl.pathname;

    // Alt dizin (/fihrist/api/...) veya kök (/api/...) kontrolü
    const apiIdx = pathname.indexOf('/api/');
    if (apiIdx === -1) {
      return originalFetch(input, init);
    }

    const route = pathname.slice(apiIdx);
    const params = parsedUrl.searchParams;

    try {
      // 1. /api/search
      if (route === '/api/search') {
        const rawQuery = (params.get('q') ?? '').trim();
        const edition = parseEdition(params.get('edition'));
        const requestedScope = parseScope(params.get('scope'));
        const mode = parseMode(params.get('mode'));
        const revelation = parseRevelation(params.get('revelation'));
        const sort = parseSort(params.get('sort'));
        const surahFilterRaw = params.get('surah') ? Number(params.get('surah')) : NaN;
        const surahFilter = Number.isInteger(surahFilterRaw) && surahFilterRaw >= 1 && surahFilterRaw <= 114 ? surahFilterRaw : null;
        const juzFilterRaw = params.get('juz') ? Number(params.get('juz')) : NaN;
        const juzFilter = Number.isInteger(juzFilterRaw) && juzFilterRaw >= 1 && juzFilterRaw <= 30 ? juzFilterRaw : null;
        const pageRaw = params.get('page') ? Number(params.get('page')) : 1;
        const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
        const pageSizeRaw = params.get('pageSize') ? Number(params.get('pageSize')) : 25;
        const pageSize = Number.isInteger(pageSizeRaw) && pageSizeRaw >= 5 && pageSizeRaw <= 100 ? pageSizeRaw : 25;

        const detectedScope: 'tr' | 'ar' | 'translit' =
          requestedScope === 'auto' ? (isArabicQuery(rawQuery) ? 'ar' : 'tr') : requestedScope;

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
          return jsonResponse(emptyResponse);
        }

        const { arabic, translation, transliteration } = await ensureCoreEditions(edition, originalFetch);
        const allMatches: SearchVerseResult[] = [];
        const surahCounts = new Map<number, { turkishName: string; ayahCount: number; occurrenceCount: number }>();
        const juzCounts = new Map<number, { ayahCount: number; occurrenceCount: number }>();
        for (let j = 1; j <= 30; j++) juzCounts.set(j, { ayahCount: 0, occurrenceCount: 0 });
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

          if (surahMeta.revelationType === 'Mekki') mekkiCount++;
          else medeniCount++;

          if (revelation !== 'all' && surahMeta.revelationType !== revelation) continue;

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
            if (cleanForm) formCounts.set(cleanForm, (formCounts.get(cleanForm) ?? 0) + 1);
          }

          if (surahFilter !== null && surahMeta.number !== surahFilter) continue;
          if (juzFilter !== null && trAyah.juz !== juzFilter) continue;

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
          results: allMatches.slice(startIndex, startIndex + pageSize),
        };
        return jsonResponse(response);
      }

      // 2. /api/ayah/:surah/:ayah/compare
      const compareMatch = route.match(/^\/api\/ayah\/(\d+)\/(\d+)\/compare$/);
      if (compareMatch) {
        const surahNumber = Number(compareMatch[1]);
        const ayahNumber = Number(compareMatch[2]);
        const surahMeta = SURAH_BY_NUMBER.get(surahNumber);
        if (!surahMeta) return jsonResponse({ error: 'Geçersiz sure.' }, 400);

        const [arabic, transliteration, ...editionLists] = await Promise.all([
          loadEdition('quran-uthmani', originalFetch),
          loadEdition('tr.transliteration', originalFetch),
          ...EDITIONS.map((ed) => loadEdition(ed.id, originalFetch)),
        ]);

        const idx = arabic.findIndex((a) => a.surahNumber === surahNumber && a.ayahNumber === ayahNumber);
        if (idx === -1) return jsonResponse({ error: 'Ayet bulunamadı.' }, 404);

        const response: CompareAyahResponse = {
          globalNumber: arabic[idx].globalNumber,
          surahNumber,
          ayahNumber,
          turkishSurahName: surahMeta.turkishName,
          arabicSurahName: surahMeta.arabicName,
          revelationType: surahMeta.revelationType,
          juz: arabic[idx].juz,
          page: arabic[idx].page,
          arabicText: arabic[idx].text,
          transliterationText: transliteration[idx].text,
          translations: EDITIONS.map((ed, i) => ({
            edition: ed.id,
            name: ed.name,
            text: editionLists[i][idx].text,
          })),
        };
        return jsonResponse(response);
      }

      // 3. /api/ayah/:surah/:ayah
      const singleAyahMatch = route.match(/^\/api\/ayah\/(\d+)\/(\d+)$/);
      if (singleAyahMatch) {
        const surahNumber = Number(singleAyahMatch[1]);
        const ayahNumber = Number(singleAyahMatch[2]);
        const surahMeta = SURAH_BY_NUMBER.get(surahNumber);
        if (!surahMeta) return jsonResponse({ error: 'Geçersiz sure.' }, 400);

        const edition = parseEdition(params.get('edition'));
        const { arabic, translation, transliteration } = await ensureCoreEditions(edition, originalFetch);
        const idx = arabic.findIndex((a) => a.surahNumber === surahNumber && a.ayahNumber === ayahNumber);
        if (idx === -1) return jsonResponse({ error: 'Ayet bulunamadı.' }, 404);

        const result: SearchVerseResult = {
          globalNumber: arabic[idx].globalNumber,
          surahNumber,
          ayahNumber,
          turkishSurahName: surahMeta.turkishName,
          arabicSurahName: surahMeta.arabicName,
          revelationType: surahMeta.revelationType,
          juz: arabic[idx].juz,
          page: arabic[idx].page,
          arabicText: arabic[idx].text,
          translationText: translation[idx].text,
          transliterationText: transliteration[idx].text,
          matchCount: 0,
        };
        return jsonResponse(result);
      }

      // 4. /api/duas/catalog
      if (route === '/api/duas/catalog') {
        const edition = parseEdition(params.get('edition'));
        const { arabic, translation, transliteration } = await ensureCoreEditions(edition, originalFetch);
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
        return jsonResponse({ edition, items });
      }

      // 5. /api/surah/:surahNumber
      const surahMatch = route.match(/^\/api\/surah\/(\d+)$/);
      if (surahMatch) {
        const surahNumber = Number(surahMatch[1]);
        const surahMeta = SURAH_BY_NUMBER.get(surahNumber);
        if (!surahMeta) return jsonResponse({ error: 'Geçersiz sure.' }, 400);

        const edition = parseEdition(params.get('edition'));
        const { arabic, translation, transliteration } = await ensureCoreEditions(edition, originalFetch);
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
        const response: SurahDetailResponse = { surah: surahMeta, edition, ayahs };
        return jsonResponse(response);
      }

      // 6. /api/random
      if (route === '/api/random') {
        const edition = parseEdition(params.get('edition'));
        const { arabic, translation, transliteration } = await ensureCoreEditions(edition, originalFetch);
        const idx = Math.floor(Math.random() * translation.length);
        const trAyah = translation[idx];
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
          arabicText: arabic[idx].text,
          translationText: trAyah.text,
          transliterationText: transliteration[idx].text,
          matchCount: 0,
        };
        return jsonResponse(result);
      }

      // 7. İbn Kesîr Tefsiri
      const ikPageMatch = route.match(/^\/api\/tafsir\/ibn-kathir\/page\/(\d+)$/);
      if (ikPageMatch) {
        const pageId = Number(ikPageMatch[1]);
        if (pageId < 1 || pageId > IBN_KATHIR_MAX_PAGE) return jsonResponse({ error: 'Geçersiz sayfa.' }, 400);
        const page = await fetchShamelaIbnKathirPage(pageId);
        return jsonResponse(toPublicShamelaPage(page));
      }

      const ikSurahMatch = route.match(/^\/api\/tafsir\/ibn-kathir\/surah\/(\d+)$/);
      if (ikSurahMatch) {
        const surahNumber = Number(ikSurahMatch[1]);
        const range = IBN_KATHIR_BY_SURAH.get(surahNumber);
        if (!range) return jsonResponse({ error: 'Geçersiz sure.' }, 400);
        const page = await fetchShamelaIbnKathirPage(range.startPage);
        return jsonResponse(toPublicShamelaPage(page));
      }

      const ikAyahMatch = route.match(/^\/api\/tafsir\/ibn-kathir\/ayah\/(\d+)\/(\d+)$/);
      if (ikAyahMatch) {
        const surahNumber = Number(ikAyahMatch[1]);
        const ayahNumber = Number(ikAyahMatch[2]);
        const edition = parseEdition(params.get('edition'));
        const surahMeta = SURAH_BY_NUMBER.get(surahNumber);
        if (!surahMeta) return jsonResponse({ error: 'Geçersiz sure.' }, 400);

        const { arabic, translation } = await ensureCoreEditions(edition, originalFetch);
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

        const page = await locateIbnKathirPageForAyah(surahNumber, ayahNumber, surahAyahNormTexts);
        return jsonResponse(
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
      }

      // 8. Elmalılı Tefsiri
      const elmSurahMatch = route.match(/^\/api\/tafsir\/elmalili\/surah\/(\d+)$/);
      if (elmSurahMatch) {
        const surahNumber = Number(elmSurahMatch[1]);
        const requestedPage = Number(params.get('page') ?? 1) || 1;
        const parsed = await fetchElmaliliSurah(surahNumber);
        return jsonResponse(buildElmaliliPageResponse(parsed, requestedPage));
      }

      const elmAyahMatch = route.match(/^\/api\/tafsir\/elmalili\/ayah\/(\d+)\/(\d+)$/);
      if (elmAyahMatch) {
        const surahNumber = Number(elmAyahMatch[1]);
        const ayahNumber = Number(elmAyahMatch[2]);
        const edition = parseEdition(params.get('edition'));
        const surahMeta = SURAH_BY_NUMBER.get(surahNumber);
        if (!surahMeta) return jsonResponse({ error: 'Geçersiz sure.' }, 400);

        const [parsed, core, yazirList] = await Promise.all([
          fetchElmaliliSurah(surahNumber),
          ensureCoreEditions(edition, originalFetch),
          loadEdition('tr.yazir', originalFetch),
        ]);

        const idx = core.arabic.findIndex((a) => a.surahNumber === surahNumber && a.ayahNumber === ayahNumber);
        const refArabic = idx !== -1 ? core.arabic[idx].text : '';
        const refTranslation = idx !== -1 ? core.translation[idx].text : '';
        const yazirMealText = idx !== -1 ? yazirList[idx]?.text : undefined;

        const { page, matchedParagraphId } = locateElmaliliAyah(parsed, ayahNumber, yazirMealText);
        return jsonResponse(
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
      }

      return jsonResponse({ error: 'Uç nokta bulunamadı.' }, 404);
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Veri yüklenirken bir hata oluştu.' },
        502
      );
    }
  };
}
