import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { SURAHS } from '../data/surahs.ts';
import { foldTurkish } from '../lib/textSearch.ts';
import type { RevelationFilter } from '../types.ts';

interface SurahDirectoryProps {
  onOpenSurah: (surahNumber: number) => void;
}

export function SurahDirectory({ onOpenSurah }: SurahDirectoryProps) {
  const [filterText, setFilterText] = useState('');
  const [revelation, setRevelation] = useState<RevelationFilter>('all');

  const filtered = useMemo(() => {
    const q = foldTurkish(filterText.trim());
    return SURAHS.filter((surah) => {
      if (revelation !== 'all' && surah.revelationType !== revelation) {
        return false;
      }
      if (!q) return true;
      return (
        String(surah.number) === q ||
        foldTurkish(surah.turkishName).includes(q) ||
        foldTurkish(surah.meaning).includes(q) ||
        surah.arabicName.includes(filterText.trim())
      );
    });
  }, [filterText, revelation]);

  return (
    <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-[#E4DFD3]">
        <div>
          <p className="text-xs font-medium tracking-wider uppercase text-[#7A7368]">
            Mushaf Sırası · 114 Sure · 6.236 Ayet
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#1B1917] [text-wrap:balance]">
            Sureler Dizini
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#7A7368] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Sure adı veya no ara…"
              aria-label="Sure adı veya numarası ara"
              className="pl-9 pr-3 py-2 text-sm bg-white border border-[#DCD6C8] rounded-lg w-56 text-[#1B1917] placeholder:text-[#968E82] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
            />
          </div>

          <div
            role="group"
            aria-label="Nüzul dönemine göre filtrele"
            className="inline-flex items-center p-1 bg-[#EFECE4] rounded-lg"
          >
            {(['all', 'Mekki', 'Medeni'] as const).map((rev) => (
              <button
                key={rev}
                type="button"
                onClick={() => setRevelation(rev)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  revelation === rev
                    ? 'bg-white text-[#1B1917] shadow-xs'
                    : 'text-[#57524A] hover:text-[#1B1917]'
                }`}
              >
                {rev === 'all' ? 'Tümü' : rev}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="py-16 text-center text-sm text-[#7A7368]">
          Aramanızla eşleşen bir sure bulunamadı.
        </p>
      ) : (
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((surah) => (
            <button
              key={surah.number}
              type="button"
              onClick={() => onOpenSurah(surah.number)}
              className="group text-left bg-white border border-[#E4DFD3] hover:border-[#164E3B]/50 rounded-xl p-4 sm:p-5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164E3B]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xs font-semibold text-[#7A7368] tabular-nums">
                      {String(surah.number).padStart(3, '0')}
                    </span>
                    <h2 className="text-base font-semibold text-[#1B1917] group-hover:text-[#164E3B] transition-colors truncate">
                      {surah.turkishName}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-[#7A7368] truncate">
                    {surah.meaning} · {surah.revelationType} ·{' '}
                    <span className="tabular-nums">{surah.ayahCount} ayet</span>
                  </p>
                </div>

                <span
                  dir="rtl"
                  lang="ar"
                  className="font-arabic text-xl text-[#292524] group-hover:text-[#164E3B] transition-colors shrink-0"
                >
                  {surah.arabicName}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
