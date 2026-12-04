import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  KeyRound,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { SURAHS, SURAH_BY_NUMBER } from '../data/surahs.ts';
import { foldTurkish } from '../lib/textSearch.ts';
import {
  askGemini,
  getSavedGeminiKey,
  saveGeminiKey,
} from '../lib/geminiClient.ts';
import type { EditionId, ElmaliliTafsirPage } from '../types.ts';

export type ElmaliliTarget =
  | { type: 'surah'; surahNumber: number; page: number }
  | { type: 'ayah'; surahNumber: number; ayahNumber: number };

interface ElmaliliViewProps {
  target: ElmaliliTarget;
  edition: EditionId;
  onChangeTarget: (next: ElmaliliTarget) => void;
}

export function ElmaliliView({
  target,
  edition,
  onChangeTarget,
}: ElmaliliViewProps) {
  const [pageData, setPageData] = useState<ElmaliliTafsirPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [aiResult, setAiResult] = useState<string | null>(null);
  const [aiMode, setAiMode] = useState<'simplify' | 'summarize' | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [pendingMode, setPendingMode] = useState<'simplify' | 'summarize' | null>(null);

  const [tocSearch, setTocSearch] = useState('');
  const [jumpSurah, setJumpSurah] = useState<number>(Math.max(1, target.surahNumber));
  const [jumpAyah, setJumpAyah] = useState<string>(
    target.type === 'ayah' ? String(target.ayahNumber) : '1'
  );
  const [jumpPageInput, setJumpPageInput] = useState<string>(
    target.type === 'surah' ? String(target.page) : '1'
  );

  const contentTopRef = useRef<HTMLDivElement | null>(null);
  const matchedParaRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setAiResult(null);
    setAiError(null);
    setAiMode(null);

    const safeSurah = Math.max(1, Math.min(114, target.surahNumber || 1));
    const url =
      target.type === 'ayah'
        ? `/api/tafsir/elmalili/ayah/${safeSurah}/${target.ayahNumber}?edition=${encodeURIComponent(edition)}`
        : `/api/tafsir/elmalili/surah/${safeSurah}?page=${Math.max(1, target.page)}`;

    fetch(url, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'Elmalılı tefsiri yüklenemedi.');
        }
        return res.json() as Promise<ElmaliliTafsirPage>;
      })
      .then((data) => {
        setPageData(data);
        setJumpSurah(data.surahNumber);
        setJumpPageInput(String(data.page));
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
            : 'Elmalılı Hamdi Yazır tefsiri yüklenirken bir hata oluştu.'
        );
        setLoading(false);
      });

    return () => controller.abort();
  }, [target, edition]);

  useEffect(() => {
    if (!loading && pageData?.matchedParagraphId && matchedParaRef.current) {
      matchedParaRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [loading, pageData?.matchedParagraphId, pageData?.page]);

  const executeGemini = async (mode: 'simplify' | 'summarize') => {
    if (!pageData || pageData.paragraphs.length === 0) return;
    const rawText = pageData.paragraphs.map((p) => p.text).join('\n\n');

    setAiLoading(true);
    setAiError(null);
    setAiMode(mode);

    const prompt =
      mode === 'simplify'
        ? `Aşağıdaki Elmalılı Muhammed Hamdi Yazır tefsiri (Hak Dîni Kur'an Dili) metnini anlam kaybı olmadan, Osmanlıca kelimeleri ve terkipleri günümüz akıcı Türkçesine sadeleştirerek yeniden yaz. Klasik tefsir kavramlarını koru:\n\n${rawText}`
        : `Aşağıdaki Elmalılı Muhammed Hamdi Yazır tefsiri (Hak Dîni Kur'an Dili) bölümünün ana fikrini, dilbilgisi ve kelâm vurgularını maddeler halinde anlaşılır bir günümüz Türkçesiyle özetle:\n\n${rawText}`;

    try {
      const reply = await askGemini(prompt);
      setAiResult(reply);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini yanıtı alınamadı.';
      setAiError(msg);
      if (msg.includes('API anahtar') || msg.includes('API key')) {
        setPendingMode(mode);
        setKeyInput(getSavedGeminiKey());
        setKeyModalOpen(true);
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleRunGemini = (mode: 'simplify' | 'summarize') => {
    if (!getSavedGeminiKey()) {
      setPendingMode(mode);
      setKeyInput('');
      setKeyModalOpen(true);
      return;
    }
    void executeGemini(mode);
  };

  const handleSaveKeyAndContinue = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = keyInput.trim();
    if (!trimmed) return;
    saveGeminiKey(trimmed);
    setKeyModalOpen(false);
    if (pendingMode) {
      const modeToRun = pendingMode;
      setPendingMode(null);
      void executeGemini(modeToRun);
    }
  };

  const filteredSurahs = useMemo(() => {
    const q = foldTurkish(tocSearch.trim());
    if (!q) return SURAHS;
    return SURAHS.filter(
      (s) =>
        String(s.number) === q ||
        foldTurkish(s.turkishName).includes(q) ||
        foldTurkish(s.meaning).includes(q) ||
        s.arabicName.includes(tocSearch.trim())
    );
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
    const maxPage = pageData?.totalPages ?? 1;
    const parsed = Math.max(1, Math.min(maxPage, Number(jumpPageInput) || 1));
    setJumpPageInput(String(parsed));
    onChangeTarget({
      type: 'surah',
      surahNumber: pageData?.surahNumber ?? jumpSurah,
      page: parsed,
    });
    contentTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const goToPage = (nextPage: number) => {
    const maxPage = pageData?.totalPages ?? 1;
    const clamped = Math.max(1, Math.min(maxPage, nextPage));
    onChangeTarget({
      type: 'surah',
      surahNumber: pageData?.surahNumber ?? jumpSurah,
      page: clamped,
    });
    contentTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div>
      {keyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E4DFD3] p-6 shadow-xl">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFECE4]">
              <div className="flex items-center gap-2 text-[#164E3B]">
                <KeyRound className="w-4 h-4" />
                <h3 className="font-serif text-lg font-semibold text-[#1B1917]">
                  Gemini API Anahtarı
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setKeyModalOpen(false)}
                className="p-1 text-[#7A7368] hover:text-[#1B1917] rounded-lg cursor-pointer"
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveKeyAndContinue} className="mt-4 space-y-4">
              <p className="text-xs leading-relaxed text-[#57524A]">
                Elmalılı tefsiri metnini günümüz Türkçesine sadeleştirmek veya özetlemek için kendi Google AI Studio anahtarınızı girin. Anahtarınız yalnızca sizin tarayıcınızda saklanır.
              </p>

              <div>
                <label
                  htmlFor="elmalili-gemini-key"
                  className="block text-xs font-medium text-[#1B1917] mb-1.5"
                >
                  API Anahtarı (AIza...)
                </label>
                <input
                  id="elmalili-gemini-key"
                  type="password"
                  required
                  autoFocus
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full bg-[#F8F6F1] border border-[#DCD6C8] rounded-lg px-3 py-2 text-xs text-[#1B1917] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#164E3B] hover:underline"
                >
                  <span>Ücretsiz anahtar al</span>
                  <ExternalLink className="w-3 h-3" />
                </a>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setKeyModalOpen(false)}
                    className="px-3 py-1.5 text-xs font-medium text-[#57524A] hover:text-[#1B1917] rounded-lg cursor-pointer"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-medium text-white bg-[#164E3B] hover:bg-[#113D2E] rounded-lg transition-colors cursor-pointer"
                  >
                    Kaydet ve Devam Et
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="pb-6 border-b border-[#E4DFD3] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-wider uppercase text-[#7A7368] tabular-nums">
            Türkçe Klasik Tefsir · 114 Sure Tam Metin · Sadeleştirilmiş Baskı
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#1B1917] [text-wrap:balance]">
            Hak Dîni Kur’an Dili
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#57524A]">
            Elmalılı Muhammed Hamdi Yazır (1878–1942) · Türkçe Kur’an-ı Kerim Tefsiri
          </p>
        </div>

        {pageData && pageData.totalPages > 1 && (
          <form
            onSubmit={handleJumpPageSubmit}
            className="flex items-center gap-2 text-xs shrink-0"
          >
            <label htmlFor="elmalili-page-jump" className="text-[#7A7368] font-medium">
              Bölüm sayfası:
            </label>
            <input
              id="elmalili-page-jump"
              type="number"
              min={1}
              max={pageData.totalPages}
              value={jumpPageInput}
              onChange={(e) => setJumpPageInput(e.target.value)}
              className="w-20 bg-white border border-[#DCD6C8] rounded-lg px-2.5 py-1.5 text-xs text-[#1B1917] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
            />
            <span className="text-[#7A7368] tabular-nums">/ {pageData.totalPages}</span>
            <button
              type="submit"
              className="px-3 py-1.5 font-medium text-[#1B1917] bg-[#EFECE4] hover:bg-[#E4DFD3] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Git
            </button>
          </form>
        )}
      </div>

      <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
          <form
            onSubmit={handleJumpAyahSubmit}
            className="bg-white border border-[#E4DFD3] rounded-xl p-4 sm:p-5 space-y-3"
          >
            <h2 className="text-xs font-semibold tracking-wider uppercase text-[#7A7368]">
              Ayete Göre Tefsire Git
            </h2>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label htmlFor="elmalili-surah-select" className="sr-only">
                  Sure seçin
                </label>
                <select
                  id="elmalili-surah-select"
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
                <label htmlFor="elmalili-ayah-input" className="sr-only">
                  Ayet numarası
                </label>
                <input
                  id="elmalili-ayah-input"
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

          <div className="bg-white border border-[#E4DFD3] rounded-xl p-4 sm:p-5">
            <h2 className="text-xs font-semibold tracking-wider uppercase text-[#7A7368]">
              Sure Fihristi (114 Sure)
            </h2>

            <div className="relative mt-3">
              <Search className="w-3.5 h-3.5 text-[#7A7368] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={tocSearch}
                onChange={(e) => setTocSearch(e.target.value)}
                placeholder="Sure adı veya no ara…"
                aria-label="Elmalılı tefsir sure fihristinde ara"
                className="w-full pl-8 pr-3 py-2 text-xs bg-[#F8F6F1] border border-[#DCD6C8] rounded-lg text-[#1B1917] placeholder:text-[#968E82] focus:outline-none focus:ring-2 focus:ring-[#164E3B]"
              />
            </div>

            <div className="mt-3 max-h-[380px] overflow-y-auto divide-y divide-[#F2EFE8] pr-1">
              {filteredSurahs.map((surah) => {
                const isActive = pageData?.surahNumber === surah.number;
                return (
                  <button
                    key={surah.number}
                    type="button"
                    onClick={() => {
                      onChangeTarget({
                        type: 'surah',
                        surahNumber: surah.number,
                        page: 1,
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
                    <span className="truncate">
                      {surah.number}. {surah.turkishName}
                    </span>
                    <span className="text-[11px] text-[#7A7368] tabular-nums whitespace-nowrap shrink-0">
                      {surah.ayahCount} ayet
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        <div ref={contentTopRef} className="lg:col-span-8 space-y-5">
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

          {loading && !pageData && !error && (
            <div className="bg-white border border-[#E4DFD3] rounded-xl p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-2 text-sm text-[#57524A]">
                <Loader2 className="w-4 h-4 animate-spin text-[#164E3B]" />
                <span>Elmalılı Hamdi Yazır tefsiri yükleniyor…</span>
              </div>
              <div className="space-y-3 animate-pulse">
                <div className="h-5 w-1/3 bg-[#EFECE4] rounded" />
                <div className="h-4 w-full bg-[#EFECE4] rounded" />
                <div className="h-4 w-11/12 bg-[#EFECE4] rounded" />
                <div className="h-4 w-5/6 bg-[#EFECE4] rounded" />
                <div className="h-4 w-full bg-[#EFECE4] rounded" />
              </div>
            </div>
          )}

          {!error && pageData && (
            <article
              className={`bg-white border border-[#E4DFD3] rounded-xl p-5 sm:p-8 transition-opacity duration-150 ${
                loading ? 'opacity-60' : 'opacity-100'
              }`}
            >
              <div className="pb-4 border-b border-[#EFECE4] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="font-serif text-2xl font-semibold text-[#1B1917] truncate">
                      {pageData.surahNumber}. {pageData.surahName}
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
                    {pageData.surahMeaning} · {pageData.revelationType} · {pageData.ayahCount} ayet · Sayfa{' '}
                    {pageData.page} / {pageData.totalPages}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={aiLoading || pageData.paragraphs.length === 0}
                    onClick={() => handleRunGemini('simplify')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#EAF2EE] border border-[#C6DDD1] text-[#164E3B] rounded-lg hover:bg-[#DCEAE3] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <BookOpenCheck className="w-3.5 h-3.5" />
                    <span>Sadeleştir</span>
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading || pageData.paragraphs.length === 0}
                    onClick={() => handleRunGemini('summarize')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#FBF8F0] border border-[#DFD4B8] text-[#78350F] rounded-lg hover:bg-[#F5EFE0] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Özetle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingMode(null);
                      setKeyInput(getSavedGeminiKey());
                      setKeyModalOpen(true);
                    }}
                    title="Gemini API Anahtarını Düzenle"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#F8F6F1] border border-[#DCD6C8] text-[#57524A] rounded-lg hover:bg-[#EFECE4] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>API</span>
                  </button>

                  <button
                    type="button"
                    disabled={pageData.page <= 1 || loading}
                    onClick={() => goToPage(pageData.page - 1)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#F8F6F1] border border-[#DCD6C8] text-[#1B1917] rounded-lg hover:bg-[#EFECE4] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Önceki</span>
                  </button>
                  <button
                    type="button"
                    disabled={pageData.page >= pageData.totalPages || loading}
                    onClick={() => goToPage(pageData.page + 1)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#F8F6F1] border border-[#DCD6C8] text-[#1B1917] rounded-lg hover:bg-[#EFECE4] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Sonraki</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {(aiLoading || aiError || aiResult) && (
                <div className="mt-5 rounded-xl border border-[#C6DDD1] bg-[#F4F8F6] p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#DCEAE3]">
                    <span className="text-xs font-semibold text-[#164E3B]">
                      {aiMode === 'simplify'
                        ? 'Gemini Günümüz Türkçesine Sadeleştirme'
                        : 'Gemini Elmalılı Tefsir Özeti'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAiResult(null);
                        setAiError(null);
                        setAiMode(null);
                      }}
                      className="text-xs text-[#57524A] hover:text-[#1B1917] cursor-pointer"
                    >
                      Kapat
                    </button>
                  </div>

                  {aiLoading && (
                    <div className="py-4 flex items-center gap-2 text-xs text-[#164E3B]">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Metin işleniyor…</span>
                    </div>
                  )}

                  {aiError && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-[#9A3412]">{aiError}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setKeyInput(getSavedGeminiKey());
                          setKeyModalOpen(true);
                        }}
                        className="text-xs font-medium text-[#164E3B] underline cursor-pointer"
                      >
                        API Anahtarını Gir
                      </button>
                    </div>
                  )}

                  {aiResult && !aiLoading && (
                    <div className="mt-3 text-sm leading-relaxed text-[#1B1917] whitespace-pre-line">
                      {aiResult}
                    </div>
                  )}
                </div>
              )}

              <div className="mt-6 space-y-4 max-w-[68ch]">
                {pageData.paragraphs.length === 0 ? (
                  <p className="text-sm text-center text-[#7A7368] py-8">
                    Bu bölümde metin bulunamadı.
                  </p>
                ) : (
                  pageData.paragraphs.map((para) => {
                    const isMatched = pageData.matchedParagraphId === para.id;

                    if (para.kind === 'heading') {
                      return (
                        <h3
                          key={para.id}
                          ref={isMatched ? matchedParaRef : undefined}
                          className={`pt-3 font-serif text-lg font-semibold text-[#164E3B] leading-snug ${
                            isMatched
                              ? 'bg-[#FBF6E8] border border-[#DFD4B8] rounded-lg px-4 py-2.5'
                              : ''
                          }`}
                        >
                          {para.text}
                        </h3>
                      );
                    }

                    if (para.kind === 'ayahLead') {
                      return (
                        <p
                          key={para.id}
                          ref={isMatched ? matchedParaRef : undefined}
                          className={`text-[15.5px] sm:text-base leading-[1.85] text-[#1B1917] ${
                            isMatched
                              ? 'bg-[#FBF6E8] border border-[#DFD4B8] rounded-lg px-4 py-3.5 font-medium'
                              : 'pt-2 border-t border-[#F2EFE8] first:border-t-0 first:pt-0'
                          }`}
                        >
                          {para.text}
                        </p>
                      );
                    }

                    return (
                      <p
                        key={para.id}
                        ref={isMatched ? matchedParaRef : undefined}
                        className={`text-[15.5px] sm:text-base leading-[1.85] text-[#292524] ${
                          isMatched
                            ? 'bg-[#FBF6E8] border border-[#DFD4B8] rounded-lg px-4 py-3.5'
                            : ''
                        }`}
                      >
                        {para.text}
                      </p>
                    );
                  })
                )}
              </div>

              <div className="mt-8 pt-5 border-t border-[#EFECE4] flex flex-wrap items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={pageData.page <= 1 || loading}
                  onClick={() => goToPage(pageData.page - 1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium bg-[#F8F6F1] border border-[#DCD6C8] text-[#1B1917] rounded-lg hover:bg-[#EFECE4] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Önceki sayfa</span>
                </button>

                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#7A7368] tabular-nums">
                  <span>
                    Sayfa <strong className="text-[#1B1917]">{pageData.page}</strong> /{' '}
                    {pageData.totalPages}
                  </span>
                  <span aria-hidden="true">·</span>
                  <a
                    href={pageData.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#57524A] hover:text-[#164E3B] underline decoration-[#D4CDBE] underline-offset-4 transition-colors"
                  >
                    <span>Hak Dîni Kur’an Dili Arşivi</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <button
                  type="button"
                  disabled={pageData.page >= pageData.totalPages || loading}
                  onClick={() => goToPage(pageData.page + 1)}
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
    </div>
  );
}
