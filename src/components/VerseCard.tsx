import { useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Heart,
  Loader2,
  Pause,
  ScrollText,
  Volume2,
} from 'lucide-react';
import type {
  CompareAyahResponse,
  EditionId,
  MatchMode,
  SearchVerseResult,
} from '../types.ts';
import type { QuranAudioState } from '../hooks/useQuranAudio.ts';
import { HighlightedText } from './HighlightedText.tsx';

interface VerseCardProps {
  verse: SearchVerseResult;
  query: string;
  detectedScope: 'tr' | 'ar' | 'translit';
  mode: MatchMode;
  edition: EditionId;
  showArabic: boolean;
  showTransliteration: boolean;
  isSaved: boolean;
  isDua: boolean;
  audio: QuranAudioState;
  onToggleSave: (verse: SearchVerseResult) => void;
  onToggleDua: (verse: SearchVerseResult) => void;
  onOpenContext: (surahNumber: number, ayahNumber: number) => void;
  onOpenTafsir: (surahNumber: number, ayahNumber: number) => void;
}

export function VerseCard({
  verse,
  query,
  detectedScope,
  mode,
  showArabic,
  showTransliteration,
  isSaved,
  isDua,
  audio,
  onToggleSave,
  onToggleDua,
  onOpenContext,
  onOpenTafsir,
}: VerseCardProps) {
  const [copied, setCopied] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareData, setCompareData] = useState<CompareAyahResponse | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);

  const isPlaying = audio.playingAyah === verse.globalNumber;
  const isLoadingAudio = audio.loadingAyah === verse.globalNumber;
  const hasAudioError = audio.errorAyah === verse.globalNumber;

  const handleCopy = async () => {
    const formatted = `${verse.translationText}\n\n${verse.arabicText}\n— ${verse.turkishSurahName} Suresi, ${verse.ayahNumber}. Ayet (${verse.surahNumber}:${verse.ayahNumber})`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleToggleCompare = async () => {
    if (compareOpen) {
      setCompareOpen(false);
      return;
    }
    setCompareOpen(true);
    if (compareData) return;

    setCompareLoading(true);
    setCompareError(null);
    try {
      const res = await fetch(`/api/ayah/${verse.surahNumber}/${verse.ayahNumber}/compare`);
      if (!res.ok) throw new Error('Yüklenemedi');
      const data = (await res.json()) as CompareAyahResponse;
      setCompareData(data);
    } catch {
      setCompareError('Diğer mealler şu an yüklenemedi.');
    } finally {
      setCompareLoading(false);
    }
  };

  return (
    <article className="bg-white border border-[#E4DFD3] rounded-xl p-5 sm:p-6 transition-colors duration-150 hover:border-[#CFC7B5]">
      {/* Top quiet unboxed archival metadata row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFECE4]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-[13px] text-[#7A7368] tabular-nums">
          <button
            type="button"
            onClick={() => onOpenContext(verse.surahNumber, verse.ayahNumber)}
            className="font-semibold text-[#1B1917] hover:text-[#164E3B] transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
          >
            {verse.turkishSurahName} Suresi, {verse.ayahNumber}. Ayet
          </button>
          <span aria-hidden="true">·</span>
          <span>
            {verse.surahNumber}:{verse.ayahNumber}
          </span>
          <span aria-hidden="true">·</span>
          <span>{verse.revelationType}</span>
          <span aria-hidden="true">·</span>
          <span>Cüz {verse.juz}</span>
          <span aria-hidden="true">·</span>
          <span>Sayfa {verse.page}</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => audio.togglePlay(verse.globalNumber)}
            title={isPlaying ? 'Dinlemeyi durdur' : 'Arapça tilaveti dinle'}
            aria-label={isPlaying ? 'Dinlemeyi durdur' : 'Arapça tilaveti dinle'}
            className={`inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164E3B] ${
              isPlaying
                ? 'bg-[#164E3B] text-white'
                : 'text-[#57524A] hover:bg-[#F3F0E8] hover:text-[#1B1917]'
            }`}
          >
            {isLoadingAudio ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{isPlaying ? 'Durdur' : 'Dinle'}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleSave(verse)}
            title={isSaved ? 'Kaydedilenlerden çıkar' : 'Ayeti kaydet'}
            aria-label={isSaved ? 'Kaydedilenlerden çıkar' : 'Ayeti kaydet'}
            className={`inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164E3B] ${
              isSaved
                ? 'text-[#164E3B] bg-[#EAF2EE]'
                : 'text-[#57524A] hover:bg-[#F3F0E8] hover:text-[#1B1917]'
            }`}
          >
            <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
          </button>

          <button
            type="button"
            onClick={handleCopy}
            title="Ayeti kopyala"
            aria-label="Ayeti kopyala"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#57524A] hover:bg-[#F3F0E8] hover:text-[#1B1917] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164E3B]"
          >
            {copied ? (
              <Check className="w-4 h-4 text-[#164E3B]" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {hasAudioError && (
        <p className="mt-2 text-xs text-[#9A3412]">
          Ses dosyası şu an oynatılamadı. Lütfen tekrar deneyin.
        </p>
      )}

      {/* Arabic Uthmani Script */}
      {showArabic && (
        <p
          dir="rtl"
          lang="ar"
          className="font-arabic text-2xl sm:text-[27px] leading-[2.15] text-[#1B1917] text-right mt-5 mb-4"
        >
          <HighlightedText
            text={verse.arabicText}
            query={query}
            mode={mode}
            scope="ar"
            active={detectedScope === 'ar'}
          />
        </p>
      )}

      {/* Turkish Translation */}
      <p className="text-[15.5px] sm:text-base leading-[1.8] text-[#292524] max-w-[68ch] mt-3">
        <HighlightedText
          text={verse.translationText}
          query={query}
          mode={mode}
          scope="tr"
          active={detectedScope === 'tr'}
        />
      </p>

      {/* Optional Transliteration */}
      {showTransliteration && (
        <p className="mt-3 text-sm italic leading-relaxed text-[#7A7368] max-w-[68ch]">
          <HighlightedText
            text={verse.transliterationText}
            query={query}
            mode={mode}
            scope="translit"
            active={detectedScope === 'translit'}
          />
        </p>
      )}

      {/* Quiet Footer Action Strip */}
      <div className="mt-5 pt-3.5 border-t border-[#F2EFE8] flex flex-wrap items-center justify-between gap-3 text-xs font-medium">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <button
            type="button"
            onClick={() => onOpenContext(verse.surahNumber, verse.ayahNumber)}
            className="inline-flex items-center gap-1.5 text-[#164E3B] hover:text-[#0F382A] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Sure bağlamında gör</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenTafsir(verse.surahNumber, verse.ayahNumber)}
            className="inline-flex items-center gap-1.5 text-[#57524A] hover:text-[#164E3B] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline"
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span>Tefsir</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleDua(verse)}
            className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline ${
              isDua
                ? 'text-[#164E3B] font-semibold'
                : 'text-[#57524A] hover:text-[#164E3B]'
            }`}
          >
            <Heart className="w-3.5 h-3.5" fill={isDua ? 'currentColor' : 'none'} />
            <span>{isDua ? 'Dualarımda' : 'Dualara ekle'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleCompare}
            className="inline-flex items-center gap-1 text-[#57524A] hover:text-[#1B1917] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline"
          >
            <span>4 meali karşılaştır</span>
            {compareOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {verse.matchCount > 1 && (
          <span className="text-[#7A7368] tabular-nums">
            Bu ayette {verse.matchCount} eşleşme
          </span>
        )}
      </div>

      {/* Expandable 4-Meal Comparison Panel (clean hairline divider list, no nested boxes) */}
      {compareOpen && (
        <div className="mt-4 pt-4 border-t border-[#E4DFD3]">
          {compareLoading ? (
            <div className="flex items-center gap-2 text-xs text-[#7A7368] py-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Dört Türkçe meal yükleniyor…</span>
            </div>
          ) : compareError ? (
            <p className="text-xs text-[#9A3412] py-1">{compareError}</p>
          ) : compareData ? (
            <dl className="divide-y divide-[#EFECE4]">
              {compareData.translations.map((item) => (
                <div key={item.edition} className="py-3 first:pt-0 last:pb-0">
                  <dt className="text-xs font-semibold text-[#7A7368] mb-1">
                    {item.name}
                  </dt>
                  <dd className="text-sm leading-relaxed text-[#292524] max-w-[68ch]">
                    <HighlightedText
                      text={item.text}
                      query={query}
                      mode={mode}
                      active={detectedScope === 'tr'}
                    />
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      )}
    </article>
  );
}
