import { IBN_KATHIR_BY_SURAH, IBN_KATHIR_MAX_PAGE } from '../data/ibnKathirIndex.ts';
import { SURAH_BY_NUMBER } from '../data/surahs.ts';
import { normalizeArabic } from './textSearch.ts';

const SHAMELA_BOOK_ID = 8473;
const SHAMELA_BASE_URL = `https://shamela.ws/book/${SHAMELA_BOOK_ID}`;

export interface ShamelaParagraph {
  id: string;
  text: string;
  isVerseQuote: boolean;
  isHadith: boolean;
  isHeading: boolean;
}

export interface ShamelaBookPage {
  pageId: number;
  volume: number;
  bookPage: number;
  surahNumber: number;
  surahName: string;
  partTitle: string;
  paragraphs: ShamelaParagraph[];
  rawText: string;
}

const pageCache = new Map<number, ShamelaBookPage>();
const pageInflight = new Map<number, Promise<ShamelaBookPage>>();

function decodeHtmlEntities(html: string): string {
  return html
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function detectSurahFromPageId(pageId: number): { surahNumber: number; surahName: string } {
  for (const [surahNumber, range] of IBN_KATHIR_BY_SURAH.entries()) {
    if (pageId >= range.startPage && pageId <= range.endPage) {
      const meta = SURAH_BY_NUMBER.get(surahNumber);
      return {
        surahNumber,
        surahName: meta?.turkishName ?? `Sure ${surahNumber}`,
      };
    }
  }
  return { surahNumber: 1, surahName: 'Fâtiha' };
}

function parseShamelaHtml(pageId: number, html: string): ShamelaBookPage {
  const { surahNumber, surahName } = detectSurahFromPageId(pageId);

  const volMatch = html.match(/الجزء\s*[:：]?\s*(\d+)/) || html.match(/ج\s*(\d+)/);
  const pageMatch = html.match(/الصفحة\s*[:：]?\s*(\d+)/) || html.match(/ص\s*(\d+)/);
  const volume = volMatch ? Number(volMatch[1]) : Math.ceil(pageId / 500);
  const bookPage = pageMatch ? Number(pageMatch[1]) : pageId;

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const partTitle = titleMatch ? stripTags(titleMatch[1]).replace(/\s*-\s*المكتبة الشاملة.*$/, '') : `İbn Kesîr Tefsiri — ${surahName}`;

  const nassMatch = html.match(/<div[^>]*class=["'][^"']*nass[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const bodyHtml = nassMatch ? nassMatch[1] : html;

  const rawBlocks = bodyHtml
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/h[1-6]>/gi, '\n')
    .split(/\n+/)
    .map((block) => stripTags(block))
    .filter((line) => line.length > 1);

  const paragraphs: ShamelaParagraph[] = rawBlocks.map((text, idx) => {
    const isVerseQuote = /﴿[^﴾]+﴾/.test(text) || /\{[^}]+\}/.test(text);
    const isHadith = /(?:حدثنا|أخبرنا|عن\s+أبي|قال\s+رسول\s+الله|صلى\s+الله\s+عليه\s+وسلم)/.test(text);
    const isHeading = text.length < 90 && (text.startsWith('تفسير') || text.startsWith('سورة') || text.startsWith('فصل'));

    return {
      id: `ik-${pageId}-${idx}`,
      text,
      isVerseQuote,
      isHadith,
      isHeading,
    };
  });

  if (paragraphs.length === 0) {
    paragraphs.push({
      id: `ik-${pageId}-empty`,
      text: 'Bu sayfa için Şâmile metni ayrıştırılamadı.',
      isVerseQuote: false,
      isHadith: false,
      isHeading: false,
    });
  }

  return {
    pageId,
    volume,
    bookPage,
    surahNumber,
    surahName,
    partTitle,
    paragraphs,
    rawText: paragraphs.map((p) => p.text).join('\n\n'),
  };
}

async function fetchWithCorsFallback(targetUrl: string): Promise<string> {
  const candidates = [
    targetUrl,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
    `https://corsproxy.io/?${encodeURIComponent(targetUrl)}`,
  ];

  let lastError: unknown = null;
  for (const url of candidates) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const text = await res.text();
      if (text && text.length > 200) {
        return text;
      }
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Şâmile sayfası alınamadı.');
}

export async function fetchShamelaIbnKathirPage(pageId: number): Promise<ShamelaBookPage> {
  const safePage = Math.max(1, Math.min(IBN_KATHIR_MAX_PAGE, Math.floor(pageId)));
  const cached = pageCache.get(safePage);
  if (cached) return cached;

  const inflight = pageInflight.get(safePage);
  if (inflight) return inflight;

  const loader = (async () => {
    const html = await fetchWithCorsFallback(`${SHAMELA_BASE_URL}/${safePage}`);
    const parsed = parseShamelaHtml(safePage, html);
    pageCache.set(safePage, parsed);
    return parsed;
  })().finally(() => {
    pageInflight.delete(safePage);
  });

  pageInflight.set(safePage, loader);
  return loader;
}

export async function locateIbnKathirPageForAyah(
  surahNumber: number,
  ayahNumber: number,
  surahAyahNormTexts: Map<number, string>
): Promise<ShamelaBookPage> {
  const range = IBN_KATHIR_BY_SURAH.get(surahNumber);
  if (!range) {
    return fetchShamelaIbnKathirPage(1);
  }

  const totalAyahsInSurah = SURAH_BY_NUMBER.get(surahNumber)?.ayahCount ?? 1;
  const ratio = Math.max(0, Math.min(1, (ayahNumber - 1) / Math.max(1, totalAyahsInSurah)));
  const span = Math.max(0, range.endPage - range.startPage);
  const estimatedPage = Math.min(range.endPage, range.startPage + Math.floor(span * ratio));

  const targetNorm = surahAyahNormTexts.get(ayahNumber) ?? '';
  const targetSnippet = targetNorm.split(/\s+/).slice(0, 4).join(' ');

  const candidatePages = Array.from(
    new Set([
      estimatedPage,
      Math.max(range.startPage, estimatedPage - 1),
      Math.min(range.endPage, estimatedPage + 1),
    ])
  );

  for (const p of candidatePages) {
    try {
      const page = await fetchShamelaIbnKathirPage(p);
      if (targetSnippet && normalizeArabic(page.rawText).includes(targetSnippet)) {
        return page;
      }
    } catch {
      // Sonraki adayı dene
    }
  }

  return fetchShamelaIbnKathirPage(estimatedPage);
}
export function toPublicShamelaPage(
  page: ShamelaBookPage,
  extra?: {
    requestedAyah?: number;
    referenceVerse?: {
      surahNumber: number;
      ayahNumber: number;
      turkishSurahName: string;
      arabicText: string;
      translationText: string;
    };
  }
) {
  const surahMeta = SURAH_BY_NUMBER.get(page.surahNumber);
  const range = IBN_KATHIR_BY_SURAH.get(page.surahNumber);

  return {
    source: 'shamela.ws',
    bookId: SHAMELA_BOOK_ID,
    bookTitle: 'Tefsîru’l-Kur’âni’l-Azîm (İbn Kesîr)',
    shamelaUrl: `${SHAMELA_BASE_URL}/${page.pageId}`,
    pageId: page.pageId,
    maxPageId: IBN_KATHIR_MAX_PAGE,
    volume: page.volume,
    bookPage: page.bookPage,
    surahNumber: page.surahNumber,
    surahName: surahMeta ? surahMeta.turkishName : page.surahName,
    arabicSurahName: surahMeta ? surahMeta.arabicName : '',
    surahStartPage: range ? range.startPage : page.pageId,
    surahEndPage: range ? range.endPage : page.pageId,
    partTitle: page.partTitle,
    paragraphs: page.paragraphs,
    ...extra,
  };
}
