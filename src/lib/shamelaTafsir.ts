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
