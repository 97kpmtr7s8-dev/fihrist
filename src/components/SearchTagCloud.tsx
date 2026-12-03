import { useMemo } from 'react';
import { Trash2 } from 'lucide-react';
import { isArabicQuery } from '../lib/textSearch.ts';
import type { RecentQueryEntry } from '../types.ts';

interface SearchTagCloudProps {
  queries: RecentQueryEntry[];
  onSelectWord: (word: string) => void;
  onClearHistory: () => void;
}

const STARTER_TERMS = ['sabır', 'rahmet', 'adalet', 'kalp', 'hikmet'];

interface CloudItem {
  entry: RecentQueryEntry;
  ratio: number;
  fontSizeRem: number;
  isArabic: boolean;
}

export function SearchTagCloud({
  queries,
  onSelectWord,
  onClearHistory,
}: SearchTagCloudProps) {
  const totalSearches = useMemo(
    () => queries.reduce((sum, item) => sum + item.count, 0),
    [queries]
  );

  const cloudItems = useMemo<CloudItem[]>(() => {
    if (queries.length === 0) return [];

    // Rank by popularity (count desc), then recency (lastSearchedAt desc)
    const ranked = [...queries]
      .sort((a, b) => b.count - a.count || b.lastSearchedAt - a.lastSearchedAt)
      .slice(0, 24);

    const maxCount = ranked[0].count;
    const minCount = ranked[ranked.length - 1].count;

    const scaled: CloudItem[] = ranked.map((entry, idx) => {
      let ratio: number;
      if (maxCount === minCount) {
        // Gentle recency gradient when all terms have the same count
        ratio = ranked.length === 1 ? 0.78 : Math.max(0.25, 0.78 - (idx / (ranked.length - 1)) * 0.53);
      } else {
        ratio = (entry.count - minCount) / (maxCount - minCount);
      }

      const fontSizeRem = Number((0.95 + ratio * 1.4).toFixed(3));
      return {
        entry,
        ratio,
        fontSizeRem,
        isArabic: isArabicQuery(entry.term),
      };
    });

    // Center-weighted editorial arrangement: place highest-popularity terms toward the center
    const arranged: CloudItem[] = [];
    for (let i = 0; i < scaled.length; i++) {
      if (i % 2 === 0) {
        arranged.push(scaled[i]);
      } else {
        arranged.unshift(scaled[i]);
      }
    }

    return arranged;
  }, [queries]);

  return (
    <section
      aria-labelledby="tag-cloud-heading"
      className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pb-16"
    >
      <div className="pt-8 border-t border-[#E4DFD3]">
        <div className="flex flex-wrap items-baseline justify-between gap-4 mb-5">
          <div>
            <h2
              id="tag-cloud-heading"
              className="font-serif text-2xl sm:text-3xl font-semibold text-[#1B1917]"
            >
              Arama Kelime Bulutu
            </h2>
            <p className="mt-1 text-xs sm:text-[13px] text-[#7A7368] tabular-nums">
              {queries.length > 0 ? (
                <>
                  Son aramalarınızdan en sık tekrarlanan kelimeler · {queries.length} farklı kelime · toplam {totalSearches} arama
                </>
              ) : (
                'Yaptığınız aramalar sıklığına göre burada ölçeklenerek görünür'
              )}
            </p>
          </div>

          {queries.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7A7368] hover:text-[#9A3412] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Geçmişi temizle</span>
            </button>
          )}
        </div>

        <div className="bg-white border border-[#E4DFD3] rounded-xl px-6 py-8 sm:px-10 sm:py-10">
          {cloudItems.length === 0 ? (
            <div className="text-center py-4 max-w-xl mx-auto">
              <p className="text-sm text-[#57524A] leading-relaxed">
                Henüz kayıtlı bir aramanız bulunmuyor. Bir kelime aradıkça, daha sık aradığınız kavramlar daha büyük puntoyla bu bulutta öne çıkacaktır.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs text-[#7A7368]">
                <span>Hemen deneyin:</span>
                {STARTER_TERMS.map((term, idx) => (
                  <span key={term} className="inline-flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectWord(term)}
                      className="font-serif text-base text-[#164E3B] hover:text-[#0F382A] underline decoration-[#D4CDBE] underline-offset-4 hover:decoration-[#164E3B] transition-colors cursor-pointer"
                    >
                      {term}
                    </button>
                    {idx < STARTER_TERMS.length - 1 && (
                      <span aria-hidden="true" className="text-[#C7BFAE]">
                        ·
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div
              role="list"
              aria-label="En sık aranan kelimeler bulutu"
              className="flex flex-wrap items-baseline justify-center gap-x-6 gap-y-3 sm:gap-x-8 sm:gap-y-4 leading-snug"
            >
              {cloudItems.map(({ entry, ratio, fontSizeRem, isArabic }) => {
                const colorClass =
                  ratio >= 0.72
                    ? 'text-[#164E3B] font-semibold'
                    : ratio >= 0.42
                    ? 'text-[#1B1917] font-medium'
                    : 'text-[#57524A] font-normal';

                const fontClass = isArabic
                  ? 'font-arabic'
                  : ratio >= 0.42
                  ? 'font-serif'
                  : 'font-sans';

                return (
                  <button
                    key={entry.term}
                    role="listitem"
                    type="button"
                    onClick={() => onSelectWord(entry.term)}
                    title={`"${entry.term}" — ${entry.count} kez arandı`}
                    style={{ fontSize: `${fontSizeRem}rem` }}
                    className={`group inline-flex items-baseline gap-1 transition-all duration-150 hover:text-[#164E3B] hover:underline decoration-[#164E3B]/40 underline-offset-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164E3B] rounded px-1 ${fontClass} ${colorClass}`}
                  >
                    <span dir={isArabic ? 'rtl' : 'ltr'}>{entry.term}</span>
                    <sup className="font-sans text-[11px] font-normal text-[#968E82] group-hover:text-[#164E3B] tabular-nums">
                      {entry.count}
                    </sup>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
