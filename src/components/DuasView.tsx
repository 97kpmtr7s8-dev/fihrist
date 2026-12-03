import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  Copy,
  FolderPlus,
  Loader2,
  Pause,
  Pencil,
  Plus,
  ScrollText,
  Search,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { DEFAULT_DUA_CATEGORIES } from '../data/duas.ts';
import { EDITIONS, SURAHS, SURAH_BY_NUMBER } from '../data/surahs.ts';
import { foldTurkish } from '../lib/textSearch.ts';
import type { QuranAudioState } from '../hooks/useQuranAudio.ts';
import type {
  BookmarkedDua,
  EditionId,
  HydratedDuaItem,
  SearchVerseResult,
} from '../types.ts';

type DuasSubView = 'collection' | 'catalog';

interface DuasViewProps {
  bookmarkedDuas: BookmarkedDua[];
  customCategories: string[];
  edition: EditionId;
  audio: QuranAudioState;
  onEditionChange: (edition: EditionId) => void;
  onSaveDua: (dua: BookmarkedDua) => void;
  onUpdateDua: (
    key: string,
    patch: Partial<Pick<BookmarkedDua, 'category' | 'title' | 'note'>>
  ) => void;
  onRemoveDua: (key: string) => void;
  onAddCustomCategory: (name: string) => void;
  onRemoveCustomCategory: (name: string) => void;
  onOpenContext: (surahNumber: number, ayahNumber: number) => void;
  onOpenTafsir: (surahNumber: number, ayahNumber: number) => void;
}

export function DuasView({
  bookmarkedDuas,
  customCategories,
  edition,
  audio,
  onEditionChange,
  onSaveDua,
  onUpdateDua,
  onRemoveDua,
  onAddCustomCategory,
  onRemoveCustomCategory,
  onOpenContext,
  onOpenTafsir,
}: DuasViewProps) {
  const [subView, setSubView] = useState<DuasSubView>(() =>
    bookmarkedDuas.length > 0 ? 'collection' : 'catalog'
  );
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [filterText, setFilterText] = useState('');
  const [showTranslit, setShowTranslit] = useState(false);

  // Catalog state (fetched live for current edition)
  const [catalog, setCatalog] = useState<HydratedDuaItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Category creation inline state
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  // Add-any-ayah composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerSurah, setComposerSurah] = useState<number>(2);
  const [composerAyah, setComposerAyah] = useState<number>(201);
  const [composerCategory, setComposerCategory] = useState<string>(DEFAULT_DUA_CATEGORIES[0]);
  const [composerTitle, setComposerTitle] = useState('');
  const [composerNote, setComposerNote] = useState('');
  const [previewVerse, setPreviewVerse] = useState<SearchVerseResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Per-card copy & inline note editing state
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [editingNoteValue, setEditingNoteValue] = useState('');
  const [editingTitleValue, setEditingTitleValue] = useState('');

  const allCategories = useMemo(() => {
    const merged = [...DEFAULT_DUA_CATEGORIES];
    for (const cat of customCategories) {
      if (!merged.includes(cat)) merged.push(cat);
    }
    for (const dua of bookmarkedDuas) {
      if (dua.category && !merged.includes(dua.category)) {
        merged.push(dua.category);
      }
    }
    return merged;
  }, [customCategories, bookmarkedDuas]);

  const bookmarkedByKey = useMemo(() => {
    const map = new Map<string, BookmarkedDua>();
    for (const dua of bookmarkedDuas) {
      map.set(dua.key, dua);
    }
    return map;
  }, [bookmarkedDuas]);

  // Fetch curated Quranic duas for current edition
  useEffect(() => {
    const controller = new AbortController();
    setCatalogLoading(true);
    setCatalogError(null);

    fetch(`/api/duas/catalog?edition=${encodeURIComponent(edition)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Kur’an duaları şu an yüklenemedi.');
        return res.json() as Promise<{ edition: EditionId; items: HydratedDuaItem[] }>;
      })
      .then((data) => {
        setCatalog(data.items);
        setCatalogLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setCatalogError(
          err instanceof Error ? err.message : 'Kur’an duaları şu an yüklenemedi.'
        );
        setCatalogLoading(false);
      });

    return () => controller.abort();
  }, [edition]);

  // Fetch live ayah preview when Add-Ayah composer is open
  const selectedComposerSurahMeta = SURAH_BY_NUMBER.get(composerSurah) ?? SURAHS[1];

  useEffect(() => {
    if (!composerOpen) return;
    const maxAyah = selectedComposerSurahMeta.ayahCount;
    const safeAyah = Math.min(Math.max(1, composerAyah), maxAyah);
    const controller = new AbortController();
    setPreviewLoading(true);
    setPreviewError(null);

    fetch(`/api/ayah/${composerSurah}/${safeAyah}?edition=${encodeURIComponent(edition)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Ayet önizlemesi alınamadı.');
        return res.json() as Promise<SearchVerseResult>;
      })
      .then((verse) => {
        setPreviewVerse(verse);
        setPreviewLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setPreviewVerse(null);
        setPreviewError('Seçilen ayet yüklenemedi.');
        setPreviewLoading(false);
      });

    return () => controller.abort();
  }, [composerOpen, composerSurah, composerAyah, edition, selectedComposerSurahMeta.ayahCount]);

  // Category counts for whichever view is currently active
  const categoryCounts = useMemo(() => {
    const source = subView === 'collection' ? bookmarkedDuas : catalog;
    const counts = new Map<string, number>();
    for (const item of source) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return counts;
  }, [subView, bookmarkedDuas, catalog]);

  const filteredCollection = useMemo(() => {
    const q = foldTurkish(filterText.trim());
    return bookmarkedDuas.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        foldTurkish(item.title).includes(q) ||
        foldTurkish(item.category).includes(q) ||
        foldTurkish(item.note).includes(q) ||
        foldTurkish(item.turkishSurahName).includes(q) ||
        foldTurkish(item.translationText).includes(q) ||
        `${item.surahNumber}:${item.ayahNumber}`.includes(q)
      );
    });
  }, [bookmarkedDuas, activeCategory, filterText]);

  const filteredCatalog = useMemo(() => {
    const q = foldTurkish(filterText.trim());
    return catalog.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        foldTurkish(item.title).includes(q) ||
        foldTurkish(item.category).includes(q) ||
        foldTurkish(item.context).includes(q) ||
        foldTurkish(item.turkishSurahName).includes(q) ||
        foldTurkish(item.translationText).includes(q) ||
        `${item.surahNumber}:${item.ayahNumber}`.includes(q)
      );
    });
  }, [catalog, activeCategory, filterText]);

  const handleCopy = async (item: {
    key: string;
    translationText: string;
    arabicText: string;
    turkishSurahName: string;
    surahNumber: number;
    ayahNumber: number;
  }) => {
    const formatted = `${item.translationText}\n\n${item.arabicText}\n— ${item.turkishSurahName} Suresi, ${item.ayahNumber}. Ayet (${item.surahNumber}:${item.ayahNumber})`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedKey(item.key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleBookmarkCatalogItem = (item: HydratedDuaItem) => {
    if (bookmarkedByKey.has(item.key)) {
      onRemoveDua(item.key);
      return;
    }
    const entry: BookmarkedDua = {
      key: item.key,
      globalNumber: item.globalNumber,
      surahNumber: item.surahNumber,
      ayahNumber: item.ayahNumber,
      turkishSurahName: item.turkishSurahName,
      arabicSurahName: item.arabicSurahName,
      revelationType: item.revelationType,
      juz: item.juz,
      page: item.page,
      arabicText: item.arabicText,
      translationText: item.translationText,
      transliterationText: item.transliterationText,
      edition: item.edition,
      title: item.title,
      category: item.category,
      note: item.context,
      addedAt: new Date().toISOString(),
    };
    onSaveDua(entry);
  };

  const handleComposerSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!previewVerse) return;
    const key = `${previewVerse.surahNumber}:${previewVerse.ayahNumber}`;
    const trimmedTitle =
      composerTitle.trim() ||
      `${previewVerse.turkishSurahName} Suresi ${previewVerse.ayahNumber}. Ayet Duası`;
    const entry: BookmarkedDua = {
      key,
      globalNumber: previewVerse.globalNumber,
      surahNumber: previewVerse.surahNumber,
      ayahNumber: previewVerse.ayahNumber,
      turkishSurahName: previewVerse.turkishSurahName,
      arabicSurahName: previewVerse.arabicSurahName,
      revelationType: previewVerse.revelationType,
      juz: previewVerse.juz,
      page: previewVerse.page,
      arabicText: previewVerse.arabicText,
      translationText: previewVerse.translationText,
      transliterationText: previewVerse.transliterationText,
      edition,
      title: trimmedTitle,
      category: composerCategory || DEFAULT_DUA_CATEGORIES[0],
      note: composerNote.trim(),
      addedAt: new Date().toISOString(),
    };
    onSaveDua(entry);
    setComposerTitle('');
    setComposerNote('');
    setComposerOpen(false);
    setSubView('collection');
    setActiveCategory('all');
  };

  const handleCreateCategorySubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newCategoryName.trim();
    if (!cleaned) return;
    onAddCustomCategory(cleaned);
    setComposerCategory(cleaned);
    setNewCategoryName('');
    setAddingCategory(false);
  };

  const startEditingNote = (dua: BookmarkedDua) => {
    setEditingNoteKey(dua.key);
    setEditingTitleValue(dua.title);
    setEditingNoteValue(dua.note);
  };

  const saveEditingNote = (key: string) => {
    onUpdateDua(key, {
      title: editingTitleValue.trim() || 'Kur’an Duası',
      note: editingNoteValue.trim(),
    });
    setEditingNoteKey(null);
  };

  const defaultCategorySet = useMemo(() => new Set(DEFAULT_DUA_CATEGORIES), []);

  return (
    <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
      {/* Editorial Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-[#E4DFD3]">
        <div>
          <p className="text-xs font-medium tracking-wider uppercase text-[#7A7368] tabular-nums">
            Kur’an’dan Yakarışlar · Kişisel Dua Koleksiyonu
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#1B1917] [text-wrap:balance]">
            Kur’an Duaları
          </h1>
          <p className="mt-2 text-sm text-[#57524A] max-w-2xl leading-relaxed">
            Kur’an-ı Kerim’deki dua ayetlerini keşfedin, kendi koleksiyonunuza kaydedin ve kategorilere ayırarak dilediğiniz an okuyup dinleyin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setComposerOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#164E3B] hover:bg-[#113D2E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#164E3B]"
          >
            {composerOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{composerOpen ? 'Formu Kapat' : 'Kur’an’dan Ayet Ekle'}</span>
          </button>
        </div>
      </div>

      {/* Inline Composer: Add Any Ayah from the Quran into Duas */}
      {composerOpen && (
        <form
          onSubmit={handleComposerSubmit}
          className="mt-6 bg-white border border-[#D4CDBE] rounded-xl p-5 sm:p-6"
        >
          <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-[#EFECE4]">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#1B1917]">
                Koleksiyona Yeni Dua Ayeti Ekle
              </h2>
              <p className="mt-0.5 text-xs text-[#7A7368]">
                114 sure içinden herhangi bir ayeti seçin, kategori atayın ve kişisel notunuzu ekleyin.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div>
              <label htmlFor="dua-surah-select" className="block font-medium text-[#57524A] mb-1.5">
                Sure
              </label>
              <select
                id="dua-surah-select"
                value={composerSurah}
                onChange={(e) => {
                  const nextSurah = Number(e.target.value);
                  setComposerSurah(nextSurah);
                  const max = SURAH_BY_NUMBER.get(nextSurah)?.ayahCount ?? 1;
                  if (composerAyah > max) setComposerAyah(1);
                }}
                className="w-full bg-[#F8F6F1] border border-[#DCD6C8] rounded-lg px-3 py-2 text-sm text-[#1B1917] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
              >
                {SURAHS.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {s.turkishName} ({s.ayahCount} ayet)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="dua-ayah-input" className="block font-medium text-[#57524A] mb-1.5">
                Ayet No (1–{selectedComposerSurahMeta.ayahCount})
              </label>
              <input
                id="dua-ayah-input"
                type="number"
                min={1}
                max={selectedComposerSurahMeta.ayahCount}
                value={composerAyah}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) {
                    setComposerAyah(
                      Math.min(Math.max(1, Math.floor(val)), selectedComposerSurahMeta.ayahCount)
                    );
                  }
                }}
                className="w-full bg-[#F8F6F1] border border-[#DCD6C8] rounded-lg px-3 py-2 text-sm text-[#1B1917] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
              />
            </div>

            <div>
              <label htmlFor="dua-category-select" className="block font-medium text-[#57524A] mb-1.5">
                Kategori
              </label>
              <select
                id="dua-category-select"
                value={composerCategory}
                onChange={(e) => setComposerCategory(e.target.value)}
                className="w-full bg-[#F8F6F1] border border-[#DCD6C8] rounded-lg px-3 py-2 text-sm text-[#1B1917] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
              >
                {allCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="dua-title-input" className="block font-medium text-[#57524A] mb-1.5">
                Dua Başlığı (isteğe bağlı)
              </label>
              <input
                id="dua-title-input"
                type="text"
                maxLength={90}
                value={composerTitle}
                onChange={(e) => setComposerTitle(e.target.value)}
                placeholder="örn. Sabah sığınma duası"
                className="w-full bg-[#F8F6F1] border border-[#DCD6C8] rounded-lg px-3 py-2 text-sm text-[#1B1917] placeholder:text-[#968E82] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
              />
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="dua-note-input" className="block text-xs font-medium text-[#57524A] mb-1.5">
              Kişisel Not (isteğe bağlı)
            </label>
            <input
              id="dua-note-input"
              type="text"
              maxLength={200}
              value={composerNote}
              onChange={(e) => setComposerNote(e.target.value)}
              placeholder="Ne zaman okumak istediğiniz veya kısa bir hatırlatma…"
              className="w-full bg-[#F8F6F1] border border-[#DCD6C8] rounded-lg px-3 py-2 text-sm text-[#1B1917] placeholder:text-[#968E82] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
            />
          </div>

          {/* Live Ayah Preview */}
          <div className="mt-5 pt-4 border-t border-[#EFECE4]">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#7A7368]">
              Seçili Ayet Önizlemesi
            </p>
            {previewLoading ? (
              <div className="mt-3 flex items-center gap-2 text-xs text-[#7A7368]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#164E3B]" />
                <span>Ayet metni getiriliyor…</span>
              </div>
            ) : previewError ? (
              <p className="mt-2 text-xs text-[#9A3412]">{previewError}</p>
            ) : previewVerse ? (
              <div className="mt-3">
                <p
                  dir="rtl"
                  lang="ar"
                  className="font-arabic text-xl sm:text-2xl leading-[2.05] text-[#1B1917] text-right"
                >
                  {previewVerse.arabicText}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#292524] max-w-[70ch]">
                  {previewVerse.translationText}
                </p>
              </div>
            ) : null}
          </div>

          <div className="mt-5 pt-4 border-t border-[#EFECE4] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-4 py-2 text-xs font-medium text-[#57524A] hover:text-[#1B1917] cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={!previewVerse || previewLoading}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs sm:text-sm font-medium text-white bg-[#164E3B] hover:bg-[#113D2E] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>Dualarıma Ekle</span>
            </button>
          </div>
        </form>
      )}

      {/* Primary View Switch & Utility Controls */}
      <div className="mt-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#EFECE4]">
        <div
          role="tablist"
          aria-label="Dua görünümü"
          className="inline-flex items-center p-1 bg-[#EFECE4] rounded-lg self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'collection'}
            onClick={() => {
              setSubView('collection');
              setActiveCategory('all');
            }}
            className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
              subView === 'collection'
                ? 'bg-white text-[#1B1917] shadow-xs'
                : 'text-[#57524A] hover:text-[#1B1917]'
            }`}
          >
            Koleksiyonum ({bookmarkedDuas.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'catalog'}
            onClick={() => {
              setSubView('catalog');
              setActiveCategory('all');
            }}
            className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
              subView === 'catalog'
                ? 'bg-white text-[#1B1917] shadow-xs'
                : 'text-[#57524A] hover:text-[#1B1917]'
            }`}
          >
            Kur’an’dan Seçme Dualar ({catalog.length || 16})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#7A7368] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Dua, sure veya not ara…"
              aria-label="Dualar içinde ara"
              className="pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-[#DCD6C8] rounded-lg w-52 text-[#1B1917] placeholder:text-[#968E82] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
            />
          </div>

          <select
            aria-label="Meal seçimi"
            value={edition}
            onChange={(e) => onEditionChange(e.target.value as EditionId)}
            className="bg-white border border-[#DCD6C8] rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1B1917] focus:outline-none focus:ring-2 focus:ring-[#164E3B] cursor-pointer"
          >
            {EDITIONS.map((ed) => (
              <option key={ed.id} value={ed.id}>
                {ed.shortName}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-[#57524A] cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={showTranslit}
              onChange={(e) => setShowTranslit(e.target.checked)}
              className="accent-[#164E3B] rounded"
            />
            <span>Okunuş</span>
          </label>
        </div>
      </div>

      {/* Interactive Category Filter Bar + Custom Category Management */}
      <div className="py-4 border-b border-[#EFECE4] flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveCategory('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
            activeCategory === 'all'
              ? 'bg-[#164E3B] text-white'
              : 'bg-[#EFECE4] text-[#57524A] hover:text-[#1B1917]'
          }`}
        >
          Tümü ({subView === 'collection' ? bookmarkedDuas.length : catalog.length})
        </button>

        {allCategories.map((category) => {
          const count = categoryCounts.get(category) ?? 0;
          const isCustom = !defaultCategorySet.has(category);
          const isActive = activeCategory === category;
          return (
            <div key={category} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => setActiveCategory(category)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  isCustom && count === 0 ? 'rounded-l-md' : 'rounded-md'
                } ${
                  isActive
                    ? 'bg-[#164E3B] text-white'
                    : 'bg-[#EFECE4] text-[#57524A] hover:text-[#1B1917]'
                }`}
              >
                {category} ({count})
              </button>
              {isCustom && count === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeCategory === category) setActiveCategory('all');
                    onRemoveCustomCategory(category);
                  }}
                  title={`"${category}" kategorisini sil`}
                  aria-label={`${category} kategorisini sil`}
                  className="px-1.5 py-1.5 text-xs rounded-r-md bg-[#E4DFD3] text-[#57524A] hover:bg-[#FCECE9] hover:text-[#9A3412] transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        {addingCategory ? (
          <form onSubmit={handleCreateCategorySubmit} className="inline-flex items-center gap-1.5">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="Kategori adı…"
              aria-label="Yeni kategori adı"
              maxLength={40}
              autoFocus
              className="px-2.5 py-1 text-xs bg-white border border-[#164E3B] rounded-md w-36 text-[#1B1917] placeholder:text-[#968E82] focus:outline-none"
            />
            <button
              type="submit"
              className="px-2.5 py-1 text-xs font-medium text-white bg-[#164E3B] hover:bg-[#113D2E] rounded-md cursor-pointer whitespace-nowrap"
            >
              Ekle
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingCategory(false);
                setNewCategoryName('');
              }}
              aria-label="İptal"
              className="p-1 text-[#7A7368] hover:text-[#1B1917] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAddingCategory(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#164E3B] hover:bg-[#EAF2EE] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Yeni Kategori</span>
          </button>
        )}
      </div>

      {/* Main Content Area */}
      {subView === 'collection' ? (
        bookmarkedDuas.length === 0 ? (
          <div className="mt-10 bg-white border border-[#E4DFD3] rounded-xl p-8 sm:p-12 text-center max-w-2xl mx-auto">
            <h2 className="font-serif text-2xl font-semibold text-[#1B1917]">
              Dua koleksiyonunuz henüz boş
            </h2>
            <p className="mt-2.5 text-sm text-[#57524A] leading-relaxed">
              Kur’an’dan seçme duaları tek dokunuşla koleksiyonunuza kaydedebilir veya 114 sure içinden dilediğiniz ayeti seçip kategorize edebilirsiniz.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setSubView('catalog')}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#164E3B] hover:bg-[#113D2E] rounded-lg transition-colors cursor-pointer"
              >
                Seçme Dualara Göz At
              </button>
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-[#1B1917] bg-[#EFECE4] hover:bg-[#E4DFD3] rounded-lg transition-colors cursor-pointer"
              >
                Kur’an’dan Ayet Ekle
              </button>
            </div>
          </div>
        ) : filteredCollection.length === 0 ? (
          <p className="py-16 text-center text-sm text-[#7A7368]">
            Seçili kategori veya arama filtresiyle eşleşen bir dua bulunamadı.
          </p>
        ) : (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredCollection.map((dua) => {
              const isPlaying = audio.playingAyah === dua.globalNumber;
              const isLoadingAudio = audio.loadingAyah === dua.globalNumber;
              const isEditing = editingNoteKey === dua.key;

              return (
                <article
                  key={dua.key}
                  className="bg-white border border-[#E4DFD3] rounded-xl p-5 sm:p-6 flex flex-col justify-between"
                >
                  <div>
                    {/* Quiet unboxed archival metadata row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[#EFECE4]">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#7A7368] tabular-nums">
                        <button
                          type="button"
                          onClick={() => onOpenContext(dua.surahNumber, dua.ayahNumber)}
                          className="font-semibold text-[#1B1917] hover:text-[#164E3B] transition-colors cursor-pointer"
                        >
                          {dua.turkishSurahName} {dua.surahNumber}:{dua.ayahNumber}
                        </button>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#164E3B] font-medium">{dua.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>Cüz {dua.juz}</span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => audio.togglePlay(dua.globalNumber)}
                          aria-label={isPlaying ? 'Dinlemeyi durdur' : 'Tilaveti dinle'}
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors cursor-pointer ${
                            isPlaying
                              ? 'bg-[#164E3B] text-white'
                              : 'text-[#57524A] hover:bg-[#F3F0E8]'
                          }`}
                        >
                          {isLoadingAudio ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : isPlaying ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopy(dua)}
                          aria-label="Duayı kopyala"
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#57524A] hover:bg-[#F3F0E8] cursor-pointer"
                        >
                          {copiedKey === dua.key ? (
                            <Check className="w-3.5 h-3.5 text-[#164E3B]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onRemoveDua(dua.key)}
                          aria-label="Koleksiyondan çıkar"
                          title="Koleksiyondan çıkar"
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#57524A] hover:bg-[#FCECE9] hover:text-[#9A3412] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Title & Personal Note or Inline Editor */}
                    {isEditing ? (
                      <div className="mt-4 space-y-2.5 pb-3 border-b border-[#EFECE4]">
                        <input
                          type="text"
                          value={editingTitleValue}
                          onChange={(e) => setEditingTitleValue(e.target.value)}
                          placeholder="Dua başlığı"
                          aria-label="Dua başlığı"
                          className="w-full bg-[#F8F6F1] border border-[#DCD6C8] rounded-lg px-3 py-1.5 text-sm font-medium text-[#1B1917] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
                        />
                        <input
                          type="text"
                          value={editingNoteValue}
                          onChange={(e) => setEditingNoteValue(e.target.value)}
                          placeholder="Kişisel not ekleyin…"
                          aria-label="Kişisel not"
                          className="w-full bg-[#F8F6F1] border border-[#DCD6C8] rounded-lg px-3 py-1.5 text-xs text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingNoteKey(null)}
                            className="px-2.5 py-1 text-xs text-[#7A7368] hover:text-[#1B1917] cursor-pointer"
                          >
                            İptal
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditingNote(dua.key)}
                            className="px-3 py-1 text-xs font-medium text-white bg-[#164E3B] hover:bg-[#113D2E] rounded-md cursor-pointer"
                          >
                            Kaydet
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-4">
                        <h2 className="font-serif text-xl font-semibold text-[#1B1917] leading-snug">
                          {dua.title}
                        </h2>
                        {dua.note && (
                          <p className="mt-1 text-xs text-[#7A7368] leading-relaxed">
                            {dua.note}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Arabic Uthmani Text */}
                    <p
                      dir="rtl"
                      lang="ar"
                      className="font-arabic text-2xl leading-[2.15] text-[#1B1917] text-right mt-4 mb-3"
                    >
                      {dua.arabicText}
                    </p>

                    {/* Turkish Translation */}
                    <p className="text-[15px] leading-[1.8] text-[#292524]">
                      {dua.translationText}
                    </p>

                    {showTranslit && (
                      <p className="mt-2.5 text-xs italic leading-relaxed text-[#7A7368]">
                        {dua.transliterationText}
                      </p>
                    )}
                  </div>

                  {/* Category Reassignment & Action Footer */}
                  <div className="mt-5 pt-3.5 border-t border-[#F2EFE8] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <label htmlFor={`cat-${dua.key}`} className="text-[#7A7368]">
                        Kategori:
                      </label>
                      <select
                        id={`cat-${dua.key}`}
                        value={dua.category}
                        onChange={(e) => onUpdateDua(dua.key, { category: e.target.value })}
                        className="bg-[#F8F6F1] border border-[#DCD6C8] rounded-md px-2 py-1 text-xs font-medium text-[#1B1917] focus:outline-none focus:ring-2 focus:ring-[#164E3B] cursor-pointer"
                      >
                        {allCategories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-3.5 font-medium">
                      <button
                        type="button"
                        onClick={() => startEditingNote(dua)}
                        className="inline-flex items-center gap-1 text-[#57524A] hover:text-[#1B1917] cursor-pointer whitespace-nowrap"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>{dua.note ? 'Düzenle' : 'Not ekle'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenContext(dua.surahNumber, dua.ayahNumber)}
                        className="inline-flex items-center gap-1 text-[#164E3B] hover:text-[#0F382A] cursor-pointer whitespace-nowrap"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Sure</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenTafsir(dua.surahNumber, dua.ayahNumber)}
                        className="inline-flex items-center gap-1 text-[#57524A] hover:text-[#164E3B] cursor-pointer whitespace-nowrap"
                      >
                        <ScrollText className="w-3.5 h-3.5" />
                        <span>Tefsir</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : catalogLoading ? (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="bg-white border border-[#E4DFD3] rounded-xl p-6 animate-pulse"
            >
              <div className="h-3.5 w-44 bg-[#EFECE4] rounded" />
              <div className="mt-4 h-5 w-64 bg-[#EFECE4] rounded" />
              <div className="mt-6 h-7 w-3/4 ml-auto bg-[#EFECE4] rounded" />
              <div className="mt-4 h-4 w-full bg-[#EFECE4] rounded" />
              <div className="mt-2 h-4 w-5/6 bg-[#EFECE4] rounded" />
            </div>
          ))}
        </div>
      ) : catalogError ? (
        <div className="mt-8 bg-white border border-[#E6C5BC] rounded-xl p-6 text-center">
          <p className="text-sm text-[#9A3412]">{catalogError}</p>
        </div>
      ) : filteredCatalog.length === 0 ? (
        <p className="py-16 text-center text-sm text-[#7A7368]">
          Seçili kategori veya arama filtresiyle eşleşen bir dua bulunamadı.
        </p>
      ) : (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredCatalog.map((item) => {
            const isBookmarked = bookmarkedByKey.has(item.key);
            const savedEntry = bookmarkedByKey.get(item.key);
            const isPlaying = audio.playingAyah === item.globalNumber;
            const isLoadingAudio = audio.loadingAyah === item.globalNumber;

            return (
              <article
                key={item.key}
                className="bg-white border border-[#E4DFD3] hover:border-[#CFC7B5] rounded-xl p-5 sm:p-6 flex flex-col justify-between transition-colors"
              >
                <div>
                  {/* Quiet unboxed archival metadata row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[#EFECE4]">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#7A7368] tabular-nums">
                      <button
                        type="button"
                        onClick={() => onOpenContext(item.surahNumber, item.ayahNumber)}
                        className="font-semibold text-[#1B1917] hover:text-[#164E3B] transition-colors cursor-pointer"
                      >
                        {item.turkishSurahName} {item.surahNumber}:{item.ayahNumber}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#164E3B] font-medium">
                        {savedEntry?.category ?? item.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Cüz {item.juz}</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => audio.togglePlay(item.globalNumber)}
                        aria-label={isPlaying ? 'Dinlemeyi durdur' : 'Tilaveti dinle'}
                        className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors cursor-pointer ${
                          isPlaying
                            ? 'bg-[#164E3B] text-white'
                            : 'text-[#57524A] hover:bg-[#F3F0E8]'
                        }`}
                      >
                        {isLoadingAudio ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isPlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopy(item)}
                        aria-label="Duayı kopyala"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#57524A] hover:bg-[#F3F0E8] cursor-pointer"
                      >
                        {copiedKey === item.key ? (
                          <Check className="w-3.5 h-3.5 text-[#164E3B]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="mt-4">
                    <h2 className="font-serif text-xl font-semibold text-[#1B1917] leading-snug">
                      {item.title}
                    </h2>
                    <p className="mt-1 text-xs text-[#7A7368] leading-relaxed">
                      {item.context}
                    </p>
                  </div>

                  <p
                    dir="rtl"
                    lang="ar"
                    className="font-arabic text-2xl leading-[2.15] text-[#1B1917] text-right mt-4 mb-3"
                  >
                    {item.arabicText}
                  </p>

                  <p className="text-[15px] leading-[1.8] text-[#292524]">
                    {item.translationText}
                  </p>

                  {showTranslit && (
                    <p className="mt-2.5 text-xs italic leading-relaxed text-[#7A7368]">
                      {item.transliterationText}
                    </p>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="mt-5 pt-3.5 border-t border-[#F2EFE8] flex flex-wrap items-center justify-between gap-3 text-xs font-medium">
                  <div className="flex items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => onOpenContext(item.surahNumber, item.ayahNumber)}
                      className="inline-flex items-center gap-1 text-[#57524A] hover:text-[#164E3B] cursor-pointer whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Sure bağlamı</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenTafsir(item.surahNumber, item.ayahNumber)}
                      className="inline-flex items-center gap-1 text-[#57524A] hover:text-[#164E3B] cursor-pointer whitespace-nowrap"
                    >
                      <ScrollText className="w-3.5 h-3.5" />
                      <span>Tefsir</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleBookmarkCatalogItem(item)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isBookmarked
                        ? 'bg-[#EAF2EE] text-[#164E3B] hover:bg-[#DCECE4]'
                        : 'bg-[#164E3B] text-white hover:bg-[#113D2E]'
                    }`}
                  >
                    <Bookmark
                      className="w-3.5 h-3.5"
                      fill={isBookmarked ? 'currentColor' : 'none'}
                    />
                    <span>{isBookmarked ? 'Koleksiyonumda' : 'Koleksiyona Ekle'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
