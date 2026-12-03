import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  IBN_KATHIR_BOOK_ID,
  IBN_KATHIR_EDITION,
  IBN_KATHIR_MAX_PAGE,
  IBN_KATHIR_RANGES,
} from '../data/ibnKathirIndex.ts';
import { SURAHS, SURAH_BY_NUMBER } from '../data/surahs.ts';
import { foldTurkish } from '../lib/textSearch.ts';
import type { EditionId, ShamelaTafsirPage, TafsirTextRun } from '../types.ts';

export type TafsirTarget =
  | { type: 'page'; pageId: number }
  | { type: 'surah'; surahNumber: number }
  | { type: 'ayah'; surahNumber: number; ayahNumber: number };

interface IbnKathirViewProps {
  embedded?: boolean;
  target: TafsirTarget;
  edition: EditionId;
  onChangeTarget: (next: TafsirTarget) => void;
}

function renderRun(run: TafsirTextRun, idx: number) {
  switch (run.kind) {
    case 'quran':
      return (
        <span key={idx} className="text-[#164E3B] font-bold">
          {run.text}
        </span>
      );
    case 'heading':
      return (
        <span key={idx} className="font-bold text-[#1B1917]">
          {run.text}
        </span>
      );
    case 'hadith':
      return (
        <span key={idx} className="text-[#78350F]">
          {run.text}
        </span>
      );
    case 'emphasis':
      return (
        <span key={idx} className="font-semibold text-[#1B1917]">
          {run.text}
        </span>
      );
    case 'footnoteRef':
      return (
        <sup key={idx} className="text-xs text-[#7A7368] mx-0.5 font-sans">
          {run.text}
        </sup>
      );
    default:
      return <span key={idx}>{run.text}</span>;
  }
}

export function IbnKathirView({
  embedded = false,
  target,
  edition,
  onChangeTarget,
}: IbnKathirViewProps) {
  const [pageData, setPageData] = useState<ShamelaTafsirPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tocSearch, setTocSearch] = useState('');
  const [jumpSurah, setJumpSurah] = useState<number>(
    target.type === 'ayah' || target.type === 'surah'
      ? Math.max(1, target.surahNumber)
      : 1
  );
  const [jumpAyah, setJumpAyah] = useState<string>(
    target.type === 'ayah' ? String(target.ayahNumber) : '1'
  );
  const [jumpPageInput, setJumpPageInput] = useState<string>('151');

  const contentTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    let url = '';
    if (target.type === 'page') {
      url = `/api/tafsir/ibn-kathir/page/${target.pageId}`;
    } else if (target.type === 'surah') {
      url = `/api/tafsir/ibn-kathir/surah/${target.surahNumber}`;
    } else {
      url = `/api/tafsir/ibn-kathir/ayah/${target.surahNumber}/${target.ayahNumber}?edition=${encodeURIComponent(edition)}`;
    }

    fetch(url, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'Tefsir sayfası yüklenemedi.');
        }
        return res.json() as Promise<ShamelaTafsirPage>;
      })
      .then((data) => {
        setPageData(data);
        setJumpPageInput(String(data.pageId));
        if (data.surahNumber && data.surahNumber >= 1) {
          setJumpSurah(data.surahNumber);
        }
        if (data.requestedAyah) {
          setJumpAyah(String(data.requestedAyah));
        }
        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error
            ? err.message
            : 'shamela.ws üzerinden tefsir yüklenirken bir hata oluştu.'
        );
        setLoading(false);
      });

    return () => controller.abort();
  }, [target, edition]);

  const filteredToc = useMemo(() => {
    const q = foldTurkish(tocSearch.trim());
    return IBN_KATHIR_RANGES.filter((item) => {
      if (!q) return true;
      if (item.surahNumber === 0) {
        return foldTurkish('mukaddime ibn kesir').includes(q);
      }
      const surah = SURAH_BY_NUMBER.get(item.surahNumber);
      if (!surah) return false;
      return (
        String(surah.number) === q ||
        foldTurkish(surah.turkishName).includes(q) ||
        foldTurkish(surah.meaning).includes(q) ||
        surah.arabicName.includes(tocSearch.trim())
      );
    });
  }, [tocSearch]);

  const selectedJumpSurahMeta = SURAH_BY_NUMBER.get(jumpSurah) ?? SURAHS[0];

  const handleJumpAyahSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Math.max(
      1,
      Math.min(selectedJumpSurahMeta.ayahCount, Number(jumpAyah) || 1)
    );
    setJumpAyah(String(parsed));
    onChangeTarget({ type: 'ayah', surahNumber: jumpSurah, ayahNumber: parsed });
    contentTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleJumpPageSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Math.max(
      1,
      Math.min(IBN_KATHIR_MAX_PAGE, Number(jumpPageInput) || 151)
    );
    setJumpPageInput(String(parsed));
    onChangeTarget({ type: 'page', pageId: parsed });
    contentTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const goToPage = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(IBN_KATHIR_MAX_PAGE, nextPage));
    onChangeTarget({ type: 'page', pageId: clamped });
    contentTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section
      className={
        embedded
          ? ''
          : 'max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12'
      }
    >
      {/* Archival Section Header */}
      <div className="pb-6 border-b border-[#E4DFD3] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-wider uppercase text-[#7A7368] tabular-nums">
            Mektebetü’ş-Şâmile (shamela.ws) · Kitap #{IBN_KATHIR_BOOK_ID} · 4.588 Sayfa
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#1B1917] [text-wrap:balance]">
            İbn Kesîr Tefsiri
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#57524A]">
            {IBN_KATHIR_EDITION}
          </p>
        </div>

        {/* Direct Page Jump */}
        <form
          onSubmit={handleJumpPageSubmit}
          className="flex items-center gap-2 text-xs shrink-0"
        >
          <label htmlFor="shamela-page-jump" className="text-[#7A7368] font-medium">
            Şamile sayfa:
          </label>
          <input
            id="shamela-page-jump"
            type="number"
            min={1}
            max={IBN_KATHIR_MAX_PAGE}
            value={jumpPageInput}
            onChange={(e) => setJumpPageInput(e.target.value)}
            className="w-20 bg-white border border-[#DCD6C8] rounded-lg px-2.5 py-1.5 text-xs text-[#1B1917] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
          />
          <button
            type="submit"
            className="px-3 py-1.5 font-medium text-[#1B1917] bg-[#EFECE4] hover:bg-[#E4DFD3] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Git
          </button>
        </form>
      </div>

      {/* Main 2-Column Editorial Layout */}
      <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Navigation Column (4 cols) */}
        <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
          {/* Direct Surah + Ayah Locator */}
          <form
            onSubmit={handleJumpAyahSubmit}
            className="bg-white border border-[#E4DFD3] rounded-xl p-4 sm:p-5 space-y-3"
          >
            <h2 className="text-xs font-semibold tracking-wider uppercase text-[#7A7368]">
              Ayete Göre Tefsire Git
            </h2>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label htmlFor="tafsir-surah-select" className="sr-only">
                  Sure seçin
                </label>
                <select
                  id="tafsir-surah-select"
                  value={jumpSurah}
                  onChange={(e) => {
                    setJumpSurah(Number(e.target.value));
                    setJumpAyah('1');
                  }}
                  className="w-full bg-[#F8F6F1] border border-[#DCD6C8] rounded-lg px-2.5 py-2 text-xs font-medium text-[#1B1917] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
                >
                  {SURAHS.map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.number}. {s.turkishName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="tafsir-ayah-input" className="sr-only">
                  Ayet numarası
                </label>
                <input
                  id="tafsir-ayah-input"
                  type="number"
                  min={1}
                  max={selectedJumpSurahMeta.ayahCount}
                  value={jumpAyah}
                  onChange={(e) => setJumpAyah(e.target.value)}
                  placeholder="Ayet"
                  className="w-full bg-[#F8F6F1] border border-[#DCD6C8] rounded-lg px-2.5 py-2 text-xs text-[#1B1917] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-[#7A7368] tabular-nums">
                1 – {selectedJumpSurahMeta.ayahCount} ayet
              </span>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-medium text-white bg-[#164E3B] hover:bg-[#113D2E] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Tefsiri Aç
              </button>
            </div>
          </form>

          {/* Searchable Surah Index */}
          <div className="bg-white border border-[#E4DFD3] rounded-xl p-4 sm:p-5">
            <h2 className="text-xs font-semibold tracking-wider uppercase text-[#7A7368]">
              Sure Fihristi
            </h2>

            <div className="relative mt-3">
              <Search className="w-3.5 h-3.5 text-[#7A7368] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={tocSearch}
                onChange={(e) => setTocSearch(e.target.value)}
                placeholder="Sure adı veya no ara…"
                aria-label="Tefsir sure fihristinde ara"
                className="w-full pl-8 pr-3 py-2 text-xs bg-[#F8F6F1] border border-[#DCD6C8] rounded-lg text-[#1B1917] placeholder:text-[#968E82] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
              />
            </div>

            <div className="mt-3 max-h-[380px] overflow-y-auto divide-y divide-[#F2EFE8] pr-1">
              {filteredToc.map((entry) => {
                const isActive = pageData?.surahNumber === entry.surahNumber;
                const surah =
                  entry.surahNumber >= 1
                    ? SURAH_BY_NUMBER.get(entry.surahNumber)
                    : null;
                const title =
                  entry.surahNumber === 0
                    ? 'Mukaddime (İbn Kesîr)'
                    : `${entry.surahNumber}. ${surah?.turkishName ?? ''}`;
                return (
                  <button
                    key={entry.surahNumber}
                    type="button"
                    onClick={() => {
                      onChangeTarget({
                        type: 'surah',
                        surahNumber: entry.surahNumber,
                      });
                      contentTopRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    }}
                    className={`w-full py-2.5 px-2 text-left flex items-center justify-between gap-2 rounded-md transition-colors cursor-pointer text-xs ${
                      isActive
                        ? 'bg-[#EAF2EE] text-[#164E3B] font-semibold'
                        : 'text-[#292524] hover:bg-[#F8F6F1]'
                    }`}
                  >
                    <span className="truncate">{title}</span>
                    <span className="text-[11px] text-[#7A7368] tabular-nums whitespace-nowrap shrink-0">
                      s. {entry.startPage}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Reading Canvas (8 cols) */}
        <div ref={contentTopRef} className="lg:col-span-8 space-y-5">
          {/* Reference Verse Banner (when opened from a specific Ayah) */}
          {pageData?.referenceVerse && (
            <div className="bg-[#FBF8F0] border border-[#DFD4B8] rounded-xl p-5 sm:p-6">
              <p className="text-xs font-medium text-[#7A7368] tabular-nums">
                Seçili Ayet · {pageData.referenceVerse.turkishSurahName} Suresi,{' '}
                {pageData.referenceVerse.ayahNumber}. Ayet (
                {pageData.referenceVerse.surahNumber}:{pageData.referenceVerse.ayahNumber})
              </p>
              <p
                dir="rtl"
                lang="ar"
                className="font-arabic text-2xl leading-[2.1] text-[#1B1917] text-right mt-3"
              >
                {pageData.referenceVerse.arabicText}
              </p>
              <p className="mt-2.5 text-sm leading-relaxed text-[#292524] max-w-[68ch]">
                {pageData.referenceVerse.translationText}
              </p>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div className="bg-white border border-[#E6C5BC] rounded-xl p-8 text-center">
              <p className="text-sm font-medium text-[#9A3412]">{error}</p>
              <button
                type="button"
                onClick={() => onChangeTarget({ ...target })}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#164E3B] hover:bg-[#113D2E] rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Tekrar Dene</span>
              </button>
            </div>
          )}

          {/* Loading Skeleton */}
          {loading && !pageData && !error && (
            <div className="bg-white border border-[#E4DFD3] rounded-xl p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-2 text-sm text-[#57524A]">
                <Loader2 className="w-4 h-4 animate-spin text-[#164E3B]" />
                <span>shamela.ws üzerinden İbn Kesîr tefsiri yükleniyor…</span>
              </div>
              <div className="space-y-3 animate-pulse">
                <div className="h-5 w-1/3 ml-auto bg-[#EFECE4] rounded" />
                <div className="h-5 w-full bg-[#EFECE4] rounded" />
                <div className="h-5 w-11/12 ml-auto bg-[#EFECE4] rounded" />
                <div className="h-5 w-5/6 ml-auto bg-[#EFECE4] rounded" />
                <div className="h-5 w-full bg-[#EFECE4] rounded" />
              </div>
            </div>
          )}

          {/* Shamela Tafsir Reading Sheet */}
          {!error && pageData && (
            <article
              className={`bg-white border border-[#E4DFD3] rounded-xl p-5 sm:p-8 transition-opacity duration-150 ${
                loading ? 'opacity-60' : 'opacity-100'
              }`}
            >
              {/* Top Reading Header & Pagination */}
              <div className="pb-4 border-b border-[#EFECE4] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="font-serif text-2xl font-semibold text-[#1B1917] truncate">
                      {pageData.surahName}
                    </h2>
                    {pageData.arabicSurahName && (
                      <span
                        dir="rtl"
                        lang="ar"
                        className="font-arabic text-xl text-[#57524A] shrink-0"
                      >
                        {pageData.arabicSurahName}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#7A7368] tabular-nums">
                    {pageData.volume ? `Cilt ${pageData.volume} · ` : ''}
                    Matbu s. {pageData.printedPage} · Şamile s. {pageData.pageId} /{' '}
                    {pageData.maxPage.toLocaleString('tr-TR')}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={pageData.pageId <= 1 || loading}
                    onClick={() => goToPage(pageData.pageId - 1)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#F8F6F1] border border-[#DCD6C8] text-[#1B1917] rounded-lg hover:bg-[#EFECE4] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Önceki</span>
                  </button>
                  <button
                    type="button"
                    disabled={pageData.pageId >= pageData.maxPage || loading}
                    onClick={() => goToPage(pageData.pageId + 1)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#F8F6F1] border border-[#DCD6C8] text-[#1B1917] rounded-lg hover:bg-[#EFECE4] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Sonraki</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Arabic Tafsir Body */}
              <div
                dir="rtl"
                lang="ar"
                className="font-arabic mt-6 space-y-5 text-xl sm:text-[22px] leading-[2.25] text-[#292524] text-right"
              >
                {pageData.paragraphs.length === 0 ? (
                  <p className="font-sans text-sm text-center text-[#7A7368] py-8" dir="ltr">
                    Bu sayfada metin bulunamadı. Sonraki sayfaya geçebilirsiniz.
                  </p>
                ) : (
                  pageData.paragraphs.map((para) => (
                    <p key={para.id}>
                      {para.runs.map((run, idx) => renderRun(run, idx))}
                    </p>
                  ))
                )}
              </div>

              {/* Tahkik / Footnotes (Hamesh) */}
              {pageData.footnotes.length > 0 && (
                <div className="mt-8 pt-5 border-t border-[#E4DFD3]">
                  <h3 className="text-xs font-semibold tracking-wider uppercase text-[#7A7368] mb-3">
                    Tahkik ve Dipnotlar (Hâmiş)
                  </h3>
                  <ul
                    dir="rtl"
                    lang="ar"
                    className="font-arabic space-y-2 text-base leading-[1.9] text-[#57524A] text-right"
                  >
                    {pageData.footnotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Bottom Pagination & Shamela Source Attribution */}
              <div className="mt-8 pt-5 border-t border-[#EFECE4] flex flex-wrap items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={pageData.pageId <= 1 || loading}
                  onClick={() => goToPage(pageData.pageId - 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium bg-[#F8F6F1] border border-[#DCD6C8] text-[#1B1917] rounded-lg hover:bg-[#EFECE4] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Önceki sayfa</span>
                </button>

                <a
                  href={pageData.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57524A] hover:text-[#164E3B] underline decoration-[#D4CDBE] underline-offset-4 transition-colors"
                >
                  <span>Kaynak: shamela.ws/book/{pageData.bookId}/{pageData.pageId}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <button
                  type="button"
                  disabled={pageData.pageId >= pageData.maxPage || loading}
                  onClick={() => goToPage(pageData.pageId + 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium bg-[#F8F6F1] border border-[#DCD6C8] text-[#1B1917] rounded-lg hover:bg-[#EFECE4] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Sonraki sayfa</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </article>
          )}
        </div>
      </div>
    </section>
  );
}
