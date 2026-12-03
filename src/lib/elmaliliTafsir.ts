import { SURAH_BY_NUMBER } from '../data/surahs.ts';
import { foldTurkish } from './textSearch.ts';
import type { ElmaliliParagraph, ElmaliliTafsirPage } from '../types.ts';

const ELMALILI_RAW_BASE =
  'https://raw.githubusercontent.com/kurancilar/json/main/tafseer/elmalili';
const ELMALILI_VIEW_BASE =
  'https://github.com/kurancilar/json/blob/main/tafseer/elmalili';

interface ParsedParagraph extends ElmaliliParagraph {
  folded: string;
  leadingAyahStart?: number;
  leadingAyahEnd?: number;
}

interface ParsedElmaliliSurah {
  surahNumber: number;
  paragraphs: ParsedParagraph[];
  pages: Array<{ startIdx: number; endIdx: number }>;
  sourceUrl: string;
}

const MAX_CACHED_SURAHS = 40;
const surahCache = new Map<number, ParsedElmaliliSurah>();
const surahInflight = new Map<number, Promise<ParsedElmaliliSurah>>();

function cleanMarkdownText(raw: string): string {
  return raw
    // Unwrap Pandoc hard 72-column line wraps inside a paragraph
    .replace(/\r?\n+/g, ' ')
    // Unescape Markdown backslash escapes (\', \", \..., \-, \[, \], \*, \_)
    .replace(/\\(['".\-_*[\]()!#])/g, '$1')
    // Remove leftover empty quote shells from stripped inline Arabic snippets
    .replace(/"\s*"/g, '')
    // Normalize whitespace & punctuation spacing
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}

function isSeparatorLine(text: string): boolean {
  return /^[-=_*]{4,}$/.test(text.replace(/\s+/g, ''));
}

function parseLeadingAyahRange(
  text: string,
  maxAyah: number
): { start: number; end: number } | null {
  // Matches "255- ...", "1-2-3- ...", "5-6- ..."
  const m = text.match(/^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))*(?:\s*[-–.])\s*/);
  if (!m) return null;

  const prefix = m[0];
  const nums = Array.from(prefix.matchAll(/\d{1,3}/g))
    .map((x) => Number(x[0]))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= maxAyah);

  if (nums.length === 0) return null;
  const start = nums[0];
  let end = start;
  for (let i = 1; i < nums.length; i++) {
    if (nums[i] > end && nums[i] - end <= 15) {
      end = nums[i];
    }
  }
  return { start, end };
}

function classifyParagraph(
  text: string,
  maxAyah: number
): {
  kind: 'heading' | 'ayahLead' | 'body';
  leadingAyahStart?: number;
  leadingAyahEnd?: number;
} {
  // Classic Hak Dini Kur'an Dili section subheadings like "6-TAHLİL VE MÜNASEBETLER:" or "NÜZUL SEBEBİ:"
  const headingColonMatch = text.match(/^(?:\d{1,3}\s*[-–]\s*)?([A-ZÇĞİÖŞÜÂÎÛ\s'’\-]{4,70}):/);
  if (headingColonMatch && text.length < 110) {
    return { kind: 'heading' };
  }

  const range = parseLeadingAyahRange(text, maxAyah);
  if (range) {
    return {
      kind: 'ayahLead',
      leadingAyahStart: range.start,
      leadingAyahEnd: range.end,
    };
  }

  if (text.length <= 72 && /^[A-ZÇĞİÖŞÜ0-9\s'’\-:().]+$/.test(text)) {
    return { kind: 'heading' };
  }

  return { kind: 'body' };
}

function paginateParagraphs(
  paragraphs: ParsedParagraph[]
): Array<{ startIdx: number; endIdx: number }> {
  const TARGET_CHARS = 5600;
  const MAX_PARAS = 16;

  if (paragraphs.length === 0) {
    return [{ startIdx: 0, endIdx: 0 }];
  }

  const pages: Array<{ startIdx: number; endIdx: number }> = [];
  let start = 0;

  while (start < paragraphs.length) {
    let end = start;
    let chars = 0;

    while (end < paragraphs.length && end - start < MAX_PARAS) {
      const nextLen = paragraphs[end].text.length;
      if (end > start && chars + nextLen > TARGET_CHARS) {
        break;
      }
      chars += nextLen;
      end += 1;
    }

    if (end === start) {
      end = start + 1;
    }
    pages.push({ startIdx: start, endIdx: end });
    start = end;
  }

  return pages;
}

function parseElmaliliMarkdown(
  surahNumber: number,
  markdown: string
): ParsedElmaliliSurah {
  const surahMeta = SURAH_BY_NUMBER.get(surahNumber);
  const maxAyah = surahMeta?.ayahCount ?? 286;

  const rawBlocks = markdown.split(/\r?\n\s*\r?\n/);
  const paragraphs: ParsedParagraph[] = [];

  for (let i = 0; i < rawBlocks.length; i++) {
    const cleaned = cleanMarkdownText(rawBlocks[i]);
    if (!cleaned || isSeparatorLine(cleaned)) continue;

    // Skip the redundant top title block like "2-BAKARA:" or "112-İHLAS:"
    if (i <= 2 && /^\d{1,3}\s*[-–]\s*[A-ZÇĞİÖŞÜÂÎÛ\s'’\-]+:?$/.test(cleaned)) {
      continue;
    }

    const classified = classifyParagraph(cleaned, maxAyah);
    paragraphs.push({
      id: `e-${surahNumber}-${paragraphs.length}`,
      text: cleaned,
      kind: classified.kind,
      ayahNumber: classified.leadingAyahStart,
      leadingAyahStart: classified.leadingAyahStart,
      leadingAyahEnd: classified.leadingAyahEnd,
      folded: foldTurkish(cleaned),
    });
  }

  return {
    surahNumber,
    paragraphs,
    pages: paginateParagraphs(paragraphs),
    sourceUrl: `${ELMALILI_VIEW_BASE}/${surahNumber}.md`,
  };
}

export async function fetchElmaliliSurah(
  surahNumber: number
): Promise<ParsedElmaliliSurah> {
  if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) {
    throw new Error('Geçersiz sure numarası.');
  }

  const cached = surahCache.get(surahNumber);
  if (cached) {
    surahCache.delete(surahNumber);
    surahCache.set(surahNumber, cached);
    return cached;
  }

  const inflight = surahInflight.get(surahNumber);
  if (inflight) return inflight;

  const loader = (async () => {
    const url = `${ELMALILI_RAW_BASE}/${surahNumber}.md`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'KuranFihristi/1.0 (+https://kuranfihristi.app)',
      },
    });
    if (!res.ok) {
      throw new Error(`Elmalılı tefsiri alınamadı (Sure ${surahNumber}: HTTP ${res.status})`);
    }
    const markdown = await res.text();
    const parsed = parseElmaliliMarkdown(surahNumber, markdown);

    if (surahCache.size >= MAX_CACHED_SURAHS) {
      const oldestKey = surahCache.keys().next().value;
      if (oldestKey !== undefined) {
        surahCache.delete(oldestKey);
      }
    }
    surahCache.set(surahNumber, parsed);
    return parsed;
  })().finally(() => {
    surahInflight.delete(surahNumber);
  });

  surahInflight.set(surahNumber, loader);
  return loader;
}

function extractSignificantTokens(text: string): string[] {
  return foldTurkish(text)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4)
    .slice(0, 12);
}

function tokenOverlapScore(paragraphFolded: string, tokens: string[]): number {
  if (tokens.length === 0) return 0;
  let hits = 0;
  for (const token of tokens) {
    if (paragraphFolded.includes(token)) hits += 1;
  }
  return hits / tokens.length;
}

function findPageIndexForParagraph(
  parsed: ParsedElmaliliSurah,
  paragraphIndex: number
): number {
  for (let i = 0; i < parsed.pages.length; i++) {
    if (
      paragraphIndex >= parsed.pages[i].startIdx &&
      paragraphIndex < parsed.pages[i].endIdx
    ) {
      return i + 1;
    }
  }
  return 1;
}

export function locateElmaliliAyah(
  parsed: ParsedElmaliliSurah,
  ayahNumber: number,
  yazirMealText?: string
): { page: number; matchedParagraphId: string | null } {
  const { paragraphs } = parsed;
  if (paragraphs.length === 0) {
    return { page: 1, matchedParagraphId: null };
  }

  const surahMeta = SURAH_BY_NUMBER.get(parsed.surahNumber);
  const totalAyahs = surahMeta?.ayahCount ?? 1;
  const expectedRatio = totalAyahs > 1 ? (ayahNumber - 1) / (totalAyahs - 1) : 0;
  const mealTokens = yazirMealText ? extractSignificantTokens(yazirMealText) : [];

  // 1. Direct leading-ayah anchor matches (e.g., "255- ..." or "1-2-3- ...")
  let bestIdx = -1;
  let bestScore = -1;

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    if (
      p.leadingAyahStart !== undefined &&
      p.leadingAyahEnd !== undefined &&
      ayahNumber >= p.leadingAyahStart &&
      ayahNumber <= p.leadingAyahEnd
    ) {
      const overlap = tokenOverlapScore(p.folded, mealTokens);
      const posRatio = i / Math.max(1, paragraphs.length - 1);
      const proximityBonus = 1 - Math.abs(posRatio - expectedRatio);
      const exactBonus = p.leadingAyahStart === ayahNumber ? 0.25 : 0;
      const score = overlap * 3 + proximityBonus + exactBonus;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
  }

  if (bestIdx !== -1) {
    return {
      page: findPageIndexForParagraph(parsed, bestIdx),
      matchedParagraphId: paragraphs[bestIdx].id,
    };
  }

  // 2. Fallback: high lexical overlap with Elmalılı's own meal text for that ayah
  if (mealTokens.length >= 2) {
    let bestTextIdx = -1;
    let bestOverlap = 0;
    for (let i = 0; i < paragraphs.length; i++) {
      const overlap = tokenOverlapScore(paragraphs[i].folded, mealTokens);
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        bestTextIdx = i;
      }
    }
    if (bestTextIdx !== -1 && bestOverlap >= 0.45) {
      return {
        page: findPageIndexForParagraph(parsed, bestTextIdx),
        matchedParagraphId: paragraphs[bestTextIdx].id,
      };
    }
  }

  // 3. Nearest preceding ayah lead
  let nearestIdx = -1;
  let nearestAyah = -1;
  for (let i = 0; i < paragraphs.length; i++) {
    const start = paragraphs[i].leadingAyahStart;
    if (start !== undefined && start < ayahNumber && start >= nearestAyah) {
      nearestAyah = start;
      nearestIdx = i;
    }
  }
  if (nearestIdx !== -1) {
    return {
      page: findPageIndexForParagraph(parsed, nearestIdx),
      matchedParagraphId: paragraphs[nearestIdx].id,
    };
  }

  // 4. Proportional page fallback
  const estPage = Math.max(
    1,
    Math.min(parsed.pages.length, Math.round(expectedRatio * (parsed.pages.length - 1)) + 1)
  );
  return { page: estPage, matchedParagraphId: null };
}

export function buildElmaliliPageResponse(
  parsed: ParsedElmaliliSurah,
  requestedPage: number,
  options?: {
    requestedAyah?: number | null;
    matchedParagraphId?: string | null;
    referenceVerse?: ElmaliliTafsirPage['referenceVerse'];
  }
): ElmaliliTafsirPage {
  const surahMeta = SURAH_BY_NUMBER.get(parsed.surahNumber);
  const totalPages = Math.max(1, parsed.pages.length);
  const safePage = Math.max(1, Math.min(totalPages, Math.floor(requestedPage) || 1));
  const sliceRange = parsed.pages[safePage - 1] ?? { startIdx: 0, endIdx: 0 };

  const paragraphs: ElmaliliParagraph[] = parsed.paragraphs
    .slice(sliceRange.startIdx, sliceRange.endIdx)
    .map(({ id, text, kind, ayahNumber }) => ({
      id,
      text,
      kind,
      ayahNumber,
    }));

  return {
    surahNumber: parsed.surahNumber,
    surahName: surahMeta ? `${surahMeta.turkishName} Suresi` : `Sure ${parsed.surahNumber}`,
    arabicSurahName: surahMeta?.arabicName ?? '',
    surahMeaning: surahMeta?.meaning ?? '',
    revelationType: surahMeta?.revelationType ?? 'Mekki',
    ayahCount: surahMeta?.ayahCount ?? 1,
    page: safePage,
    totalPages,
    totalParagraphs: parsed.paragraphs.length,
    requestedAyah: options?.requestedAyah ?? null,
    matchedParagraphId: options?.matchedParagraphId ?? null,
    referenceVerse: options?.referenceVerse,
    paragraphs,
    sourceUrl: parsed.sourceUrl,
  };
}
