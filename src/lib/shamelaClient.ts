import {
  IBN_KATHIR_BOOK_ID,
  IBN_KATHIR_BY_SURAH,
  IBN_KATHIR_MAX_PAGE,
  findSurahNumberForShamelaPage,
} from '../data/ibnKathirIndex.ts';
import { SURAH_BY_NUMBER } from '../data/surahs.ts';
import type {
  EditionId,
  ShamelaTafsirPage,
  TafsirParagraph,
  TafsirTextRun,
} from '../types.ts';

// https://shamela-proxy.yamanmehmet74.workers.dev:
const WORKER_URL = 'https://shamela-proxy.KULLANICI_ADINIZ.workers.dev';

const PAGE_CACHE = new Map<number, ShamelaTafsirPage>();

async function fetchShamelaHtml(pageId: number, signal?: AbortSignal): Promise<string> {
  // 1. Öncelik: Kendi Cloudflare Worker vekiliniz
  if (WORKER_URL && !WORKER_URL.includes('KULLANICI_ADINIZ')) {
    const res = await fetch(`${WORKER_URL}?page=${pageId}`, { signal });
    if (!res.ok) {
      throw new Error(`Şamile vekil sunucusu hata döndürdü (${res.status}).`);
    }
    const html = await res.text();
    if (html && html.length > 300) {
      return html;
    }
  }

  // 2. Yedek: Genel vekiller
  const targetUrl = `https://shamela.ws/book/${IBN_KATHIR_BOOK_ID}/${pageId}`;
  const encoded = encodeURIComponent(targetUrl);

  for (const proxyUrl of [
    `https://api.codetabs.com/v1/proxy?quest=${encoded}`,
    `https://api.allorigins.win/raw?url=${encoded}`,
  ]) {
    try {
      const res = await fetch(proxyUrl, { signal });
      if (!res.ok) continue;
      const html = await res.text();
      if (html && html.length > 500 && (html.includes('nass') || html.includes('shamela'))) {
        return html;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
    }
  }

  throw new Error(
    'Şamile (shamela.ws) sayfasına erişilemedi. Cloudflare Worker adresinizi shamelaClient.ts içine ekleyin.'
  );
}

function classifyElement(el: Element): TafsirTextRun['kind'] {
  const cls = (el.getAttribute('class') || '').toLowerCase();
  const style = (el.getAttribute('style') || '').toLowerCase();
  const tag = el.tagName.toLowerCase();

  if (cls.includes('quran') || cls.includes('aya') || style.includes('#008000') || style.includes('green')) {
    return 'quran';
  }
  if (cls.includes('hadith') || style.includes('#800000') || style.includes('maroon')) {
    return 'hadith';
  }
  if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || cls.includes('title')) {
    return 'heading';
  }
  if (tag === 'sup' || cls.includes('footnote')) {
    return 'footnoteRef';
  }
  if (tag === 'b' || tag === 'strong') {
    return 'emphasis';
  }
  return 'text';
}

function extractRuns(node: Node, inheritedKind: TafsirTextRun['kind'] = 'text'): TafsirTextRun[] {
  const runs: TafsirTextRun[] = [];

  node.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      const raw = child.textContent ?? '';
      if (raw.trim()) {
        runs.push({ text: raw, kind: inheritedKind });
      } else if (raw.includes(' ') && runs.length > 0) {
        runs.push({ text: ' ', kind: inheritedKind });
      }
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as Element;
      const tag = el.tagName.toLowerCase();
      if (tag === 'br') {
        runs.push({ text: '\n', kind: inheritedKind });
        return;
      }
      if (tag === 'script' || tag === 'style') return;

      const nextKind = classifyElement(el);
      const effectiveKind = nextKind !== 'text' ? nextKind : inheritedKind;
      runs.push(...extractRuns(el, effectiveKind));
    }
  });

  return runs;
}

function parseShamelaPageHtml(html: string, pageId: number): ShamelaTafsirPage {
  const doc = new DOMParser().parseFromString(html, 'text/html');

  const contentContainer =
    doc.querySelector('.nass') ||
    doc.querySelector('#book-content') ||
    doc.querySelector('.book-content') ||
    doc.body;

  const footnotes: string[] = [];
  contentContainer.querySelectorAll('.hamesh, .footnote, .footnotes').forEach((fnEl) => {
    const lines = (fnEl.textContent || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    footnotes.push(...lines);
    fnEl.remove();
  });

  let volume = '';
  let printedPage = String(pageId);
  const metaText = doc.body.textContent || '';
  const pageMatch = metaText.match(/الجزء\s*[:：]?\s*(\d+)\s*[-–/]\s*الصفحة\s*[:：]?\s*(\d+)/);
  if (pageMatch) {
    volume = pageMatch[1];
    printedPage = pageMatch[2];
  }

  const paragraphs: TafsirParagraph[] = [];
  const blockNodes = contentContainer.querySelectorAll('p, div, h1, h2, h3, h4');

  if (blockNodes.length > 0) {
    blockNodes.forEach((block, idx) => {
      if (block.querySelector('p, div')) return;
      const runs = extractRuns(block);
      const fullText = runs.map((r) => r.text).join('').trim();
      if (fullText.length > 0) {
        paragraphs.push({
          id: `p-${pageId}-${idx}`,
          runs,
        });
      }
    });
  }

  if (paragraphs.length === 0) {
    const fallbackRuns = extractRuns(contentContainer);
    const fullText = fallbackRuns.map((r) => r.text).join('').trim();
    if (fullText) {
      paragraphs.push({ id: `p-${pageId}-0`, runs: fallbackRuns });
    }
  }

  const surahNumber = findSurahNumberForShamelaPage(pageId);
  const range = surahNumber !== null ? IBN_KATHIR_BY_SURAH.get(surahNumber) : undefined;
  const surahMeta = surahNumber && surahNumber >= 1 ? SURAH_BY_NUMBER.get(surahNumber) : undefined;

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
        : range?.arabicHeading ?? 'İbn Kesîr Tefsiri',
    arabicSurahName: surahMeta?.arabicName ?? range?.arabicHeading ?? null,
    surahStartPage: range?.startPage ?? null,
    surahEndPage: range?.endPage ?? null,
    requestedAyah: null,
    paragraphs,
    footnotes,
    sourceUrl: `https://shamela.ws/book/${IBN_KATHIR_BOOK_ID}/${pageId}`,
  };
}

async function fetchReferenceVerse(
  surahNumber: number,
  ayahNumber: number,
  edition: EditionId,
  signal?: AbortSignal
) {
  try {
    const surahMeta = SURAH_BY_NUMBER.get(surahNumber);
    const res = await fetch(
      `https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumber}/editions/quran-uthmani,${edition}`,
      { signal }
    );
    if (!res.ok) return undefined;
    const json = await res.json();
    const items = Array.isArray(json?.data) ? json.data : [];
    const arItem = items.find((i: { edition?: { identifier?: string } }) => i.edition?.identifier === 'quran-uthmani');
    const trItem = items.find((i: { edition?: { identifier?: string } }) => i.edition?.identifier === edition);

    if (!arItem || !trItem) return undefined;
    return {
      surahNumber,
      ayahNumber,
      turkishSurahName: surahMeta?.turkishName ?? `${surahNumber}. Sure`,
      arabicText: arItem.text ?? '',
      translationText: trItem.text ?? '',
    };
  } catch {
    return undefined;
  }
}

export async function fetchIbnKathirPageById(
  pageId: number,
  signal?: AbortSignal
): Promise<ShamelaTafsirPage> {
  const clamped = Math.max(1, Math.min(IBN_KATHIR_MAX_PAGE, pageId));
  const cached = PAGE_CACHE.get(clamped);
  if (cached) return { ...cached, requestedAyah: null, referenceVerse: undefined };

  const html = await fetchShamelaHtml(clamped, signal);
  const parsed = parseShamelaPageHtml(html, clamped);
  PAGE_CACHE.set(clamped, parsed);
  return parsed;
}

export async function fetchIbnKathirBySurah(
  surahNumber: number,
  signal?: AbortSignal
): Promise<ShamelaTafsirPage> {
  const range = IBN_KATHIR_BY_SURAH.get(surahNumber);
  const startPage = range ? range.startPage : 151;
  return fetchIbnKathirPageById(startPage, signal);
}

export async function fetchIbnKathirByAyah(
  surahNumber: number,
  ayahNumber: number,
  edition: EditionId,
  signal?: AbortSignal
): Promise<ShamelaTafsirPage> {
  const range = IBN_KATHIR_BY_SURAH.get(surahNumber);
  const surahMeta = SURAH_BY_NUMBER.get(surahNumber);

  let targetPage = range ? range.startPage : 151;
  if (range && surahMeta && surahMeta.ayahCount > 1) {
    const span = Math.max(0, range.endPage - range.startPage);
    const ratio = (ayahNumber - 1) / surahMeta.ayahCount;
    targetPage = Math.min(range.endPage, range.startPage + Math.floor(span * ratio));
  }

  const [pageData, referenceVerse] = await Promise.all([
    fetchIbnKathirPageById(targetPage, signal),
    fetchReferenceVerse(surahNumber, ayahNumber, edition, signal),
  ]);

  return {
    ...pageData,
    requestedAyah: ayahNumber,
    referenceVerse,
  };
}
