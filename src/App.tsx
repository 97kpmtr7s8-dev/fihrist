import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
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
      // Fallback to a reliable well-known surah if network blips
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
      if (submittedQuery) {
        const displayQuery =
          submittedQuery.length > 26
            ? `${submittedQuery.slice(0, 26)}…`
            : submittedQuery;
        items.push({
          id: 'search-results',
          label: `Arama Sonuçları: “${displayQuery}”`,
          onClick: () => {
            closeDrawer();
            setSurahFilter(null);
            setJuzFilter(null);
            setRevelation('all');
            setPage(1);
          },
        });

        if (revelation !== 'all') {
          items.push({
            id: `revelation-${revelation}`,
            label: `${revelation} Sureler`,
            onClick: () => {
              closeDrawer();
              setSurahFilter(null);
              setJuzFilter(null);
              setPage(1);
            },
          });
        }

        if (activeSurahMeta) {
          items.push({
            id: `filter-surah-${activeSurahMeta.number}`,
            label: `${activeSurahMeta.number}. ${activeSurahMeta.turkishName} Suresi`,
            onClick: drawerSurah !== null ? closeDrawer : undefined,
          });
        } else if (juzFilter !== null) {
          items.push({
            id: `filter-juz-${juzFilter}`,
            label: `${juzFilter}. Cüz`,
            onClick: drawerSurah !== null ? closeDrawer : undefined,
          });
        }
      }
    } else if (activeTab === 'surahs') {
      items.push({
        id: 'surahs',
        label: 'Sureler Dizini',
        onClick: drawerSurah !== null ? closeDrawer : undefined,
      });
    } else if (activeTab === 'juzes') {
      items.push({
        id: 'juzes',
        label: 'Cüzler Dizini',
        onClick: drawerSurah !== null ? closeDrawer : undefined,
      });
    } else if (activeTab === 'duas') {
      items.push({
        id: 'duas',
        label: 'Kur’an Duaları',
        onClick: drawerSurah !== null ? closeDrawer : undefined,
      });
    } else if (activeTab === 'concepts') {
      items.push({
        id: 'concepts',
        label: 'Kavramlar',
        onClick: drawerSurah !== null ? closeDrawer : undefined,
      });
    } else if (activeTab === 'saved') {
      items.push({
        id: 'saved',
        label: 'Kaydedilen Ayetler',
        onClick: drawerSurah !== null ? closeDrawer : undefined,
      });
    } else if (activeTab === 'tafsir') {
      items.push({
        id: 'tafsir',
        label: 'Tefsir',
        onClick: () => {
          closeDrawer();
          if (tafsirSource === 'elmalili') {
            setElmaliliTarget({ type: 'surah', surahNumber: 1, page: 1 });
          } else {
            setTafsirTarget({ type: 'surah', surahNumber: 1 });
          }
        },
      });

      if (tafsirSource === 'elmalili') {
        items.push({
          id: 'tafsir-elmalili',
          label: 'Elmalılı Hamdi Yazır',
          onClick: () => {
            closeDrawer();
            setElmaliliTarget({ type: 'surah', surahNumber: 1, page: 1 });
          },
        });

        const surahMeta = SURAH_BY_NUMBER.get(elmaliliTarget.surahNumber);
        if (surahMeta) {
          items.push({
            id: `elmalili-surah-${surahMeta.number}`,
            label: `${surahMeta.number}. ${surahMeta.turkishName} Suresi`,
            onClick: () => {
              closeDrawer();
              setElmaliliTarget({
                type: 'surah',
                surahNumber: surahMeta.number,
                page: 1,
              });
            },
          });
        }

        if (elmaliliTarget.type === 'ayah') {
          items.push({
            id: `elmalili-ayah-${elmaliliTarget.surahNumber}-${elmaliliTarget.ayahNumber}`,
            label: `${elmaliliTarget.ayahNumber}. Ayet`,
          });
        } else if (elmaliliTarget.page > 1) {
          items.push({
            id: `elmalili-page-${elmaliliTarget.page}`,
            label: `Sayfa ${elmaliliTarget.page}`,
          });
        }
      } else {
        items.push({
          id: 'tafsir-ibn-kathir',
          label: 'İbn Kesîr',
          onClick: () => {
            closeDrawer();
            setTafsirTarget({ type: 'surah', surahNumber: 1 });
          },
        });

        const resolvedSurahNum =
          tafsirTarget.type === 'page'
            ? findSurahNumberForShamelaPage(tafsirTarget.pageId)
            : tafsirTarget.surahNumber;

        if (resolvedSurahNum === 0) {
          items.push({
            id: 'ibn-kathir-mukaddime',
            label: 'Mukaddime',
            onClick:
              tafsirTarget.type === 'page'
                ? () => {
                    closeDrawer();
                    setTafsirTarget({ type: 'surah', surahNumber: 0 });
                  }
                : undefined,
          });
        } else if (resolvedSurahNum && resolvedSurahNum >= 1) {
          const surahMeta = SURAH_BY_NUMBER.get(resolvedSurahNum);
          if (surahMeta) {
            items.push({
              id: `ibn-kathir-surah-${surahMeta.number}`,
              label: `${surahMeta.number}. ${surahMeta.turkishName} Suresi`,
              onClick: () => {
                closeDrawer();
                setTafsirTarget({ type: 'surah', surahNumber: surahMeta.number });
              },
            });
          }
        }

        if (tafsirTarget.type === 'ayah') {
          items.push({
            id: `ibn-kathir-ayah-${tafsirTarget.surahNumber}-${tafsirTarget.ayahNumber}`,
            label: `${tafsirTarget.ayahNumber}. Ayet`,
          });
        } else if (tafsirTarget.type === 'page') {
          items.push({
            id: `ibn-kathir-page-${tafsirTarget.pageId}`,
            label: `Şamile s. ${tafsirTarget.pageId}`,
          });
        }
      }
    }

    if (drawerSurah !== null) {
      const drawerMeta = SURAH_BY_NUMBER.get(drawerSurah);
      if (drawerMeta) {
        items.push({
          id: `drawer-surah-${drawerMeta.number}`,
          label: `${drawerMeta.number}. ${drawerMeta.turkishName} Suresi`,
          onClick:
            drawerHighlightAyah !== null
              ? () => setDrawerHighlightAyah(null)
              : undefined,
        });
        if (drawerHighlightAyah !== null) {
          items.push({
            id: `drawer-ayah-${drawerMeta.number}-${drawerHighlightAyah}`,
            label: `${drawerHighlightAyah}. Ayet`,
          });
        }
      }
    }

    return items;
  }, [
    activeTab,
    submittedQuery,
    revelation,
    activeSurahMeta,
    juzFilter,
    tafsirSource,
    elmaliliTarget,
    tafsirTarget,
    drawerSurah,
    drawerHighlightAyah,
  ]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F1] text-[#1B1917]">
      <TopBar
        activeTab={activeTab}
        savedCount={savedVerses.length}
        duasCount={bookmarkedDuas.length}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onRandomAyah={handleRandomAyah}
        loadingRandom={loadingRandom}
      />

      <BreadcrumbBar items={breadcrumbItems} />

      <main className="flex-1">
        {activeTab === 'surahs' && (
          <SurahDirectory onOpenSurah={handleOpenSurah} />
        )}

        {activeTab === 'juzes' && (
          <JuzDirectory onOpenVerse={handleOpenContext} />
        )}

        {activeTab === 'duas' && (
          <DuasView
            bookmarkedDuas={bookmarkedDuas}
            customCategories={customDuaCategories}
            edition={edition}
            audio={audio}
            onEditionChange={(nextEdition) => setEdition(nextEdition)}
            onSaveDua={handleSaveDua}
            onUpdateDua={handleUpdateDua}
            onRemoveDua={handleRemoveDua}
            onAddCustomCategory={handleAddCustomDuaCategory}
            onRemoveCustomCategory={handleRemoveCustomDuaCategory}
            onOpenContext={handleOpenContext}
            onOpenTafsir={handleOpenTafsir}
          />
        )}

        {activeTab === 'tafsir' && (
          <TafsirView
            source={tafsirSource}
            edition={edition}
            elmaliliTarget={elmaliliTarget}
            ibnKathirTarget={tafsirTarget}
            onSelectSource={handleSelectTafsirSource}
            onChangeElmaliliTarget={setElmaliliTarget}
            onChangeIbnKathirTarget={setTafsirTarget}
          />
        )}

        {activeTab === 'concepts' && (
          <>
            <ConceptsGallery
              standalone
              onSelectWord={(word, targetScope) =>
                runSearch(word, { scope: targetScope ?? 'auto' })
              }
            />
            <SearchTagCloud
              queries={recentQueries}
              onSelectWord={(word) => runSearch(word)}
              onClearHistory={handleClearRecentQueries}
            />
          </>
        )}

        {activeTab === 'saved' && (
          <SavedVersesView
            savedVerses={savedVerses}
            audio={audio}
            onRemove={(key) =>
              setSavedVerses((prev) => prev.filter((item) => item.key !== key))
            }
            onOpenContext={handleOpenContext}
            onGoSearch={() => setActiveTab('search')}
          />
        )}

        {activeTab === 'search' && (
          <>
            {/* Search Hero — Single Dominant Focal Anchor */}
            <section
              className={`max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 transition-all ${
                submittedQuery ? 'pt-8 pb-6' : 'pt-12 sm:pt-16 pb-10'
              }`}
            >
              <div className={submittedQuery ? 'max-w-4xl' : 'max-w-3xl mx-auto text-center'}>
                {!submittedQuery && (
                  <>
                    <p className="text-xs font-medium tracking-wider uppercase text-[#7A7368]">
                      114 Sure · 6.236 Ayet · 4 Türkçe Meal ve Arapça Metin
                    </p>
                    <h1 className="mt-3 font-serif text-4xl sm:text-5xl font-semibold tracking-tight text-[#1B1917] leading-[1.12] [text-wrap:balance]">
                      Kur’an-ı Kerim’de Kelime ve Kavram Ara
                    </h1>
                    <p className="mt-3.5 text-sm sm:text-base text-[#57524A] leading-relaxed max-w-2xl mx-auto">
                      Aradığınız Türkçe veya Arapça kelimeyi yazın; geçtiği tüm ayetleri, sure dağılımını ve dört farklı mealdeki karşılığını anında görün.
                    </p>
                  </>
                )}

                {/* Search Input Form */}
                <form
                  onSubmit={handleFormSubmit}
                  role="search"
                  className={submittedQuery ? '' : 'mt-8'}
                >
                  <div className="flex items-stretch bg-white border border-[#D4CDBE] focus-within:border-[#164E3B] focus-within:ring-2 focus-within:ring-[#164E3B]/20 rounded-xl p-1.5 shadow-[0_2px_10px_rgba(27,25,23,0.04)] transition-all">
                    <div className="flex items-center pl-3 pr-2 text-[#7A7368]">
                      <Search className="w-5 h-5" />
                    </div>
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      placeholder="Bir kelime yazın… örn. sabır, rahmet, kalp, adalet veya صبر"
                      aria-label="Kur’an’da aranacak kelime"
                      className="flex-1 min-w-0 bg-transparent py-2.5 px-1 text-base text-[#1B1917] placeholder:text-[#968E82] focus:outline-none"
                    />
                    {inputValue && (
                      <button
                        type="button"
                        onClick={handleClearSearch}
                        aria-label="Aramayı temizle"
                        className="inline-flex items-center justify-center w-10 text-[#7A7368] hover:text-[#1B1917] cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="submit"
                      className="px-5 sm:px-6 py-2.5 text-sm font-medium text-white bg-[#164E3B] hover:bg-[#113D2E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[#164E3B]"
                    >
                      Ara
                    </button>
                  </div>

                  {/* Compact Search Configuration Controls */}
                  <div
                    className={`mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2.5 text-xs ${
                      submittedQuery ? 'justify-start' : 'justify-center'
                    }`}
                  >
                    {/* Match Mode Segmented Control */}
                    <div
                      role="group"
                      aria-label="Eşleşme biçimi"
                      className="inline-flex items-center p-0.5 bg-[#EFECE4] rounded-lg"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setMode('stem');
                          setPage(1);
                        }}
                        className={`px-3 py-1.5 font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          mode === 'stem'
                            ? 'bg-white text-[#1B1917] shadow-xs'
                            : 'text-[#57524A] hover:text-[#1B1917]'
                        }`}
                      >
                        Kök / İçeren
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('exact');
                          setPage(1);
                        }}
                        className={`px-3 py-1.5 font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          mode === 'exact'
                            ? 'bg-white text-[#1B1917] shadow-xs'
                            : 'text-[#57524A] hover:text-[#1B1917]'
                        }`}
                      >
                        Tam Kelime
                      </button>
                    </div>

                    {/* Search Scope Segmented Control */}
                    <div
                      role="group"
                      aria-label="Arama alanı"
                      className="inline-flex items-center p-0.5 bg-[#EFECE4] rounded-lg"
                    >
                      {(
                        [
                          { id: 'auto', label: 'Otomatik' },
                          { id: 'tr', label: 'Türkçe Meal' },
                          { id: 'ar', label: 'Arapça' },
                          { id: 'translit', label: 'Okunuş' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setScope(opt.id);
                            if (opt.id === 'translit') setShowTransliteration(true);
                            if (opt.id === 'ar') setShowArabic(true);
                            setPage(1);
                          }}
                          className={`px-2.5 py-1.5 font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            scope === opt.id
                              ? 'bg-white text-[#1B1917] shadow-xs'
                              : 'text-[#57524A] hover:text-[#1B1917]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {/* Meal Selector */}
                    <div className="inline-flex items-center gap-2">
                      <label htmlFor="meal-select" className="text-[#7A7368] font-medium">
                        Meal:
                      </label>
                      <select
                        id="meal-select"
                        value={edition}
                        onChange={(e) => {
                          setEdition(e.target.value as EditionId);
                          setPage(1);
                        }}
                        className="bg-white border border-[#DCD6C8] rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1B1917] focus:outline-none focus:ring-2 focus:ring-[#164E3B] cursor-pointer"
                      >
                        {EDITIONS.map((ed) => (
                          <option key={ed.id} value={ed.id}>
                            {ed.shortName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </form>

                {/* Quick Example Words (unboxed clean typographic links, zero pill soup) */}
                {!submittedQuery && (
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs sm:text-[13px] text-[#7A7368]">
                    <span>Örnek aramalar:</span>
                    {QUICK_WORDS.map((word, idx) => (
                      <span key={word} className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => runSearch(word, { scope: 'tr' })}
                          className="text-[#292524] hover:text-[#164E3B] underline decoration-[#D4CDBE] underline-offset-4 hover:decoration-[#164E3B] transition-colors cursor-pointer"
                        >
                          {word}
                        </button>
                        {idx < QUICK_WORDS.length - 1 && (
                          <span aria-hidden="true" className="text-[#C7BFAE]">
                            ·
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                )}

                {/* Recent Searches Strip */}
                {!submittedQuery && recentQueries.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#7A7368]">
                    <span>Son aramalarınız:</span>
                    {recentQueries.slice(0, 6).map((item, idx, arr) => (
                      <span key={item.term} className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => runSearch(item.term)}
                          className="text-[#57524A] hover:text-[#164E3B] transition-colors cursor-pointer"
                        >
                          {item.term}
                        </button>
                        {idx < arr.length - 1 && (
                          <span aria-hidden="true" className="text-[#C7BFAE]">
                            ·
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Landing Editorial Section when no query submitted yet */}
            {!submittedQuery && (
              <>
                <ConceptsGallery
                  onSelectWord={(word, targetScope) =>
                    runSearch(word, { scope: targetScope ?? 'auto' })
                  }
                />
                <SearchTagCloud
                  queries={recentQueries}
                  onSelectWord={(word) => runSearch(word)}
                  onClearHistory={handleClearRecentQueries}
                />
              </>
            )}

            {/* Concordance Results Workspace */}
            {submittedQuery && (
              <section
                ref={resultsTopRef}
                className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pb-16"
              >
                {/* Results Summary & Filter Ribbon */}
                <div className="pt-4 pb-5 border-t border-b border-[#E4DFD3] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="min-w-0">
                    {loading && !searchData ? (
                      <div className="flex items-center gap-2 text-sm text-[#57524A]">
                        <Loader2 className="w-4 h-4 animate-spin text-[#164E3B]" />
                        <span>“{submittedQuery}” Kur’an’da taranıyor…</span>
                      </div>
                    ) : searchData ? (
                      <div className="space-y-1">
                        <p className="text-sm sm:text-[15px] text-[#1B1917] tabular-nums">
                          <span className="font-semibold">“{searchData.query}”</span> için{' '}
                          {activeSurahMeta ? (
                            <>
                              <span className="font-semibold">{activeSurahMeta.turkishName} Suresi’nde</span>{' '}
                              <span className="font-semibold text-[#164E3B]">
                                {searchData.totalAyahs.toLocaleString('tr-TR')} ayette
                              </span>{' '}
                              toplam{' '}
                              <span className="font-semibold">
                                {searchData.totalOccurrences.toLocaleString('tr-TR')} eşleşme
                              </span>
                              {searchData.surahCount > 1 && (
                                <span className="text-[#57524A]">
                                  {' '}
                                  · genel toplamda {searchData.surahCount} surede
                                </span>
                              )}
                            </>
                          ) : juzFilter !== null ? (
                            <>
                              <span className="font-semibold">{juzFilter}. Cüz’de</span>{' '}
                              <span className="font-semibold text-[#164E3B]">
                                {searchData.totalAyahs.toLocaleString('tr-TR')} ayette
                              </span>{' '}
                              toplam{' '}
                              <span className="font-semibold">
                                {searchData.totalOccurrences.toLocaleString('tr-TR')} eşleşme
                              </span>
                              {searchData.surahCount > 0 && (
                                <span className="text-[#57524A]">
                                  {' '}
                                  · genel toplamda {searchData.surahCount} surede
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              <span className="font-semibold text-[#164E3B]">
                                {searchData.totalAyahs.toLocaleString('tr-TR')} ayette
                              </span>{' '}
                              toplam{' '}
                              <span className="font-semibold">
                                {searchData.totalOccurrences.toLocaleString('tr-TR')} eşleşme
                              </span>
                              {searchData.surahCount > 0 && (
                                <span className="text-[#57524A]">
                                  {' '}
                                  · {searchData.surahCount} surede geçiyor
                                </span>
                              )}
                            </>
                          )}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#7A7368]">
                          <span>
                            Arama alanı:{' '}
                            {searchData.detectedScope === 'ar'
                              ? 'Arapça Metin'
                              : searchData.detectedScope === 'translit'
                              ? 'Okunuş'
                              : EDITIONS.find((e) => e.id === searchData.edition)?.shortName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {searchData.mode === 'exact' ? 'Tam kelime' : 'Kök ve türevler'}
                          </span>
                          {activeSurahMeta && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#164E3B] font-medium">
                                Yalnızca {activeSurahMeta.turkishName} Suresi
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSurahFilter(null);
                                  setPage(1);
                                }}
                                className="underline text-[#57524A] hover:text-[#1B1917] cursor-pointer ml-1"
                              >
                                (Kaldır)
                              </button>
                            </>
                          )}
                          {juzFilter !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#164E3B] font-medium tabular-nums">
                                Yalnızca {juzFilter}. Cüz
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setJuzFilter(null);
                                  setPage(1);
                                }}
                                className="underline text-[#57524A] hover:text-[#1B1917] cursor-pointer ml-1"
                              >
                                (Kaldır)
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {/* Secondary Filter & Reading Toggles */}
                  <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
                    {/* Mekki / Medeni Filter */}
                    <div
                      role="group"
                      aria-label="Mekki veya Medeni filtresi"
                      className="inline-flex items-center p-0.5 bg-[#EFECE4] rounded-lg"
                    >
                      {(['all', 'Mekki', 'Medeni'] as const).map((rev) => (
                        <button
                          key={rev}
                          type="button"
                          onClick={() => {
                            setRevelation(rev);
                            setSurahFilter(null);
                            setJuzFilter(null);
                            setPage(1);
                          }}
                          className={`px-2.5 py-1.5 font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            revelation === rev
                              ? 'bg-white text-[#1B1917] shadow-xs'
                              : 'text-[#57524A] hover:text-[#1B1917]'
                          }`}
                        >
                          {rev === 'all' ? 'Tümü' : rev}
                        </button>
                      ))}
                    </div>

                    {/* Sort Order */}
                    <select
                      aria-label="Sıralama"
                      value={sort}
                      onChange={(e) => {
                        setSort(e.target.value as SortOrder);
                        setPage(1);
                      }}
                      className="bg-white border border-[#DCD6C8] rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1B1917] focus:outline-none focus:ring-2 focus:ring-[#164E3B] cursor-pointer"
                    >
                      <option value="mushaf">Mushaf sırası</option>
                      <option value="surahFreq">En çok geçen sure</option>
                      <option value="shortest">En kısa ayet</option>
                    </select>

                    {/* Display toggles */}
                    <label className="inline-flex items-center gap-1.5 text-[#57524A] cursor-pointer select-none whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={showArabic}
                        onChange={(e) => setShowArabic(e.target.checked)}
                        className="accent-[#164E3B] rounded"
                      />
                      <span>Arapça</span>
                    </label>

                    <label className="inline-flex items-center gap-1.5 text-[#57524A] cursor-pointer select-none whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={showTransliteration}
                        onChange={(e) => setShowTransliteration(e.target.checked)}
                        className="accent-[#164E3B] rounded"
                      />
                      <span>Okunuş</span>
                    </label>
                  </div>
                </div>

                {/* Error State */}
                {error && (
                  <div className="mt-8 bg-white border border-[#E6C5BC] rounded-xl p-6 text-center">
                    <p className="text-sm font-medium text-[#9A3412]">{error}</p>
                    <button
                      type="button"
                      onClick={() => runSearch(submittedQuery, { resetFilters: false })}
                      className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#164E3B] hover:bg-[#113D2E] rounded-lg cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Tekrar Dene</span>
                    </button>
                  </div>
                )}

                {/* Initial Loading Skeleton */}
                {loading && !searchData && !error && (
                  <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
                    <div className="lg:col-span-8 space-y-4">
                      {[1, 2, 3].map((n) => (
                        <div
                          key={n}
                          className="bg-white border border-[#E4DFD3] rounded-xl p-6 animate-pulse"
                        >
                          <div className="h-3.5 w-48 bg-[#EFECE4] rounded" />
                          <div className="mt-6 h-7 w-3/4 ml-auto bg-[#EFECE4] rounded" />
                          <div className="mt-4 h-4 w-full bg-[#EFECE4] rounded" />
                          <div className="mt-2 h-4 w-5/6 bg-[#EFECE4] rounded" />
                        </div>
                      ))}
                    </div>
                    <div className="lg:col-span-4 space-y-4">
                      <div className="h-52 bg-[#EFECE4]/60 rounded-xl animate-pulse" />
                    </div>
                  </div>
                )}

                {/* Empty Search Result State */}
                {!loading && !error && searchData && searchData.totalAyahs === 0 && (
                  <div className="mt-10 bg-white border border-[#E4DFD3] rounded-xl p-8 sm:p-10 text-center max-w-2xl mx-auto">
                    <h2 className="font-serif text-2xl font-semibold text-[#1B1917]">
                      “{searchData.query}” için eşleşen ayet bulunamadı
                    </h2>
                    <p className="mt-2.5 text-sm text-[#57524A] leading-relaxed">
                      Seçili mealde bu kelime farklı bir eş anlamlıyla çevrilmiş olabilir veya yalnızca tam kelime eşleşmesi açık olabilir.
                    </p>
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                      {mode === 'exact' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('stem');
                            setPage(1);
                          }}
                          className="px-4 py-2 text-xs font-medium text-white bg-[#164E3B] hover:bg-[#113D2E] rounded-lg cursor-pointer"
                        >
                          Kök / İçeren aramayı dene
                        </button>
                      )}
                      {edition !== 'tr.yazir' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEdition('tr.yazir');
                            setPage(1);
                          }}
                          className="px-4 py-2 text-xs font-medium text-[#1B1917] bg-[#EFECE4] hover:bg-[#E4DFD3] rounded-lg cursor-pointer"
                        >
                          Elmalılı mealinde ara
                        </button>
                      )}
                      {(surahFilter !== null || juzFilter !== null || revelation !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSurahFilter(null);
                            setJuzFilter(null);
                            setRevelation('all');
                            setPage(1);
                          }}
                          className="px-4 py-2 text-xs font-medium text-[#1B1917] bg-[#EFECE4] hover:bg-[#E4DFD3] rounded-lg cursor-pointer"
                        >
                          Filtreleri sıfırla
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Asymmetric 70 / 30 Concordance Results Layout */}
                {!error && searchData && searchData.totalAyahs > 0 && (
                  <div
                    className={`mt-7 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start transition-opacity duration-150 ${
                      loading ? 'opacity-60' : 'opacity-100'
                    }`}
                  >
                    {/* Main Verse List (Left 8 cols) */}
                    <div className="lg:col-span-8 space-y-4">
                      {searchData.results.map((verse) => (
                        <VerseCard
                          key={verse.globalNumber}
                          verse={verse}
                          query={searchData.query}
                          detectedScope={searchData.detectedScope}
                          mode={searchData.mode}
                          edition={searchData.edition}
                          showArabic={showArabic}
                          showTransliteration={showTransliteration}
                          isSaved={savedKeys.has(`${verse.surahNumber}:${verse.ayahNumber}`)}
                          isDua={duaKeys.has(`${verse.surahNumber}:${verse.ayahNumber}`)}
                          audio={audio}
                          onToggleSave={handleToggleSave}
                          onToggleDua={handleToggleDua}
                          onOpenContext={handleOpenContext}
                          onOpenTafsir={handleOpenTafsir}
                        />
                      ))}

                      {/* Pagination */}
                      {totalPages > 1 && (
                        <nav
                          aria-label="Sayfalama"
                          className="pt-4 flex items-center justify-between gap-4 border-t border-[#E4DFD3]"
                        >
                          <button
                            type="button"
                            disabled={page <= 1}
                            onClick={() => handlePageChange(page - 1)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium bg-white border border-[#DCD6C8] text-[#1B1917] rounded-lg hover:bg-[#EFECE4] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <ChevronLeft className="w-4 h-4" />
                            <span>Önceki sayfa</span>
                          </button>

                          <span className="text-xs sm:text-sm text-[#57524A] tabular-nums">
                            Sayfa <strong className="text-[#1B1917]">{page}</strong> / {totalPages}
                          </span>

                          <button
                            type="button"
                            disabled={page >= totalPages}
                            onClick={() => handlePageChange(page + 1)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium bg-white border border-[#DCD6C8] text-[#1B1917] rounded-lg hover:bg-[#EFECE4] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <span>Sonraki sayfa</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </nav>
                      )}
                    </div>

                    {/* Right Margin Rail (4 cols) */}
                    <div className="lg:col-span-4">
                      <ConcordanceSidebar
                        data={searchData}
                        selectedSurah={surahFilter}
                        selectedJuz={juzFilter}
                        onSelectSurah={(surahNum) => {
                          setSurahFilter(surahNum);
                          if (surahNum !== null) setJuzFilter(null);
                          setPage(1);
                        }}
                        onSelectJuz={(juzNum) => {
                          setJuzFilter(juzNum);
                          if (juzNum !== null) setSurahFilter(null);
                          setPage(1);
                        }}
                        onSearchForm={(form) =>
                          runSearch(form, {
                            scope: searchData.detectedScope,
                            mode: 'exact',
                            resetFilters: false,
                          })
                        }
                        onSearchWord={(word) =>
                          runSearch(word, {
                            scope: searchData.detectedScope === 'ar' ? 'ar' : 'tr',
                            mode: 'stem',
                            resetFilters: true,
                          })
                        }
                      />
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {/* Quiet Archival Footer */}
      <footer className="border-t border-[#E4DFD3] bg-[#F4F1EA]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#7A7368]">
          <p>
            Kur’an Fihristi · Diyanet İşleri, Diyanet Vakfı, Elmalılı Hamdi Yazır ve Süleyman Ateş mealleri
          </p>
          <p>Osmani hat Arapça metin · Mişari el-Afasi tilaveti</p>
        </div>
      </footer>

      {/* Surah Context & Full Surah Reader Drawer */}
      <SurahReaderDrawer
        surahNumber={drawerSurah}
        highlightAyahNumber={drawerHighlightAyah}
        edition={edition}
        onEditionChange={(nextEdition) => setEdition(nextEdition)}
        onNavigateSurah={(nextSurah) => {
          setDrawerSurah(nextSurah);
          setDrawerHighlightAyah(null);
        }}
        onClose={() => {
          setDrawerSurah(null);
          setDrawerHighlightAyah(null);
        }}
        audio={audio}
        savedKeys={savedKeys}
        duaKeys={duaKeys}
        onToggleSave={handleToggleSave}
        onToggleDua={handleToggleDua}
        onOpenTafsir={handleOpenTafsir}
      />
    </div>
  );
}
