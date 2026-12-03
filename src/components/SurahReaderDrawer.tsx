import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Heart,
  Loader2,
  Pause,
  ScrollText,
  Volume2,
  X,
} from 'lucide-react';
import { EDITIONS } from '../data/surahs.ts';
import type {
  EditionId,
  SearchVerseResult,
  SurahDetailResponse,
} from '../types.ts';
import type { QuranAudioState } from '../hooks/useQuranAudio.ts';

interface SurahReaderDrawerProps {
  surahNumber: number | null;
  highlightAyahNumber: number | null;
  edition: EditionId;
  onEditionChange: (edition: EditionId) => void;
  onNavigateSurah: (surahNumber: number) => void;
  onClose: () => void;
  audio: QuranAudioState;
  savedKeys: Set<string>;
  duaKeys: Set<string>;
  onToggleSave: (verse: SearchVerseResult) => void;
  onToggleDua: (verse: SearchVerseResult) => void;
  onOpenTafsir: (surahNumber: number, ayahNumber: number) => void;
}

export function SurahReaderDrawer({
  surahNumber,
  highlightAyahNumber,
  edition,
  onEditionChange,
  onNavigateSurah,
  onClose,
  audio,
  savedKeys,
  duaKeys,
  onToggleSave,
  onToggleDua,
  onOpenTafsir,
}: SurahReaderDrawerProps) {
  const [detail, setDetail] = useState<SurahDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTranslit, setShowTranslit] = useState(false);
  const targetAyahRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (surahNumber === null) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/surah/${surahNumber}?edition=${encodeURIComponent(edition)}`)
      .then((res) => {
        if (!res.ok) throw new Error('Sure yüklenemedi');
        return res.json() as Promise<SurahDetailResponse>;
      })
      .then((data) => {
        if (!cancelled) {
          setDetail(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Sure metni şu an yüklenemedi. Lütfen tekrar deneyin.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [surahNumber, edition]);

  useEffect(() => {
    if (loading || !detail) return;
    if (highlightAyahNumber && targetAyahRef.current) {
      targetAyahRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [loading, detail, highlightAyahNumber]);

  useEffect(() => {
    if (surahNumber === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [surahNumber, onClose]);

  if (surahNumber === null) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1B1917]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Sure Okuyucu"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-[#F8F6F1] h-full flex flex-col border-l border-[#E4DFD3] shadow-2xl">
        {/* Drawer Header */}
        <div className="px-5 sm:px-7 py-4 bg-white border-b border-[#E4DFD3] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2.5">
              <h2 className="font-serif text-2xl font-semibold text-[#1B1917] truncate">
                {detail
                  ? `${detail.surah.number}. ${detail.surah.turkishName} Suresi`
                  : `Sure ${surahNumber}`}
              </h2>
              {detail && (
                <span className="font-arabic text-xl text-[#57524A] shrink-0">
                  {detail.surah.arabicName}
                </span>
              )}
            </div>
            {detail && (
              <p className="text-xs text-[#7A7368] mt-0.5 tabular-nums">
                {detail.surah.meaning} · {detail.surah.revelationType} ·{' '}
                {detail.surah.ayahCount} ayet
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-[#57524A] hover:bg-[#EFECE4] hover:text-[#1B1917] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164E3B]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Utility Toolbar */}
        <div className="px-5 sm:px-7 py-3 bg-[#F4F1EA] border-b border-[#E4DFD3] flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs">
          <div className="flex items-center gap-3">
            <label htmlFor="drawer-edition" className="text-[#57524A] font-medium">
              Meal:
            </label>
            <select
              id="drawer-edition"
              value={edition}
              onChange={(e) => onEditionChange(e.target.value as EditionId)}
              className="bg-white border border-[#DCD6C8] rounded-md px-2.5 py-1.5 text-xs font-medium text-[#1B1917] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
            >
              {EDITIONS.map((ed) => (
                <option key={ed.id} value={ed.id}>
                  {ed.shortName}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 text-[#57524A] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showTranslit}
                onChange={(e) => setShowTranslit(e.target.checked)}
                className="accent-[#164E3B] rounded"
              />
              <span>Okunuş</span>
            </label>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={surahNumber <= 1}
              onClick={() => onNavigateSurah(surahNumber - 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#DCD6C8] bg-white text-[#292524] hover:bg-[#EFECE4] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Önceki</span>
            </button>
            <button
              type="button"
              disabled={surahNumber >= 114}
              onClick={() => onNavigateSurah(surahNumber + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#DCD6C8] bg-white text-[#292524] hover:bg-[#EFECE4] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Sonraki</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Scrollable Surah Body */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-5 sm:px-7 py-6">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-sm text-[#7A7368]">
              <Loader2 className="w-5 h-5 animate-spin text-[#164E3B]" />
              <span>Sure yükleniyor…</span>
            </div>
          ) : error ? (
            <div className="py-16 text-center text-sm text-[#9A3412]">{error}</div>
          ) : detail ? (
            <div className="space-y-4">
              {detail.surah.number !== 1 && detail.surah.number !== 9 && (
                <p
                  dir="rtl"
                  lang="ar"
                  className="font-arabic text-2xl text-center text-[#164E3B] pb-4 border-b border-[#E4DFD3]"
                >
                  بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                </p>
              )}

              {detail.ayahs.map((ayah) => {
                const isTarget = highlightAyahNumber === ayah.ayahNumber;
                const isPlaying = audio.playingAyah === ayah.globalNumber;
                const isLoadingAudio = audio.loadingAyah === ayah.globalNumber;
                const saveKey = `${detail.surah.number}:${ayah.ayahNumber}`;
                const isSaved = savedKeys.has(saveKey);
                const isDua = duaKeys.has(saveKey);

                return (
                  <div
                    key={ayah.globalNumber}
                    ref={isTarget ? targetAyahRef : undefined}
                    className={`rounded-xl p-5 border transition-colors ${
                      isTarget
                        ? 'bg-[#FBF6E8] border-[#D6BE82]'
                        : 'bg-white border-[#E4DFD3]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-xs text-[#7A7368] tabular-nums pb-3 border-b border-[#EFECE4]">
                      <span>
                        <strong className="text-[#1B1917]">
                          {detail.surah.number}:{ayah.ayahNumber}
                        </strong>{' '}
                        · Cüz {ayah.juz} · Sayfa {ayah.page}
                        {isTarget && (
                          <span className="ml-2 font-medium text-[#854D0E]">
                            · Seçili ayet
                          </span>
                        )}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenTafsir(detail.surah.number, ayah.ayahNumber)}
                          title="İbn Kesîr tefsirini aç"
                          aria-label="İbn Kesîr tefsirini aç"
                          className="inline-flex items-center gap-1 h-8 px-2 rounded-md text-[11px] font-medium text-[#57524A] hover:bg-[#EFECE4] hover:text-[#164E3B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <ScrollText className="w-3.5 h-3.5" />
                          <span>Tefsir</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => audio.togglePlay(ayah.globalNumber)}
                          aria-label={isPlaying ? 'Durdur' : 'Dinle'}
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors cursor-pointer ${
                            isPlaying
                              ? 'bg-[#164E3B] text-white'
                              : 'text-[#57524A] hover:bg-[#EFECE4]'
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
                          onClick={() =>
                            onToggleDua({
                              globalNumber: ayah.globalNumber,
                              surahNumber: detail.surah.number,
                              ayahNumber: ayah.ayahNumber,
                              turkishSurahName: detail.surah.turkishName,
                              arabicSurahName: detail.surah.arabicName,
                              revelationType: detail.surah.revelationType,
                              juz: ayah.juz,
                              page: ayah.page,
                              arabicText: ayah.arabicText,
                              translationText: ayah.translationText,
                              transliterationText: ayah.transliterationText,
                              matchCount: 0,
                            })
                          }
                          title={isDua ? 'Dualarımdan çıkar' : 'Dualarıma ekle'}
                          aria-label={isDua ? 'Dualarımdan çıkar' : 'Dualarıma ekle'}
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors cursor-pointer ${
                            isDua
                              ? 'text-[#164E3B] bg-[#EAF2EE]'
                              : 'text-[#57524A] hover:bg-[#EFECE4]'
                          }`}
                        >
                          <Heart
                            className="w-3.5 h-3.5"
                            fill={isDua ? 'currentColor' : 'none'}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onToggleSave({
                              globalNumber: ayah.globalNumber,
                              surahNumber: detail.surah.number,
                              ayahNumber: ayah.ayahNumber,
                              turkishSurahName: detail.surah.turkishName,
                              arabicSurahName: detail.surah.arabicName,
                              revelationType: detail.surah.revelationType,
                              juz: ayah.juz,
                              page: ayah.page,
                              arabicText: ayah.arabicText,
                              translationText: ayah.translationText,
                              transliterationText: ayah.transliterationText,
                              matchCount: 0,
                            })
                          }
                          aria-label={isSaved ? 'Kaydı kaldır' : 'Kaydet'}
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors cursor-pointer ${
                            isSaved
                              ? 'text-[#164E3B] bg-[#EAF2EE]'
                              : 'text-[#57524A] hover:bg-[#EFECE4]'
                          }`}
                        >
                          <Bookmark
                            className="w-3.5 h-3.5"
                            fill={isSaved ? 'currentColor' : 'none'}
                          />
                        </button>
                      </div>
                    </div>

                    <p
                      dir="rtl"
                      lang="ar"
                      className="font-arabic text-2xl leading-[2.1] text-[#1B1917] text-right mt-4 mb-3"
                    >
                      {ayah.arabicText}
                    </p>

                    <p className="text-[15px] leading-[1.75] text-[#292524]">
                      {ayah.translationText}
                    </p>

                    {showTranslit && (
                      <p className="mt-2.5 text-xs italic leading-relaxed text-[#7A7368]">
                        {ayah.transliterationText}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
