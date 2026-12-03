import {
  IBN_KATHIR_BOOK_ID,
  IBN_KATHIR_BY_SURAH,
  IBN_KATHIR_MAX_PAGE,
  findSurahNumberForShamelaPage,
} from '../data/ibnKathirIndex.ts';
import { SURAH_BY_NUMBER } from '../data/surahs.ts';
import { normalizeArabic } from './textSearch.ts';
import type {
  ShamelaTafsirPage,
  TafsirParagraph,
  TafsirRunKind,
  TafsirTextRun,
} from '../types.ts';

interface CachedShamelaPage extends ShamelaTafsirPage {
  rawPlainText: string;
}

const MAX_CACHED_PAGES = 600;
const pageCache = new Map<number, CachedShamelaPage>();
const pageInflight = new Map<number, Promise<CachedShamelaPage>>();
const ayahPageCache = new Map<string, number>();

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

function parseArabicIndicInt(str: string): number {
  let out = '';
  for (const ch of str) {
    const idx = ARABIC_INDIC_DIGITS.indexOf(ch);
    if (idx !== -1) {
      out += String(idx);
    } else if (ch >= '0' && ch <= '9') {
      out += ch;
    }
  }
  return out ? Number(out) : NaN;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

function splitQuranQuotes(text: string, fallbackKind: TafsirRunKind): TafsirTextRun[] {
  if (!text) return [];
  const runs: TafsirTextRun[] = [];
  const regex = /(﴿[^﴾]+﴾)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      runs.push({ text: text.slice(lastIdx, match.index), kind: fallbackKind });
    }
    runs.push({ text: match[1], kind: 'quran' });
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < text.length) {
    runs.push({ text: text.slice(lastIdx), kind: fallbackKind });
  }
  return runs;
}

function parseParagraphRuns(paragraphHtml: string): TafsirTextRun[] {
  // Remove anchor/copy buttons that Shamela embeds in every paragraph
  const cleaned = paragraphHtml
    .replace(/<a[^>]*class="[^"]*btn_tag[^"]*"[^>]*>[\s\S]*?<\/a>/gi, '')
    .replace(/<span[^>]*class="[^"]*anchor[^"]*"[^>]*><\/span>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n');

  const runs: TafsirTextRun[] = [];
  const tagRegex = /<(\/?)span([^>]*)>/gi;
  const kindStack: TafsirRunKind[] = ['text'];
  let cursor = 0;
  let m: RegExpExecArray | null;

  while ((m = tagRegex.exec(cleaned)) !== null) {
    if (m.index > cursor) {
      const chunk = decodeHtmlEntities(cleaned.slice(cursor, m.index).replace(/<[^>]+>/g, ''));
      if (chunk) {
        const currentKind = kindStack[kindStack.length - 1];
        runs.push(...splitQuranQuotes(chunk, currentKind));
      }
    }

    const isClose = m[1] === '/';
    const attrs = m[2] || '';
    if (isClose) {
      if (kindStack.length > 1) kindStack.pop();
    } else {
      const classMatch = attrs.match(/class="([^"]+)"/i);
      const cls = classMatch ? classMatch[1] : '';
      let nextKind: TafsirRunKind = kindStack[kindStack.length - 1];
      if (/\bc4\b/.test(cls)) nextKind = 'heading';
      else if (/\bc2\b/.test(cls)) nextKind = 'footnoteRef';
      else if (/\bc1\b/.test(cls)) nextKind = 'hadith';
      else if (/\bc5\b/.test(cls) || /\bspecial\b/.test(cls)) nextKind = 'emphasis';
      kindStack.push(nextKind);
    }

    cursor = m.index + m[0].length;
  }

  if (cursor < cleaned.length) {
    const tail = decodeHtmlEntities(cleaned.slice(cursor).replace(/<[^>]+>/g, ''));
    if (tail) {
      runs.push(...splitQuranQuotes(tail, kindStack[kindStack.length - 1]));
    }
  }

  // Merge adjacent runs of identical kind & trim outer whitespace cleanly
  const merged: TafsirTextRun[] = [];
  for (const run of runs) {
    const normalizedText = run.text.replace(/[ \t]+/g, ' ');
    if (!normalizedText) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.kind === run.kind) {
      prev.text += normalizedText;
    } else {
      merged.push({ text: normalizedText, kind: run.kind });
    }
  }

  return merged;
}

function parseShamelaPageHtml(pageId: number, html: string): CachedShamelaPage {
  const nassOpenMatch = html.match(/<div[^>]+class="[^"]*nass[^"]*"[^>]*>/i);
  let nassContent = '';
  let printedPage = String(pageId);

  if (nassOpenMatch && typeof nassOpenMatch.index === 'number') {
    const openTag = nassOpenMatch[0];
    const pageNumAttr = openTag.match(/data-page-num="([^"]+)"/i);
    if (pageNumAttr) {
      printedPage = pageNumAttr[1];
    }
    const startIdx = nassOpenMatch.index + openTag.length;
    const endMarker = html.indexOf('<div id="appended_pages"', startIdx);
    const slice = endMarker !== -1 ? html.slice(startIdx, endMarker) : html.slice(startIdx);
    const closeDivIdx = slice.lastIndexOf('</div>');
    nassContent = closeDivIdx !== -1 ? slice.slice(0, closeDivIdx) : slice;
  }

  const volumeMatch = html.match(/id="fld_part_bottom"[^>]*value="([^"]+)"/i);
  const volume = volumeMatch ? volumeMatch[1] : '';

  // Separate main body from footnotes (<hr><p class="hamesh">...</p>)
  let bodyHtml = nassContent;
  const footnotes: string[] = [];

  const hameshMatch = nassContent.match(/<p[^>]+class="[^"]*hamesh[^"]*"[^>]*>([\s\S]*?)<\/p>/i);
  if (hameshMatch && typeof hameshMatch.index === 'number') {
    bodyHtml = nassContent.slice(0, hameshMatch.index).replace(/<hr\s*\/?>\s*$/i, '');
    const rawHamesh = hameshMatch[1];
    for (const part of rawHamesh.split(/<br\s*\/?>/i)) {
      const cleaned = stripTags(part);
      if (cleaned) footnotes.push(cleaned);
    }
  }

  const paragraphs: TafsirParagraph[] = [];
  const pRegex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let pMatch: RegExpExecArray | null;
  let pIdx = 0;

  while ((pMatch = pRegex.exec(bodyHtml)) !== null) {
    const runs = parseParagraphRuns(pMatch[1]);
    const hasNonSpace = runs.some((r) => r.text.trim().length > 0);
    if (hasNonSpace) {
      paragraphs.push({
        id: `p-${pageId}-${pIdx++}`,
        runs,
      });
    }
  }

  const rawPlainText = paragraphs
    .map((p) => p.runs.map((r) => r.text).join(''))
    .join('\n');

  const surahNumber = findSurahNumberForShamelaPage(pageId);
  const surahMeta = surahNumber && surahNumber >= 1 ? SURAH_BY_NUMBER.get(surahNumber) : null;
  const range = surahNumber !== null ? IBN_KATHIR_BY_SURAH.get(surahNumber) : null;

  return {
    bookId: IBN_KATHIR_BOOK_ID,
    pageId,
    maxPage: IBN_KATHIR_MAX_PAGE,
    printedPage,
    volume,
    surahNumber,
    surahName:
      surahNumber === 0
        ? 'Mukaddime (İbn Kesîr)'
        : surahMeta
        ? `${surahMeta.turkishName} Suresi`
        : 'Tahkik Mukaddimesi',
    arabicSurahName:
      surahNumber === 0
        ? 'مقدمة ابن كثير'
        : surahMeta
        ? surahMeta.arabicName
        : 'مقدمة التحقيق',
    surahStartPage: range ? range.startPage : 1,
    surahEndPage: range ? range.endPage : 55,
    requestedAyah: null,
    paragraphs,
    footnotes,
    sourceUrl: `https://shamela.ws/book/${IBN_KATHIR_BOOK_ID}/${pageId}`,
    rawPlainText,
  };
}

export async function fetchShamelaIbnKathirPage(pageId: number): Promise<CachedShamelaPage> {
  const clamped = Math.max(1, Math.min(IBN_KATHIR_MAX_PAGE, Math.floor(pageId)));
  const cached = pageCache.get(clamped);
  if (cached) return cached;

  const inflight = pageInflight.get(clamped);
  if (inflight) return inflight;

  const promise = (async () => {
    const url = `https://shamela.ws/book/${IBN_KATHIR_BOOK_ID}/${clamped}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'KuranFihristi/1.0 (+https://shamela.ws)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) {
      throw new Error(`shamela.ws sayfası yüklenemedi (HTTP ${res.status})`);
    }
    const html = await res.text();
    const parsed = parseShamelaPageHtml(clamped, html);

    if (pageCache.size >= MAX_CACHED_PAGES) {
      const oldestKey = pageCache.keys().next().value;
      if (typeof oldestKey === 'number') {
        pageCache.delete(oldestKey);
      }
    }
    pageCache.set(clamped, parsed);
    return parsed;
  })().finally(() => {
    pageInflight.delete(clamped);
  });

  pageInflight.set(clamped, promise);
  return promise;
}

/**
 * Extracts verified main-surah ayah numbers quoted inside ﴿... (N) ...﴾ on a Shamela page.
 * Cross-checks words inside ﴿...﴾ against the actual Surah's ayah text so citations from
 * other Surahs never skew binary search positioning.
 */
function extractVerifiedSurahAyahNumbers(
  page: CachedShamelaPage,
  surahAyahNormTexts: Map<number, string>
): number[] {
  const found = new Set<number>();
  const maxAyah = surahAyahNormTexts.size;
  const quoteRegex = /﴿([^﴾]+)﴾/g;
  let match: RegExpExecArray | null;

  while ((match = quoteRegex.exec(page.rawPlainText)) !== null) {
    const quote = match[1];
    const normQuote = normalizeArabic(quote);
    const numRegex = /\(([٠-٩0-9]+)\)/g;
    let nm: RegExpExecArray | null;
    while ((nm = numRegex.exec(quote)) !== null) {
      const n = parseArabicIndicInt(nm[1]);
      if (!Number.isInteger(n) || n < 1 || n > maxAyah) continue;

      const expectedNorm = surahAyahNormTexts.get(n);
      if (!expectedNorm) continue;

      // Verify at least 2 significant words (or 1 word for very short ayahs) match the surah's ayah
      const words = expectedNorm.split(/\s+/).filter((w) => w.length >= 2);
      const needed = words.length <= 2 ? 1 : 2;
      let hits = 0;
      for (const w of words.slice(0, 6)) {
        if (normQuote.includes(w)) {
          hits++;
          if (hits >= needed) break;
        }
      }
      if (hits >= needed) {
        found.add(n);
      }
    }
  }

  return Array.from(found).sort((a, b) => a - b);
}

function pageContainsAyahText(page: CachedShamelaPage, targetNormAyah: string): boolean {
  const normPage = normalizeArabic(page.rawPlainText);
  const words = targetNormAyah.split(/\s+/).filter((w) => w.length >= 3);
  if (words.length === 0) return false;
  const sample = words.slice(0, Math.min(4, words.length)).join(' ');
  return normPage.includes(sample);
}

/**
 * Locates the exact Shamela page in Tafsir Ibn Kathir (book 8473) for a given Surah & Ayah
 * using bounded binary search over the Surah's verified page range.
 */
export async function locateIbnKathirPageForAyah(
  surahNumber: number,
  ayahNumber: number,
  surahAyahNormTexts: Map<number, string>
): Promise<CachedShamelaPage> {
  const range = IBN_KATHIR_BY_SURAH.get(surahNumber);
  if (!range) {
    throw new Error('Geçersiz sure numarası.');
  }

  const cacheKey = `${surahNumber}:${ayahNumber}`;
  const cachedPageId = ayahPageCache.get(cacheKey);
  if (cachedPageId) {
    return fetchShamelaIbnKathirPage(cachedPageId);
  }

  // Short surahs (<= 8 pages) — quick linear check from startPage
  if (range.endPage - range.startPage <= 6 || ayahNumber <= 1) {
    const targetNorm = surahAyahNormTexts.get(ayahNumber) ?? '';
    for (let p = range.startPage; p <= Math.min(range.endPage, range.startPage + 6); p++) {
      const page = await fetchShamelaIbnKathirPage(p);
      const nums = extractVerifiedSurahAyahNumbers(page, surahAyahNormTexts);
      if (nums.includes(ayahNumber) || (targetNorm && pageContainsAyahText(page, targetNorm))) {
        ayahPageCache.set(cacheKey, p);
        return page;
      }
    }
    const start = await fetchShamelaIbnKathirPage(range.startPage);
    ayahPageCache.set(cacheKey, start.pageId);
    return start;
  }

  let low = range.startPage;
  let high = range.endPage;
  let bestPage = range.startPage;
  const targetNorm = surahAyahNormTexts.get(ayahNumber) ?? '';

  for (let step = 0; step < 11 && low <= high; step++) {
    const mid = Math.floor((low + high) / 2);
    let probePage = await fetchShamelaIbnKathirPage(mid);
    let nums = extractVerifiedSurahAyahNumbers(probePage, surahAyahNormTexts);

    // If this page is mid-commentary without a new ayah heading, peek nearby pages
    if (nums.length === 0) {
      for (const offset of [-1, 1, -2, 2, -3]) {
        const candidate = mid + offset;
        if (candidate < low || candidate > high) continue;
        const alt = await fetchShamelaIbnKathirPage(candidate);
        const altNums = extractVerifiedSurahAyahNumbers(alt, surahAyahNormTexts);
        if (altNums.length > 0) {
          probePage = alt;
          nums = altNums;
          break;
        }
      }
    }

    if (nums.length === 0) {
      // Fall back to shrinking toward proportional estimate
      const totalAyahs = Math.max(1, surahAyahNormTexts.size);
      const ratio = (ayahNumber - 1) / totalAyahs;
      const estimated = Math.round(range.startPage + ratio * (range.endPage - range.startPage));
      bestPage = Math.max(range.startPage, Math.min(range.endPage, estimated));
      break;
    }

    const minAyah = nums[0];
    const maxAyah = nums[nums.length - 1];

    if (nums.includes(ayahNumber) || (ayahNumber >= minAyah && ayahNumber <= maxAyah)) {
      bestPage = probePage.pageId;
      break;
    }

    if (maxAyah < ayahNumber) {
      bestPage = probePage.pageId;
      low = Math.max(low + 1, probePage.pageId + 1);
    } else {
      high = Math.min(high - 1, probePage.pageId - 1);
    }
  }

  // Final neighborhood verification (+/- 2 pages) to ensure exact hit if verse starts right next door
  if (targetNorm) {
    const center = await fetchShamelaIbnKathirPage(bestPage);
    if (
      extractVerifiedSurahAyahNumbers(center, surahAyahNormTexts).includes(ayahNumber) ||
      pageContainsAyahText(center, targetNorm)
    ) {
      ayahPageCache.set(cacheKey, center.pageId);
      return center;
    }
    for (const offset of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) {
      const p = bestPage + offset;
      if (p < range.startPage || p > range.endPage) continue;
      const neighbor = await fetchShamelaIbnKathirPage(p);
      if (
        extractVerifiedSurahAyahNumbers(neighbor, surahAyahNormTexts).includes(ayahNumber) ||
        pageContainsAyahText(neighbor, targetNorm)
      ) {
        ayahPageCache.set(cacheKey, neighbor.pageId);
        return neighbor;
      }
    }
  }

  const finalPage = await fetchShamelaIbnKathirPage(bestPage);
  ayahPageCache.set(cacheKey, finalPage.pageId);
  return finalPage;
}

export function toPublicShamelaPage(
  page: CachedShamelaPage,
  extras?: Partial<Pick<ShamelaTafsirPage, 'requestedAyah' | 'referenceVerse'>>
): ShamelaTafsirPage {
  const { rawPlainText: _omit, ...rest } = page;
  return {
    ...rest,
    ...extras,
  };
}
