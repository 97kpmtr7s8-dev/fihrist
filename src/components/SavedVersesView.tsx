import { useState } from 'react';
import { BookOpen, Check, Copy, Loader2, Pause, Trash2, Volume2 } from 'lucide-react';
import { EDITIONS } from '../data/surahs.ts';
import type { SavedVerse } from '../types.ts';
import type { QuranAudioState } from '../hooks/useQuranAudio.ts';

interface SavedVersesViewProps {
  savedVerses: SavedVerse[];
  audio: QuranAudioState;
  onRemove: (key: string) => void;
  onOpenContext: (surahNumber: number, ayahNumber: number) => void;
  onGoSearch: () => void;
}

export function SavedVersesView({
  savedVerses,
  audio,
  onRemove,
  onOpenContext,
  onGoSearch,
}: SavedVersesViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (verse: SavedVerse) => {
    const formatted = `${verse.translationText}\n\n${verse.arabicText}\n— ${verse.turkishSurahName} Suresi, ${verse.ayahNumber}. Ayet (${verse.surahNumber}:${verse.ayahNumber})`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedKey(verse.key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  return (
    <section className="max-w-[920px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
      <div className="pb-6 border-b border-[#E4DFD3]">
        <p className="text-xs font-medium tracking-wider uppercase text-[#7A7368]">
          Kişisel Okuma Notları · Tarayıcıda Saklanır
        </p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#1B1917]">
          Kaydedilen Ayetler
        </h1>
      </div>

      {savedVerses.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-base text-[#57524A]">
            Henüz kaydettiğiniz bir ayet bulunmuyor.
          </p>
          <p className="mt-2 text-sm text-[#7A7368]">
            Arama sonuçlarında veya sure okuyucuda yer imi simgesine tıklayarak ayetleri burada toplayabilirsiniz.
          </p>
          <button
            type="button"
            onClick={onGoSearch}
            className="mt-6 px-5 py-2.5 text-sm font-medium text-white bg-[#164E3B] hover:bg-[#113D2E] rounded-lg transition-colors cursor-pointer"
          >
            Kelime Aramaya Dön
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {savedVerses.map((verse) => {
            const isPlaying = audio.playingAyah === verse.globalNumber;
            const isLoadingAudio = audio.loadingAyah === verse.globalNumber;
            const editionName =
              EDITIONS.find((e) => e.id === verse.edition)?.shortName ?? 'Diyanet İşleri';

            return (
              <article
                key={verse.key}
                className="bg-white border border-[#E4DFD3] rounded-xl p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFECE4]">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-[13px] text-[#7A7368] tabular-nums">
                    <button
                      type="button"
                      onClick={() => onOpenContext(verse.surahNumber, verse.ayahNumber)}
                      className="font-semibold text-[#1B1917] hover:text-[#164E3B] cursor-pointer"
                    >
                      {verse.turkishSurahName} Suresi, {verse.ayahNumber}. Ayet
                    </button>
                    <span aria-hidden="true">·</span>
                    <span>{verse.revelationType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{editionName}</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => audio.togglePlay(verse.globalNumber)}
                      aria-label={isPlaying ? 'Durdur' : 'Dinle'}
                      className={`inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors cursor-pointer ${
                        isPlaying
                          ? 'bg-[#164E3B] text-white'
                          : 'text-[#57524A] hover:bg-[#F3F0E8]'
                      }`}
                    >
                      {isLoadingAudio ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isPlaying ? (
                        <Pause className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(verse)}
                      aria-label="Kopyala"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#57524A] hover:bg-[#F3F0E8] cursor-pointer"
                    >
                      {copiedKey === verse.key ? (
                        <Check className="w-4 h-4 text-[#164E3B]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemove(verse.key)}
                      aria-label="Kaydedilenlerden çıkar"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#57524A] hover:bg-[#FCECE9] hover:text-[#9A3412] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p
                  dir="rtl"
                  lang="ar"
                  className="font-arabic text-2xl leading-[2.1] text-[#1B1917] text-right mt-4 mb-3"
                >
                  {verse.arabicText}
                </p>

                <p className="text-[15.5px] leading-[1.8] text-[#292524] max-w-[68ch]">
                  {verse.translationText}
                </p>

                <div className="mt-4 pt-3 border-t border-[#F2EFE8]">
                  <button
                    type="button"
                    onClick={() => onOpenContext(verse.surahNumber, verse.ayahNumber)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#164E3B] hover:text-[#0F382A] cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Sure bağlamında gör</span>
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
