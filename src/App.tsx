import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Loader2,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { EDITIONS, QUICK_WORDS, SURAH_BY_NUMBER } from './data/surahs.ts';
import { useQuranAudio } from './hooks/useQuranAudio.ts';
import { TopBar } from './components/TopBar.tsx';
import type { ActiveTab } from './components/TopBar.tsx';
import { BreadcrumbBar } from './components/BreadcrumbBar.tsx';
import type { BreadcrumbItem } from './components/BreadcrumbBar.tsx';
import { VerseCard } from './components/VerseCard.tsx';
import { ConcordanceSidebar } from './components/ConcordanceSidebar.tsx';
import { SurahReaderDrawer } from './components/SurahReaderDrawer.tsx';
import { SurahDirectory } from './components/SurahDirectory.tsx';
import { JuzDirectory } from './components/JuzDirectory.tsx';
import { DuasView } from './components/DuasView.tsx';
import { SavedVersesView } from './components/SavedVersesView.tsx';
import { ConceptsGallery } from './components/ConceptsGallery.tsx';
import { SearchTagCloud } from './components/SearchTagCloud.tsx';
import { TafsirView } from './components/TafsirView.tsx';
import type { ElmaliliTarget } from './components/ElmaliliView.tsx';
import type { TafsirTarget } from './components/IbnKathirView.tsx';
import { ApiKeyModal } from './components/ApiKeyModal.tsx';
import { getSavedGeminiKey } from './lib/geminiClient.ts';
import { CURATED_DUA_SEEDS, DEFAULT_DUA_CATEGORIES } from './data/duas.ts';
import { findSurahNumberForShamelaPage } from './data/ibnKathirIndex.ts';
import { normalizeTurkish } from './lib/textSearch.ts';
import type {
  BookmarkedDua,
  EditionId,
  MatchMode,
  RecentQueryEntry,
  RevelationFilter,
  SavedVerse,
  SearchResponse,
  SearchScope,
  SearchVerseResult,
  SortOrder,
  TafsirSource,
} from './types.ts';

const SAVED_STORAGE_KEY = 'kuran-fihristi-saved-v1';
const RECENT_STORAGE_KEY = 'kuran-fihristi-recent-v1';
const DUAS_STORAGE_KEY = 'kuran-fihristi-duas-v1';
const DUA_CATEGORIES_STORAGE_KEY = 'kuran-fihristi-dua-cats-v1';

function loadSavedVerses(): SavedVerse[] {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadRecentQueries(): RecentQueryEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const migrated: RecentQueryEntry[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const item = parsed[i];
      if (typeof item === 'string' && item.trim()) {
        migrated.push({
          term: item.trim(),
          count: 1,
          lastSearchedAt: now - i * 1000,
        });
      } else if (
        item &&
        typeof item === 'object' &&
        typeof item.term === 'string' &&
        item.term.trim()
      ) {
        migrated.push({
          term: item.term.trim(),
          count:
            typeof item.count === 'number' && Number.isFinite(item.count) && item.count >= 1
              ? Math.floor(item.count)
              : 1,
          lastSearchedAt:
            typeof item.lastSearchedAt === 'number' && Number.isFinite(item.lastSearchedAt)
              ? item.lastSearchedAt
              : now - i * 1000,
        });
      }
    }
    return migrated.slice(0, 24);
  } catch {
    return [];
  }
}

function loadBookmarkedDuas(): BookmarkedDua[] {
  try {
    const raw = localStorage.getItem(DUAS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadCustomDuaCategories(): string[] {
  try {
    const raw = localStorage.getItem(DUA_CATEGORIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('search');

  // Gemini API Key Modal state
  const [isApiModalOpen, setIsApiModalOpen] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(() => Boolean(getSavedGeminiKey()));

  // Search form & parameters
  const [inputValue, setInputValue] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [edition, setEdition] = useState<EditionId>('tr.diyanet');
  const [scope, setScope] = useState<SearchScope>('auto');
  const [mode, setMode] = useState<MatchMode>('stem');
  const [revelation, setRevelation] = useState<RevelationFilter>('all');
  const [surahFilter, setSurahFilter] = useState<number | null>(null);
  const [juzFilter, setJuzFilter] = useState<number | null>(null);
  const [sort, setSort] = useState<SortOrder>('mushaf');
  const [page, setPage] = useState(1);

  // Display options
  const [showArabic, setShowArabic] = useState(true);
  const [showTransliteration, setShowTransliteration] = useState(false);

  // Search result state
  const [searchData, setSearchData] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Saved verses, curated duas & recent queries
  const [savedVerses, setSavedVerses] = useState<SavedVerse[]>(loadSavedVerses);
  const [bookmarkedDuas, setBookmarkedDuas] = useState<BookmarkedDua[]>(loadBookmarkedDuas);
  const [customDuaCategories, setCustomDuaCategories] = useState<string[]>(loadCustomDuaCategories);
  const [recentQueries, setRecentQueries] = useState<RecentQueryEntry[]>(loadRecentQueries);

  // Reader drawer state
  const [drawerSurah, setDrawerSurah] = useState<number | null>(null);
  const [drawerHighlightAyah, setDrawerHighlightAyah] = useState<number | null>(null);
  const [loadingRandom, setLoadingRandom] = useState(false);

  // Tafsir reader state (Elmalılı Hamdi Yazır Turkish + İbn Kesîr Arabic)
  const [tafsirSource, setTafsirSource] = useState<TafsirSource>('elmalili');
  const [elmaliliTarget, setElmaliliTarget] = useState<ElmaliliTarget>({
    type: 'surah',
    surahNumber: 1,
    page: 1,
  });
  const [tafsirTarget, setTafsirTarget] = useState<TafsirTarget>({
    type: 'surah',
    surahNumber: 1,
  });

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const resultsTopRef = useRef<HTMLDivElement | null>(null);
  const audio = useQuranAudio();

  const savedKeys = useMemo(
    () => new Set(savedVerses.map((v) => v.key)),
    [savedVerses]
  );

  const duaKeys = useMemo(
    () => new Set(bookmarkedDuas.map((d) => d.key)),
    [bookmarkedDuas]
  );

  // Persist bookmarks, curated duas & recent queries
  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedVerses));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedVerses]);

  useEffect(() => {
    try {
      localStorage.setItem(DUAS_STORAGE_KEY, JSON.stringify(bookmarkedDuas));
    } catch {
      // Ignore storage quota errors
    }
  }, [bookmarkedDuas]);

  useEffect(() => {
    try {
      localStorage.setItem(DUA_CATEGORIES_STORAGE_KEY, JSON.stringify(customDuaCategories));
    } catch {
      // Ignore storage quota errors
    }
  }, [customDuaCategories]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentQueries));
    } catch {
      // Ignore storage quota errors
    }
  }, [recentQueries]);

  // Execute search whenever committed query or filter options change
  useEffect(() => {
    const trimmed = submittedQuery.trim();
    if (!trimmed) {
      setSearchData(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({
      q: trimmed,
      edition,
      scope,
      mode,
      revelation,
      sort,
      page: String(page),
      pageSize: '25',
    });
    if (surahFilter !== null) {
      params.set('surah', String(surahFilter));
    }
    if (juzFilter !== null) {
      params.set('juz', String(juzFilter));
    }

    fetch(`/api/search?${params.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'Arama sırasında bir hata oluştu.');
        }
        return res.json() as Promise<SearchResponse>;
      })
      .then((data) => {
        setSearchData(data);
        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error
            ? err.message
            : 'Kur’an verilerine ulaşılırken bir sorun oluştu.'
        );
        setLoading(false);
      });

    return () => controller.abort();
  }, [submittedQuery, edition, scope, mode, revelation, surahFilter, juzFilter, sort, page]);

  const recordRecentQuery = useCallback((word: string) => {
    const cleaned = word.trim();
    if (!cleaned) return;
    const normalized = normalizeTurkish(cleaned);
    const now = Date.now();
    setRecentQueries((prev) => {
      const existing = prev.find((item) => normalizeTurkish(item.term) === normalized);
      const rest = prev.filter((item) => normalizeTurkish(item.term) !== normalized);
      const updated: RecentQueryEntry = existing
        ? {
            term: existing.term,
            count: existing.count + 1,
            lastSearchedAt: now,
          }
        : {
            term: cleaned,
            count: 1,
            lastSearchedAt: now,
          };
      return [updated, ...rest].slice(0, 24);
    });
  }, []);

  const handleClearRecentQueries = useCallback(() => {
    setRecentQueries([]);
  }, []);

  const runSearch = useCallback(
    (
      word: string,
      options?: { scope?: SearchScope; mode?: MatchMode; resetFilters?: boolean }
    ) => {
      const cleaned = word.trim();
      setActiveTab('search');
      setInputValue(cleaned);
      setSubmittedQuery(cleaned);
      setPage(1);
      if (options?.scope) setScope(options.scope);
      if (options?.mode) setMode(options.mode);
      if (options?.resetFilters !== false) {
        setSurahFilter(null);
        setJuzFilter(null);
        setRevelation('all');
      }
      if (cleaned) {
        recordRecentQuery(cleaned);
      }
    },
    [recordRecentQuery]
  );

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    runSearch(inputValue, { scope: scope === 'auto' ? 'auto' : scope });
  };

  const handleClearSearch = () => {
    setInputValue('');
    setSubmittedQuery('');
    setSurahFilter(null);
    setJuzFilter(null);
    setRevelation('all');
    setPage(1);
    setSearchData(null);
    setError(null);
    searchInputRef.current?.focus();
  };

  const handleToggleSave = useCallback(
    (verse: SearchVerseResult) => {
      const key = `${verse.surahNumber}:${verse.ayahNumber}`;
      setSavedVerses((prev) => {
        if (prev.some((v) => v.key === key)) {
          return prev.filter((v) => v.key !== key);
        }
        const entry: SavedVerse = {
          key,
          globalNumber: verse.globalNumber,
          surahNumber: verse.surahNumber,
          ayahNumber: verse.ayahNumber,
          turkishSurahName: verse.turkishSurahName,
          arabicSurahName: verse.arabicSurahName,
          revelationType: verse.revelationType,
          juz: verse.juz,
          page: verse.page,
          arabicText: verse.arabicText,
          translationText: verse.translationText,
          transliterationText: verse.transliterationText,
          edition,
          savedAt: new Date().toISOString(),
        };
        return [entry, ...prev];
      });
    },
    [edition]
  );

  const handleSaveDua = useCallback((dua: BookmarkedDua) => {
    setBookmarkedDuas((prev) => {
      const rest = prev.filter((item) => item.key !== dua.key);
      return [dua, ...rest];
    });
  }, []);

  const handleToggleDua = useCallback(
    (verse: SearchVerseResult) => {
      const key = `${verse.surahNumber}:${verse.ayahNumber}`;
      setBookmarkedDuas((prev) => {
        if (prev.some((d) => d.key === key)) {
          return prev.filter((d) => d.key !== key);
        }
        const seed = CURATED_DUA_SEEDS.find(
          (s) => s.surahNumber === verse.surahNumber && s.ayahNumber === verse.ayahNumber
        );
        const entry: BookmarkedDua = {
          key,
          globalNumber: verse.globalNumber,
          surahNumber: verse.surahNumber,
          ayahNumber: verse.ayahNumber,
          turkishSurahName: verse.turkishSurahName,
          arabicSurahName: verse.arabicSurahName,
          revelationType: verse.revelationType,
          juz: verse.juz,
          page: verse.page,
          arabicText: verse.arabicText,
          translationText: verse.translationText,
          transliterationText: verse.transliterationText,
          edition,
          title:
            seed?.title ??
            `${verse.turkishSurahName} Suresi ${verse.ayahNumber}. Ayet Duası`,
          category: seed?.category ?? DEFAULT_DUA_CATEGORIES[0],
          note: seed?.context ?? '',
          addedAt: new Date().toISOString(),
        };
        return [entry, ...prev];
      });
    },
    [edition]
  );

  const handleUpdateDua = useCallback(
    (
      key: string,
      patch: Partial<Pick<BookmarkedDua, 'category' | 'title' | 'note'>>
    ) => {
      setBookmarkedDuas((prev) =>
        prev.map((item) => (item.key === key ? { ...item, ...patch } : item))
      );
    },
    []
  );

  const handleRemoveDua = useCallback((key: string) => {
    setBookmarkedDuas((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const handleAddCustomDuaCategory = useCallback((name: string) => {
    const cleaned = name.trim();
    if (!cleaned) return;
    setCustomDuaCategories((prev) => {
      if (
        DEFAULT_DUA_CATEGORIES.includes(cleaned) ||
        prev.includes(cleaned)
      ) {
        return prev;
      }
      return [...prev, cleaned];
    });
  }, []);

  const handleRemoveCustomDuaCategory = useCallback((name: string) => {
    setCustomDuaCategories((prev) => prev.filter((cat) => cat !== name));
  }, []);

  const handleOpenContext = useCallback((surahNumber: number, ayahNumber: number) => {
    setDrawerSurah(surahNumber);
    setDrawerHighlightAyah(ayahNumber);
  }, []);

  const handleOpenSurah = useCallback((surahNumber: number) => {
    setDrawerSurah(surahNumber);
    setDrawerHighlightAyah(null);
  }, []);

  const handleOpenTafsir = useCallback((surahNumber: number, ayahNumber: number) => {
    setDrawerSurah(null);
    setDrawerHighlightAyah(null);
    setElmaliliTarget({ type: 'ayah', surahNumber, ayahNumber });
    setTafsirTarget({ type: 'ayah', surahNumber, ayahNumber });
    setActiveTab('tafsir');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectTafsirSource = useCallback(
    (nextSource: TafsirSource) => {
      if (nextSource === tafsirSource) return;
      if (nextSource === 'ibn-kathir') {
        if (elmaliliTarget.type === 'ayah') {
          setTafsirTarget({
            type: 'ayah',
            surahNumber: elmaliliTarget.surahNumber,
            ayahNumber: elmaliliTarget.ayahNumber,
          });
        } else {
          setTafsirTarget({
            type: 'surah',
            surahNumber: elmaliliTarget.surahNumber,
          });
        }
      } else {
        if (tafsirTarget.type === 'ayah') {
          setElmaliliTarget({
            type: 'ayah',
            surahNumber: tafsirTarget.surahNumber,
            ayahNumber: tafsirTarget.ayahNumber,
          });
        } else if (tafsirTarget.type === 'surah' && tafsirTarget.surahNumber >= 1) {
          setElmaliliTarget({
            type: 'surah',
            surahNumber: tafsirTarget.surahNumber,
            page: 1,
          });
        }
      }
      setTafsirSource(nextSource);
    },
    [tafsirSource, elmaliliTarget, tafsirTarget]
  );

  const handleRandomAyah = useCallback(async () => {
    setLoadingRandom(true);
    try {
      const res = await fetch(`/api/random?edition=${encodeURIComponent(edition)}`);
      if (!res.ok) throw new Error('Rastgele ayet alınamadı');
      const verse = (await res.json()) as SearchVerseResult;
      setDrawerSurah(verse.surahNumber);
      setDrawerHighlightAyah(verse.ayahNumber);
    } catch {
      setDrawerSurah(94);
      setDrawerHighlightAyah(5);
    } finally {
      setLoadingRandom(false);
    }
  }, [edition]);

  const totalPages = searchData
    ? Math.max(1, Math.ceil(searchData.totalAyahs / searchData.pageSize))
    : 1;

  const activeSurahMeta = surahFilter ? SURAH_BY_NUMBER.get(surahFilter) : null;

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const breadcrumbItems = useMemo<BreadcrumbItem[]>(() => {
    const closeDrawer = () => {
      setDrawerSurah(null);
      setDrawerHighlightAyah(null);
    };

    const goHome = () => {
      closeDrawer();
      setActiveTab('search');
      setInputValue('');
      setSubmittedQuery('');
      setSurahFilter(null);
      setJuzFilter(null);
      setRevelation('all');
      setPage(1);
      setSearchData(null);
      setError(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const items: BreadcrumbItem[] = [
      {
        id: 'home',
        label: 'Ana Sayfa',
        onClick:
          activeTab !== 'search' || Boolean(submittedQuery) || drawerSurah !== null
            ? goHome
            : undefined,
      },
    ];

    if (activeTab === 'search') {
      if (
