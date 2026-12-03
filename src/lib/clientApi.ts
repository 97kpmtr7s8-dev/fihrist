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

  void Promise.all([
    loadEdition('quran-uthmani', originalFetch),
    loadEdition('tr.diyanet', originalFetch),
    loadEdition('tr.transliteration', originalFetch),
  ]).catch(() => {});

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const parsedUrl = new URL(rawUrl, window.location.origin);
    const pathname = parsedUrl.pathname;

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
        const juzFilter = Number.isInteger(juzFilterRaw) && juz
