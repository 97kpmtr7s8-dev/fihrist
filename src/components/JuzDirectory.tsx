import { useMemo, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import { JUZES, MAX_JUZ_AYAH_COUNT, TOTAL_QURAN_AYAHS } from '../data/juzes.ts';
import { SURAH_BY_NUMBER } from '../data/surahs.ts';
import { foldTurkish } from '../lib/textSearch.ts';

type JuzSortOrder = 'number' | 'mostAyahs' | 'leastAyahs';

interface JuzDirectoryProps {
  onOpenVerse: (surahNumber: number, ayahNumber: number) => void;
}

export function JuzDirectory({ onOpenVerse }: JuzDirectoryProps) {
  const [filterText, setFilterText] = useState('');
  const [sortOrder, setSortOrder] = useState<JuzSortOrder>('number');

  const filteredAndSorted = useMemo(() => {
    const raw = filterText.trim();
    const q = foldTurkish(raw);

    const matched = JUZES.filter((juz) => {
      if (!q) return true;
      const startSurah = SURAH_BY_NUMBER.get(juz.startSurah);
      const endSurah = SURAH_BY_NUMBER.get(juz.endSurah);
      return (
        String(juz.number) === q ||
        `${juz.number}. cuz`.includes(q) ||
        foldTurkish(juz.name).includes(q) ||
        juz.arabicTitle.includes(raw) ||
        (startSurah && foldTurkish(startSurah.turkishName).includes(q)) ||
        (endSurah && foldTurkish(endSurah.turkishName).includes(q))
      );
    });

    if (sortOrder === 'mostAyahs') {
      return [...matched].sort((a, b) => b.ayahCount - a.ayahCount || a.number - b.number);
    }
    if (sortOrder === 'leastAyahs') {
      return [...matched].sort((a, b) => a.ayahCount - b.ayahCount || a.number - b.number);
    }
    return matched;
  }, [filterText, sortOrder]);

  return (
    <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
      {/* Editorial Directory Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-[#E4DFD3]">
        <div>
          <p className="text-xs font-medium tracking-wider uppercase text-[#7A7368] tabular-nums">
            Mushaf Bölümlemesi · 30 Cüz · 604 Sayfa · 6.236 Ayet
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#1B1917] [text-wrap:balance]">
            Cüzler Dizini
          </h1>
          <p className="mt-2 text-sm text-[#57524A] max-w-2xl leading-relaxed">
            Her cüzün ayet yoğunluğunu karşılaştırın ve dilediğiniz cüzün ilk ayetine doğrudan geçerek okumaya başlayın.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#7A7368] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Cüz no, ad veya sure ara…"
              aria-label="Cüz numarası, adı veya sure ara"
              className="pl-9 pr-3 py-2 text-sm bg-white border border-[#DCD6C8] rounded-lg w-56 text-[#1B1917] placeholder:text-[#968E82] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
            />
          </div>

          <div
            role="group"
            aria-label="Cüz sıralaması"
            className="inline-flex items-center p-1 bg-[#EFECE4] rounded-lg"
          >
            {(
              [
                { id: 'number', label: 'Mushaf Sırası' },
                { id: 'mostAyahs', label: 'En Çok Ayet' },
                { id: 'leastAyahs', label: 'En Az Ayet' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortOrder(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sortOrder === opt.id
                    ? 'bg-white text-[#1B1917] shadow-xs'
                    : 'text-[#57524A] hover:text-[#1B1917]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quiet Quantitative Context Bar */}
      <div className="py-4 border-b border-[#EFECE4] flex flex-wrap items-center justify-between gap-3 text-xs text-[#7A7368] tabular-nums">
        <p>
          Gösterilen:{' '}
          <strong className="font-semibold text-[#1B1917]">{filteredAndSorted.length}</strong> / 30 cüz
          <span aria-hidden="true" className="mx-2 text-[#C7BFAE]">·</span>
          En yoğun cüz: <strong className="font-semibold text-[#1B1917]">30. Cüz</strong> (564 ayet)
          <span aria-hidden="true" className="mx-2 text-[#C7BFAE]">·</span>
          En az ayetli cüz: <strong className="font-semibold text-[#1B1917]">6. Cüz</strong> (110 ayet)
        </p>
        <p>İlerleme çubukları 30. cüz (564 ayet) baz alınarak ölçeklenmiştir.</p>
      </div>

      {filteredAndSorted.length === 0 ? (
        <p className="py-16 text-center text-sm text-[#7A7368]">
          Aramanızla eşleşen bir cüz bulunamadı.
        </p>
      ) : (
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAndSorted.map((juz) => {
            const startSurah = SURAH_BY_NUMBER.get(juz.startSurah);
            const endSurah = SURAH_BY_NUMBER.get(juz.endSurah);
            const startName = startSurah?.turkishName ?? `Sure ${juz.startSurah}`;
            const endName = endSurah?.turkishName ?? `Sure ${juz.endSurah}`;
            const relativePct = Math.max(4, Math.round((juz.ayahCount / MAX_JUZ_AYAH_COUNT) * 100));
            const shareOfQuran = ((juz.ayahCount / TOTAL_QURAN_AYAHS) * 100).toLocaleString('tr-TR', {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            });

            return (
              <button
                key={juz.number}
                type="button"
                onClick={() => onOpenVerse(juz.startSurah, juz.startAyah)}
                className="group text-left bg-white border border-[#E4DFD3] hover:border-[#164E3B]/55 rounded-xl p-5 transition-colors duration-150 flex flex-col justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164E3B]"
              >
                <div>
                  {/* Card Top Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-xs font-semibold text-[#7A7368] tabular-nums">
                          {String(juz.number).padStart(2, '0')}
                        </span>
                        <h2 className="text-base font-semibold text-[#1B1917] group-hover:text-[#164E3B] transition-colors truncate">
                          {juz.number}. Cüz · {juz.name}
                        </h2>
                      </div>
                      <p className="mt-1 text-xs text-[#57524A] truncate tabular-nums">
                        {startName} {juz.startSurah}:{juz.startAyah} — {endName} {juz.endSurah}:{juz.endAyah}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#7A7368] tabular-nums">
                        Sayfa {juz.startPage}–{juz.endPage} · {juz.surahCount} sure
                      </p>
                    </div>

                    <span
                      dir="rtl"
                      lang="ar"
                      className="font-arabic text-lg text-[#292524] group-hover:text-[#164E3B] transition-colors shrink-0 leading-tight"
                    >
                      {juz.arabicTitle}
                    </span>
                  </div>

                  {/* Verse Count Progress Indicator */}
                  <div className="mt-4">
                    <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                      <span className="font-semibold text-[#1B1917]">
                        {juz.ayahCount.toLocaleString('tr-TR')} ayet
                      </span>
                      <span className="text-[#7A7368]">
                        Kur’an’ın %{shareOfQuran}’i
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuenow={juz.ayahCount}
                      aria-valuemin={0}
                      aria-valuemax={MAX_JUZ_AYAH_COUNT}
                      aria-label={`${juz.number}. Cüz ayet yoğunluğu: ${juz.ayahCount} ayet`}
                      className="mt-1.5 h-2 w-full rounded-full bg-[#EFECE4] overflow-hidden"
                    >
                      <div
                        className="h-full rounded-full bg-[#164E3B] group-hover:bg-[#113D2E] transition-colors duration-150"
                        style={{ width: `${relativePct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Jump to First Verse Affordance */}
                <div className="mt-4 pt-3 border-t border-[#F0ECE3] flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#7A7368] truncate tabular-nums">
                    İlk ayet: <strong className="font-medium text-[#292524]">{startName} {juz.startSurah}:{juz.startAyah}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#164E3B] group-hover:underline underline-offset-4 whitespace-nowrap shrink-0">
                    <span>İlk ayete git</span>
                    <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
