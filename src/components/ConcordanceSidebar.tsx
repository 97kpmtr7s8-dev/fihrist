import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  JuzDistributionItem,
  SearchResponse,
  SurahDistributionItem,
  WordFrequencyItem,
} from '../types.ts';

type ChartView = 'juz' | 'surah';

interface ConcordanceSidebarProps {
  data: SearchResponse;
  selectedSurah: number | null;
  selectedJuz: number | null;
  onSelectSurah: (surahNumber: number | null) => void;
  onSelectJuz: (juzNumber: number | null) => void;
  onSearchForm: (form: string) => void;
  onSearchWord: (word: string) => void;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: JuzDistributionItem | SurahDistributionItem }>;
  chartView: ChartView;
}

function FrequencyTooltip({ active, payload, chartView }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  if (chartView === 'juz' && 'juz' in item) {
    return (
      <div className="bg-white border border-[#D4CDBE] rounded-lg px-3 py-2 shadow-sm text-xs tabular-nums">
        <p className="font-semibold text-[#1B1917]">{item.juz}. Cüz</p>
        <p className="mt-0.5 text-[#57524A]">
          {item.ayahCount} ayet · {item.occurrenceCount} eşleşme
        </p>
      </div>
    );
  }

  if ('turkishName' in item) {
    return (
      <div className="bg-white border border-[#D4CDBE] rounded-lg px-3 py-2 shadow-sm text-xs tabular-nums">
        <p className="font-semibold text-[#1B1917]">
          {item.surahNumber}. {item.turkishName} Suresi
        </p>
        <p className="mt-0.5 text-[#57524A]">
          {item.ayahCount} ayet · {item.occurrenceCount} eşleşme
        </p>
      </div>
    );
  }

  return null;
}

interface WordStatsTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: WordFrequencyItem }>;
  isArabic: boolean;
}

function WordStatsTooltip({ active, payload, isArabic }: WordStatsTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div className="bg-white border border-[#D4CDBE] rounded-lg px-3 py-2 shadow-sm text-xs tabular-nums">
      <p
        className={
          isArabic
            ? 'font-arabic text-base font-semibold text-[#1B1917] text-right'
            : 'font-semibold text-[#1B1917]'
        }
      >
        {item.word}
      </p>
      <p className="mt-0.5 text-[#57524A]">
        {item.count.toLocaleString('tr-TR')} kez · {item.ayahCount.toLocaleString('tr-TR')} ayette
      </p>
    </div>
  );
}

export function ConcordanceSidebar({
  data,
  selectedSurah,
  selectedJuz,
  onSelectSurah,
  onSelectJuz,
  onSearchForm,
  onSearchWord,
}: ConcordanceSidebarProps) {
  const [chartView, setChartView] = useState<ChartView>('juz');

  const maxSurahCount = data.surahDistribution[0]?.ayahCount ?? 1;
  const totalRev = data.mekkiCount + data.medeniCount;
  const mekkiPct = totalRev > 0 ? Math.round((data.mekkiCount / totalRev) * 100) : 0;
  const medeniPct = totalRev > 0 ? 100 - mekkiPct : 0;

  const topChartSurahs = useMemo(
    () => data.surahDistribution.slice(0, 8),
    [data.surahDistribution]
  );

  const peakJuz = useMemo(() => {
    let best: JuzDistributionItem | null = null;
    for (const item of data.juzDistribution) {
      if (item.ayahCount > 0 && (!best || item.ayahCount > best.ayahCount)) {
        best = item;
      }
    }
    return best;
  }, [data.juzDistribution]);

  const activeJuzCount = useMemo(
    () => data.juzDistribution.filter((item) => item.ayahCount > 0).length,
    [data.juzDistribution]
  );

  const hasJuzData = data.juzDistribution.length > 0 && activeJuzCount > 0;

  return (
    <aside className="space-y-8 lg:sticky lg:top-24">
      {/* Interactive Recharts Frequency Visualization (Juz 1-30 / Top Surahs) */}
      {(hasJuzData || topChartSurahs.length > 0) && (
        <section
          aria-labelledby="freq-chart-heading"
          className="bg-white border border-[#E4DFD3] rounded-xl p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFECE4]">
            <h2
              id="freq-chart-heading"
              className="text-xs font-semibold tracking-wider uppercase text-[#7A7368]"
            >
              Frekans Dağılımı
            </h2>

            <div
              role="group"
              aria-label="Grafik görünümü"
              className="inline-flex items-center p-0.5 bg-[#EFECE4] rounded-md text-[11px]"
            >
              <button
                type="button"
                onClick={() => setChartView('juz')}
                className={`px-2 py-1 font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  chartView === 'juz'
                    ? 'bg-white text-[#1B1917] shadow-xs'
                    : 'text-[#57524A] hover:text-[#1B1917]'
                }`}
              >
                Cüzler
              </button>
              <button
                type="button"
                onClick={() => setChartView('surah')}
                className={`px-2 py-1 font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  chartView === 'surah'
                    ? 'bg-white text-[#1B1917] shadow-xs'
                    : 'text-[#57524A] hover:text-[#1B1917]'
                }`}
              >
                Sureler
              </button>
            </div>
          </div>

          {chartView === 'juz' ? (
            <div className="mt-3.5">
              <div className="flex items-center justify-between gap-2 text-xs text-[#7A7368] tabular-nums mb-2">
                <span>
                  {activeJuzCount} cüzde geçiyor
                  {peakJuz ? ` · En yoğun: ${peakJuz.juz}. Cüz` : ''}
                </span>
                {selectedJuz !== null && (
                  <button
                    type="button"
                    onClick={() => onSelectJuz(null)}
                    className="inline-flex items-center gap-1 font-medium text-[#164E3B] hover:text-[#0F382A] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <X className="w-3 h-3" />
                    <span>{selectedJuz}. Cüz</span>
                  </button>
                )}
              </div>

              <div className="w-full h-[180px]" aria-label="Cüzlere göre kelime dağılım grafiği">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.juzDistribution}
                    margin={{ top: 8, right: 2, left: -24, bottom: 0 }}
                    barCategoryGap="16%"
                  >
                    <CartesianGrid
                      stroke="#EFECE4"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="juz"
                      ticks={[1, 5, 10, 15, 20, 25, 30]}
                      tick={{ fontSize: 11, fill: '#7A7368' }}
                      axisLine={{ stroke: '#E4DFD3' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#7A7368' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#F4F1EA' }}
                      content={<FrequencyTooltip chartView="juz" />}
                    />
                    <Bar
                      dataKey="ayahCount"
                      radius={[2, 2, 0, 0]}
                      maxBarSize={12}
                      onClick={(_barData, index) => {
                        const entry =
                          typeof index === 'number'
                            ? data.juzDistribution[index]
                            : undefined;
                        if (entry && entry.ayahCount > 0) {
                          onSelectJuz(
                            selectedJuz === entry.juz ? null : entry.juz
                          );
                        }
                      }}
                    >
                      {data.juzDistribution.map((entry) => {
                        const isSelected = selectedJuz === entry.juz;
                        const fill =
                          entry.ayahCount === 0
                            ? '#EFECE4'
                            : isSelected
                            ? '#A16207'
                            : selectedJuz !== null
                            ? '#C9D6D0'
                            : '#164E3B';
                        return (
                          <Cell
                            key={`juz-${entry.juz}`}
                            fill={fill}
                            className={entry.ayahCount > 0 ? 'cursor-pointer' : ''}
                          />
                        );
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <p className="mt-2 text-[11px] text-[#7A7368]">
                Ayetleri ilgili cüze daraltmak için sütunlara tıklayın.
              </p>
            </div>
          ) : (
            <div className="mt-3.5">
              <div className="flex items-center justify-between gap-2 text-xs text-[#7A7368] tabular-nums mb-2">
                <span>İlk {topChartSurahs.length} sure (ayet sayısı)</span>
                {selectedSurah !== null && (
                  <button
                    type="button"
                    onClick={() => onSelectSurah(null)}
                    className="inline-flex items-center gap-1 font-medium text-[#164E3B] hover:text-[#0F382A] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <X className="w-3 h-3" />
                    <span>Filtreyi kaldır</span>
                  </button>
                )}
              </div>

              <div
                className="w-full"
                style={{ height: Math.max(150, topChartSurahs.length * 28 + 16) }}
                aria-label="Surelere göre kelime dağılım grafiği"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topChartSurahs}
                    layout="vertical"
                    margin={{ top: 4, right: 12, left: 2, bottom: 0 }}
                    barCategoryGap="24%"
                  >
                    <CartesianGrid
                      stroke="#EFECE4"
                      strokeDasharray="3 3"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#7A7368' }}
                      axisLine={{ stroke: '#E4DFD3' }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="turkishName"
                      width={78}
                      tick={{ fontSize: 11, fill: '#292524' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#F4F1EA' }}
                      content={<FrequencyTooltip chartView="surah" />}
                    />
                    <Bar
                      dataKey="ayahCount"
                      radius={[0, 3, 3, 0]}
                      maxBarSize={14}
                      onClick={(_barData, index) => {
                        const entry =
                          typeof index === 'number'
                            ? topChartSurahs[index]
                            : undefined;
                        if (entry) {
                          onSelectSurah(
                            selectedSurah === entry.surahNumber
                              ? null
                              : entry.surahNumber
                          );
                        }
                      }}
                    >
                      {topChartSurahs.map((entry) => {
                        const isSelected = selectedSurah === entry.surahNumber;
                        const fill = isSelected
                          ? '#A16207'
                          : selectedSurah !== null
                          ? '#C9D6D0'
                          : '#164E3B';
                        return (
                          <Cell
                            key={`surah-${entry.surahNumber}`}
                            fill={fill}
                            className="cursor-pointer"
                          />
                        );
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <p className="mt-2 text-[11px] text-[#7A7368]">
                Yalnızca o suredeki ayetleri görmek için çubuğa tıklayın.
              </p>
            </div>
          )}
        </section>
      )}

      {/* Word Statistics Widget — Top 5 Most Frequently Occurring Words (Horizontal Bar Chart) */}
      {data.topWords && data.topWords.length > 0 && (
        <section
          aria-labelledby="word-stats-heading"
          className="bg-white border border-[#E4DFD3] rounded-xl p-4 sm:p-5"
        >
          <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[#EFECE4]">
            <h2
              id="word-stats-heading"
              className="text-xs font-semibold tracking-wider uppercase text-[#7A7368]"
            >
              Kelime İstatistikleri
            </h2>
            <span className="text-[11px] text-[#7A7368] tabular-nums">
              İlk {data.topWords.length} kelime
            </span>
          </div>

          <p className="mt-3 mb-2 text-xs text-[#7A7368] tabular-nums">
            Mevcut {data.totalAyahs.toLocaleString('tr-TR')} ayette en sık geçen kelimeler
          </p>

          <div
            className="w-full"
            style={{ height: Math.max(150, data.topWords.length * 32 + 22) }}
            aria-label="Mevcut sonuçlarda en sık geçen 5 kelime yatay çubuk grafiği"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.topWords}
                layout="vertical"
                margin={{ top: 4, right: 32, left: 2, bottom: 0 }}
                barCategoryGap="24%"
              >
                <CartesianGrid
                  stroke="#EFECE4"
                  strokeDasharray="3 3"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#7A7368' }}
                  axisLine={{ stroke: '#E4DFD3' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="word"
                  width={data.detectedScope === 'ar' ? 76 : 86}
                  tick={{
                    fontSize: data.detectedScope === 'ar' ? 13 : 12,
                    fill: '#292524',
                  }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F4F1EA' }}
                  content={
                    <WordStatsTooltip isArabic={data.detectedScope === 'ar'} />
                  }
                />
                <Bar
                  dataKey="count"
                  radius={[0, 4, 4, 0]}
                  maxBarSize={16}
                  onClick={(_barData, index) => {
                    const entry =
                      typeof index === 'number'
                        ? data.topWords[index]
                        : undefined;
                    if (entry) {
                      onSearchWord(entry.word);
                    }
                  }}
                >
                  {data.topWords.map((entry, idx) => {
                    const fill = entry.isQueryMatch
                      ? '#A16207'
                      : idx === 0
                      ? '#164E3B'
                      : '#2D6A54';
                    return (
                      <Cell
                        key={`top-word-${entry.word}`}
                        fill={fill}
                        className="cursor-pointer"
                      />
                    );
                  })}
                  <LabelList
                    dataKey="count"
                    position="right"
                    style={{
                      fontSize: 11,
                      fill: '#57524A',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <p className="mt-2 text-[11px] text-[#7A7368]">
            İlgili kelimeyi aramak için çubuğa tıklayın.
          </p>
        </section>
      )}

      {/* Surah Distribution List */}
      <section aria-labelledby="surah-dist-heading">
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E4DFD3]">
          <h2
            id="surah-dist-heading"
            className="text-xs font-semibold tracking-wider uppercase text-[#7A7368]"
          >
            En Çok Geçen Sureler
          </h2>
          {selectedSurah !== null && (
            <button
              type="button"
              onClick={() => onSelectSurah(null)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#164E3B] hover:text-[#0F382A] cursor-pointer whitespace-nowrap shrink-0"
            >
              <X className="w-3 h-3" />
              <span>Filtreyi kaldır</span>
            </button>
          )}
        </div>

        <div className="mt-3.5 space-y-2.5">
          {data.surahDistribution.map((item) => {
            const widthPct = Math.max(8, Math.round((item.ayahCount / maxSurahCount) * 100));
            const isSelected = selectedSurah === item.surahNumber;
            return (
              <button
                key={item.surahNumber}
                type="button"
                onClick={() =>
                  onSelectSurah(isSelected ? null : item.surahNumber)
                }
                className={`w-full text-left group rounded-lg px-2.5 py-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164E3B] ${
                  isSelected
                    ? 'bg-[#EAF2EE]'
                    : 'hover:bg-[#EFECE4]/70'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2 text-xs sm:text-[13px]">
                  <span
                    className={`truncate ${
                      isSelected
                        ? 'font-semibold text-[#164E3B]'
                        : 'font-medium text-[#292524] group-hover:text-[#164E3B]'
                    }`}
                  >
                    <span className="text-[#7A7368] tabular-nums mr-1.5">
                      {item.surahNumber}.
                    </span>
                    {item.turkishName}
                  </span>
                  <span className="text-[#57524A] tabular-nums whitespace-nowrap shrink-0">
                    {item.ayahCount} ayet
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full bg-[#EAE5DA] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      isSelected ? 'bg-[#164E3B]' : 'bg-[#164E3B]/70 group-hover:bg-[#164E3B]'
                    }`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Mekki / Medeni Distribution */}
      {totalRev > 0 && (
        <section aria-labelledby="revelation-dist-heading">
          <h2
            id="revelation-dist-heading"
            className="text-xs font-semibold tracking-wider uppercase text-[#7A7368] pb-2.5 border-b border-[#E4DFD3]"
          >
            Nüzul Dağılımı
          </h2>
          <div className="mt-4">
            <div
              className="h-2 w-full rounded-full overflow-hidden bg-[#EAE5DA] flex"
              role="img"
              aria-label={`Mekki %${mekkiPct}, Medeni %${medeniPct}`}
            >
              <div
                className="h-full bg-[#164E3B]"
                style={{ width: `${mekkiPct}%` }}
              />
              <div
                className="h-full bg-[#A16207]/70"
                style={{ width: `${medeniPct}%` }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-[#57524A] tabular-nums">
              <div>
                <span className="font-semibold text-[#1B1917]">Mekki</span>
                <span className="mx-1.5 text-[#A8A095]">·</span>
                <span>
                  {data.mekkiCount} ayet (%{mekkiPct})
                </span>
              </div>
              <div>
                <span className="font-semibold text-[#1B1917]">Medeni</span>
                <span className="mx-1.5 text-[#A8A095]">·</span>
                <span>
                  {data.medeniCount} ayet (%{medeniPct})
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Extracted Matched Word Forms */}
      {data.matchedForms.length > 1 && (
        <section aria-labelledby="matched-forms-heading">
          <h2
            id="matched-forms-heading"
            className="text-xs font-semibold tracking-wider uppercase text-[#7A7368] pb-2.5 border-b border-[#E4DFD3]"
          >
            Ayetlerdeki Kelime Biçimleri
          </h2>
          <p className="mt-2.5 text-xs text-[#7A7368]">
            Belirli bir biçime daraltmak için tıklayın.
          </p>
          <div className="mt-3 divide-y divide-[#EFECE4]">
            {data.matchedForms.slice(0, 10).map((item) => (
              <button
                key={item.form}
                type="button"
                onClick={() => onSearchForm(item.form)}
                className="w-full py-2 flex items-center justify-between gap-3 text-left text-xs sm:text-[13px] hover:text-[#164E3B] transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
              >
                <span
                  className={
                    data.detectedScope === 'ar'
                      ? 'font-arabic text-base text-[#1B1917]'
                      : 'font-medium text-[#292524]'
                  }
                >
                  {item.form}
                </span>
                <span className="text-[#7A7368] tabular-nums whitespace-nowrap shrink-0">
                  {item.count} kez
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </aside>
  );
}
