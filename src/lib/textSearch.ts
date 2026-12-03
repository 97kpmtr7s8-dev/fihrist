import type { MatchMode } from '../types.ts';

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

export function isArabicQuery(input: string): boolean {
  return ARABIC_CHAR_REGEX.test(input);
}

/**
 * Normalizes Turkish text to lowercase while handling İ/i, I/ı, circumflexes,
 * and standardizing apostrophes.
 */
export function normalizeTurkish(input: string): string {
  return input
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase()
    .replace(/[âä]/g, 'a')
    .replace(/[îï]/g, 'i')
    .replace(/[û]/g, 'u')
    .replace(/[’'`‘]/g, "'");
}

/**
 * Diacritic-insensitive folding for forgiving Turkish matching
 * (e.g., typing "sabir" matches "sabır", "sukur" matches "şükür").
 */
export function foldTurkish(input: string): string {
  return normalizeTurkish(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ç/g, 'c')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/['’`‘]/g, '');
}

/**
 * Folds academic transliteration characters (e.g. ḥ, ṣ, ṭ, ḍ, ẓ, ẕ, ḳ, â, î, û)
 * and strips hyphens/glottal marks so everyday Latin queries like "bismillah"
 * match "bismi-llâhi" and "rahman" matches "rraḥmâni".
 */
export function foldTranslit(input: string): string {
  return foldTurkish(input)
    .replace(/[-‐‑‒–—`‘’'ʿʾ]/g, '')
    .replace(/[^a-z0-9\s]/g, '');
}

/**
 * Strips Quranic Arabic diacritics (tashkeel, Uthmani pause marks, superscript alef)
 * and normalizes Uthmani orthography (e.g., صَلَوٰة -> صلاه, زَكَوٰة -> زكاه,
 * حَيَوٰة -> حياه, ءَامَنُوا -> امنوا) for accurate harekesiz Arabic search.
 */
export function normalizeArabic(input: string): string {
  return input
    // Uthmani dagger-alef over waw (صَلَوٰة -> صلاة, زَكَوٰة -> زكاة, حَيَوٰة -> حياة)
    .replace(/و[\u064B-\u065F]*\u0670/g, 'ا')
    // Uthmani standalone hamza + fatha + alef (ءَامَنُوا -> امنوا)
    .replace(/ء[\u064B-\u065F]*ا/g, 'ا')
    // Strip tashkeel, dagger alef, Quranic annotation / waqf signs, tatweel, BOM
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\uFEFF]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');
}

/**
 * Removes trailing Quranic pause/waqf signs for clean sidebar display of Arabic forms.
 */
export function cleanArabicDisplayToken(token: string): string {
  return token.replace(/[\u06D6-\u06ED\uFEFF]/g, '').trim();
}

export interface TextSegment {
  text: string;
  matched: boolean;
}

function isTurkishWordChar(ch: string): boolean {
  return /[a-zA-ZçÇğĞıİöÖşŞüÜâÂîÎûÛ’']/.test(ch);
}

/**
 * Builds segments from sorted, possibly overlapping [start, end] ranges.
 */
function buildSegmentsFromRanges(text: string, ranges: Array<[number, number]>): TextSegment[] {
  if (ranges.length === 0) {
    return [{ text, matched: false }];
  }
  const merged: Array<[number, number]> = [];
  for (const [start, end] of ranges) {
    if (end <= start) continue;
    const prev = merged[merged.length - 1];
    if (prev && start <= prev[1]) {
      prev[1] = Math.max(prev[1], end);
    } else {
      merged.push([start, end]);
    }
  }

  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), matched: false });
    }
    segments.push({ text: text.slice(start, end), matched: true });
    cursor = end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), matched: false });
  }
  return segments;
}

/**
 * Finds all matching character spans in Turkish text and returns highlight segments.
 * Supports single-word exact & stem/substring matching plus multi-word phrase matching.
 */
export function highlightTurkishText(
  text: string,
  rawQuery: string,
  mode: MatchMode
): { segments: TextSegment[]; matchCount: number; matchedForms: string[] } {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return { segments: [{ text, matched: false }], matchCount: 0, matchedForms: [] };
  }

  const foldedQuery = foldTurkish(trimmed).replace(/\s+/g, ' ').trim();
  if (!foldedQuery) {
    return { segments: [{ text, matched: false }], matchCount: 0, matchedForms: [] };
  }

  const isMultiWord = foldedQuery.includes(' ');
  const ranges: Array<[number, number]> = [];
  const matchedForms: string[] = [];

  if (isMultiWord) {
    const foldedChars: string[] = [];
    const origStartMap: number[] = [];
    const origEndMap: number[] = [];

    let lastWasSpace = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (/['’`‘]/.test(ch)) {
        continue;
      }
      if (/\s/.test(ch)) {
        if (!lastWasSpace) {
          foldedChars.push(' ');
          origStartMap.push(i);
          origEndMap.push(i + 1);
          lastWasSpace = true;
        }
        continue;
      }
      lastWasSpace = false;
      const f = foldTurkish(ch);
      for (let k = 0; k < f.length; k++) {
        foldedChars.push(f[k]);
        origStartMap.push(i);
        origEndMap.push(i + 1);
      }
    }

    const foldedFull = foldedChars.join('');
    let searchFrom = 0;
    while (searchFrom < foldedFull.length) {
      const idx = foldedFull.indexOf(foldedQuery, searchFrom);
      if (idx === -1) break;
      const startOrig = origStartMap[idx];
      const endOrig = origEndMap[idx + foldedQuery.length - 1];
      ranges.push([startOrig, endOrig]);
      matchedForms.push(text.slice(startOrig, endOrig).trim());
      searchFrom = idx + foldedQuery.length;
    }
  } else {
    const wordRegex = /[a-zA-ZçÇğĞıİöÖşŞüÜâÂîÎûÛ]+(?:['’][a-zA-ZçÇğĞıİöÖşŞüÜâÂîÎûÛ]+)*/g;
    let match: RegExpExecArray | null;

    // Turkish vowel-drop & consonant-softening stems:
    // e.g. sabır -> sabr (sabredenler), şükür -> şükr (şükredenler), kalp -> kalb (kalbi)
    const extraStems: string[] = [];
    if (mode === 'stem' && foldedQuery.length >= 4) {
      const lastTwo = foldedQuery.slice(-2);
      if (/^[iu][rlnmz]$/.test(lastTwo)) {
        extraStems.push(foldedQuery.slice(0, -2) + foldedQuery.slice(-1));
      }
      if (foldedQuery.endsWith('p')) {
        extraStems.push(foldedQuery.slice(0, -1) + 'b');
      } else if (foldedQuery.endsWith('t')) {
        extraStems.push(foldedQuery.slice(0, -1) + 'd');
      } else if (foldedQuery.endsWith('k')) {
        extraStems.push(foldedQuery.slice(0, -1) + 'g');
      }
    }

    while ((match = wordRegex.exec(text)) !== null) {
      const token = match[0];
      const tokenFolded = foldTurkish(token);
      const tokenBaseBeforeApostrophe = foldTurkish(token.split(/['’]/)[0]);

      let isMatch = false;
      if (mode === 'exact') {
        isMatch = tokenFolded === foldedQuery || tokenBaseBeforeApostrophe === foldedQuery;
      } else {
        if (tokenFolded.includes(foldedQuery)) {
          isMatch = true;
        } else if (extraStems.length > 0) {
          for (const stem of extraStems) {
            if (stem.length >= 3 && tokenFolded.startsWith(stem)) {
              isMatch = true;
              break;
            }
          }
        }
      }

      if (isMatch) {
        ranges.push([match.index, match.index + token.length]);
        matchedForms.push(normalizeTurkish(token).replace(/^'+|'+$/g, ''));
      }
    }
  }

  return {
    segments: buildSegmentsFromRanges(text, ranges),
    matchCount: ranges.length,
    matchedForms,
  };
}

/**
 * Matches and highlights academic Quranic transliteration (Okunuş) text.
 * Handles dot-below diacritics (ḥ, ṣ, ṭ, ḍ, ẓ, ḳ), circumflexes (â, î, û),
 * hyphens (bismi-llâhi), and glottal backticks (`âlemîn).
 */
export function highlightTranslitText(
  text: string,
  rawQuery: string,
  mode: MatchMode
): { segments: TextSegment[]; matchCount: number; matchedForms: string[] } {
  const foldedQuery = foldTranslit(rawQuery).replace(/\s+/g, ' ').trim();
  if (!foldedQuery) {
    return { segments: [{ text, matched: false }], matchCount: 0, matchedForms: [] };
  }

  // Map folded characters (ignoring hyphens/apostrophes/punctuation) back to original text indices
  const foldedChars: string[] = [];
  const origStartMap: number[] = [];
  const origEndMap: number[] = [];

  let lastWasSpace = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      if (!lastWasSpace && foldedChars.length > 0) {
        foldedChars.push(' ');
        origStartMap.push(i);
        origEndMap.push(i + 1);
        lastWasSpace = true;
      }
      continue;
    }
    const f = foldTranslit(ch);
    if (!f) continue;
    lastWasSpace = false;
    for (let k = 0; k < f.length; k++) {
      foldedChars.push(f[k]);
      origStartMap.push(i);
      origEndMap.push(i + 1);
    }
  }

  const foldedFull = foldedChars.join('');
  const ranges: Array<[number, number]> = [];
  const matchedForms: string[] = [];

  let searchFrom = 0;
  while (searchFrom < foldedFull.length) {
    const idx = foldedFull.indexOf(foldedQuery, searchFrom);
    if (idx === -1) break;

    const endIdx = idx + foldedQuery.length;
    if (mode === 'exact') {
      const charBefore = idx > 0 ? foldedFull[idx - 1] : ' ';
      const charAfter = endIdx < foldedFull.length ? foldedFull[endIdx] : ' ';
      if (charBefore !== ' ' || charAfter !== ' ') {
        searchFrom = idx + 1;
        continue;
      }
    }

    const startOrig = origStartMap[idx];
    const endOrig = origEndMap[endIdx - 1];
    ranges.push([startOrig, endOrig]);
    matchedForms.push(text.slice(startOrig, endOrig).replace(/^[.,;:!?]+|[.,;:!?]+$/g, '').trim());
    searchFrom = endIdx;
  }

  return {
    segments: buildSegmentsFromRanges(text, ranges),
    matchCount: ranges.length,
    matchedForms,
  };
}

/**
 * Matches and highlights Arabic text while ignoring Uthmani diacritics/tashkeel
 * and normalizing Uthmani orthography (e.g. صَلَوٰة -> صلاة).
 */
export function highlightArabicText(
  text: string,
  rawQuery: string,
  mode: MatchMode
): { segments: TextSegment[]; matchCount: number; matchedForms: string[] } {
  const normQuery = normalizeArabic(rawQuery).trim().replace(/\s+/g, ' ');
  if (!normQuery) {
    return { segments: [{ text, matched: false }], matchCount: 0, matchedForms: [] };
  }

  if (normQuery.includes(' ')) {
    // Phrase match across Arabic tokens while preserving exact Uthmani slicing
    const words: Array<{ raw: string; norm: string; start: number; end: number }> = [];
    const tokenRegex = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = tokenRegex.exec(text)) !== null) {
      const norm = normalizeArabic(m[0]).trim();
      if (norm) {
        words.push({
          raw: m[0],
          norm,
          start: m.index,
          end: m.index + m[0].length,
        });
      }
    }

    const joined = words.map((w) => w.norm).join(' ');
    const charToWordStart: number[] = [];
    const charToWordEnd: number[] = [];
    for (let w = 0; w < words.length; w++) {
      for (let k = 0; k < words[w].norm.length; k++) {
        charToWordStart.push(words[w].start);
        charToWordEnd.push(words[w].end);
      }
      if (w < words.length - 1) {
        charToWordStart.push(words[w].end);
        charToWordEnd.push(words[w + 1].start);
      }
    }

    const ranges: Array<[number, number]> = [];
    const matchedForms: string[] = [];
    let from = 0;
    while (from < joined.length) {
      const idx = joined.indexOf(normQuery, from);
      if (idx === -1) break;
      const startOrig = charToWordStart[idx];
      const endOrig = charToWordEnd[idx + normQuery.length - 1];
      ranges.push([startOrig, endOrig]);
      matchedForms.push(cleanArabicDisplayToken(text.slice(startOrig, endOrig)));
      from = idx + normQuery.length;
    }

    return {
      segments: buildSegmentsFromRanges(text, ranges),
      matchCount: ranges.length,
      matchedForms,
    };
  }

  const tokens = text.split(/(\s+)/);
  const segments: TextSegment[] = [];
  const matchedForms: string[] = [];
  let matchCount = 0;

  for (const part of tokens) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      segments.push({ text: part, matched: false });
      continue;
    }
    const normPart = normalizeArabic(part).trim();
    if (!normPart) {
      segments.push({ text: part, matched: false });
      continue;
    }

    const matched =
      mode === 'exact'
        ? normPart === normQuery ||
          normPart === `ال${normQuery}` ||
          normPart === `و${normQuery}` ||
          normPart === `وال${normQuery}` ||
          normPart === `ب${normQuery}` ||
          normPart === `بال${normQuery}`
        : normPart.includes(normQuery);

    if (matched) {
      matchCount++;
      const cleanForm = cleanArabicDisplayToken(part);
      if (cleanForm) matchedForms.push(cleanForm);
      segments.push({ text: part, matched: true });
    } else {
      segments.push({ text: part, matched: false });
    }
  }

  return { segments, matchCount, matchedForms };
}

export function isWordBoundaryChar(ch: string): boolean {
  return !isTurkishWordChar(ch);
}

const TURKISH_STOP_WORDS = new Set([
  've', 'bir', 'bu', 'de', 'da', 'ile', 'icin', 'o', 'ki', 'ne', 'olarak', 'olan',
  'daha', 'en', 'gibi', 'kadar', 'ise', 'ama', 'fakat', 'ancak', 'veya', 'ya',
  'hem', 'mi', 'mi', 'mu', 'her', 'hic', 'cok', 'az', 'sey', 'diye', 'degil',
  'var', 'yok', 'onlar', 'onlara', 'onlari', 'onlarin', 'onlardan', 'onlarda',
  'siz', 'size', 'sizi', 'sizin', 'sizden', 'sizde', 'biz', 'bize', 'bizi',
  'bizim', 'bizden', 'ben', 'bana', 'beni', 'benim', 'benden', 'sen', 'sana',
  'seni', 'senin', 'senden', 'ona', 'onu', 'onun', 'ondan', 'onda', 'bunu',
  'buna', 'bunun', 'bundan', 'bunlar', 'bunlari', 'bunlara', 'bunlarin',
  'suphesiz', 'gercekten', 'muhakkak', 'ey', 'artik', 'sonra', 'once', 'uzere',
  'gore', 'karsi', 'icinde', 'icine', 'uzerine', 'uzerinde', 'yaninda', 'kendi',
  'kendileri', 'kendilerine', 'kendilerini', 'kendisi', 'kendisine', 'kendisini',
  'butun', 'tum', 'bazi', 'kim', 'kimi', 'kime', 'kimin', 'kimse', 'nasil',
  'nicin', 'neden', 'nereye', 'nerede', 'iste', 'oyle', 'boyle', 'soyle',
  'cunku', 'eger', 'sayet', 'yine', 'tekrar', 'bile', 'sadece', 'yalniz',
  'yalnizca', 'oysa', 'halbuki', 'hatta', 'zira', 'dedi', 'dediler', 'der',
  'derler', 'olur', 'oldu', 'olurlar', 'olmustur', 'olsun', 'olun', 'et',
  'eder', 'etti', 'ettiler', 'ederler', 'edip', 'idi', 'imis', 'iken', 'diger',
  'baska', 'ayni', 'boylece', 'oyleyse', 'oradan', 'burada', 'orada', 'aralarinda',
  'arasinda', 'olanlar', 'olanlari', 'olanlara', 'olanlarin', 'sizi', 'sana',
  'onunla', 'bununla', 'kendinden', 'icinden', 'hakikaten', 'elbette', 'asla',
  'kesinlikle', 'mutlaka', 'hangi', 'hangisi', 'kac', 'pek', 'tam', 'biri',
  'birini', 'birine', 'birinin', 'birisi', 'kimisi', 'hepsi', 'hep', 'yoksa',
  'yahut', 've', 'ile', 'de', 'da', 'ki', 'su', 'suna', 'sunu', 'sunlar',
]);

const ARABIC_STOP_WORDS = new Set(
  [
    'في', 'من', 'على', 'الى', 'عن', 'ما', 'لا', 'ان', 'هو', 'هم', 'هي', 'كان',
    'كانوا', 'قال', 'قالوا', 'الذي', 'الذين', 'التي', 'ولا', 'وما', 'الا', 'انما',
    'لم', 'لن', 'قد', 'ثم', 'او', 'بل', 'حتى', 'اذا', 'اذ', 'كل', 'له', 'لهم',
    'لها', 'لنا', 'لكم', 'لك', 'به', 'بها', 'بهم', 'بكم', 'بنا', 'فيها', 'فيه',
    'فيهم', 'منهم', 'منها', 'منه', 'منكم', 'منا', 'عليهم', 'عليه', 'عليها', 'عليكم',
    'اليكم', 'اليهم', 'اليه', 'اليها', 'ذلك', 'تلك', 'هذا', 'هذه', 'هؤلاء', 'اولئك',
    'وهو', 'وهم', 'فان', 'ولقد', 'ولكن', 'انه', 'انهم', 'انها', 'انا', 'انتم', 'نحن',
    'انت', 'يا', 'ايها', 'الا', 'ولم', 'فلا', 'ومن', 'وفي', 'وعلى', 'وما', 'وان',
    'كما', 'مما', 'عما', 'بما', 'فيما', 'لما', 'كيف', 'اين', 'متى', 'هل', 'ام',
    'لو', 'لولا', 'كي', 'لكي', 'غير', 'دون', 'بعد', 'قبل', 'عند', 'بين', 'فوق',
    'تحت', 'مع', 'نحو', 'بعض', 'اي', 'شيء', 'قل', 'فانهم', 'فانه', 'وانهم', 'وانه',
    'كان', 'يكون', 'تكون', 'كنت', 'كنتم', 'كانت', 'ليس', 'ليست', 'ليسوا', 'وليس',
  ].map((w) => normalizeArabic(w))
);

/**
 * Computes the top N most frequently occurring meaningful words across a list of verses.
 * Respects Arabic vs Turkish scope and filters out grammatical stop words.
 */
export function extractTopWords(
  verses: Array<{ translationText: string; arabicText: string }>,
  scope: 'tr' | 'ar' | 'translit',
  rawQuery: string,
  limit = 5
): Array<{ word: string; count: number; ayahCount: number; isQueryMatch: boolean }> {
  const stats = new Map<
    string,
    { count: number; ayahCount: number; forms: Map<string, number> }
  >();

  if (scope === 'ar') {
    const normQuery = normalizeArabic(rawQuery).trim();

    for (const verse of verses) {
      const seenInAyah = new Set<string>();
      const tokens = verse.arabicText.split(/\s+/);
      for (const rawToken of tokens) {
        const cleaned = cleanArabicDisplayToken(rawToken);
        if (!cleaned) continue;
        const key = normalizeArabic(cleaned).trim();
        if (!key || key.length < 2 || ARABIC_STOP_WORDS.has(key)) continue;

        let entry = stats.get(key);
        if (!entry) {
          entry = { count: 0, ayahCount: 0, forms: new Map() };
          stats.set(key, entry);
        }
        entry.count += 1;
        if (!seenInAyah.has(key)) {
          seenInAyah.add(key);
          entry.ayahCount += 1;
        }
        entry.forms.set(cleaned, (entry.forms.get(cleaned) ?? 0) + 1);
      }
    }

    return Array.from(stats.entries())
      .sort((a, b) => b[1].count - a[1].count || b[1].ayahCount - a[1].ayahCount)
      .slice(0, limit)
      .map(([key, info]) => {
        let bestForm = key;
        let bestCount = -1;
        for (const [form, cnt] of info.forms.entries()) {
          if (cnt > bestCount) {
            bestCount = cnt;
            bestForm = form;
          }
        }
        return {
          word: bestForm,
          count: info.count,
          ayahCount: info.ayahCount,
          isQueryMatch: Boolean(normQuery && (key === normQuery || key.includes(normQuery))),
        };
      });
  }

  const foldedQuery = foldTurkish(rawQuery).trim();
  const wordRegex = /[a-zA-ZçÇğĞıİöÖşŞüÜâÂîÎûÛ]+(?:['’][a-zA-ZçÇğĞıİöÖşŞüÜâÂîÎûÛ]+)*/g;

  for (const verse of verses) {
    const seenInAyah = new Set<string>();
    wordRegex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = wordRegex.exec(verse.translationText)) !== null) {
      const rawToken = match[0];
      // Group apostrophe-inflected proper nouns cleanly (e.g., Allah'a, Allah'ın -> Allah)
      const baseDisplay = rawToken.includes("'") || rawToken.includes('’')
        ? rawToken.split(/['’]/)[0]
        : rawToken;
      if (baseDisplay.length < 3) continue;

      const key = foldTurkish(baseDisplay);
      if (!key || key.length < 3 || TURKISH_STOP_WORDS.has(key)) continue;

      // Preserve proper-noun capitalization (Allah, Rab, Kur'an, etc.), otherwise lowercase Turkish
      const normalizedDisplay =
        key === 'allah'
          ? 'Allah'
          : key === 'kuran'
          ? 'Kur’an'
          : normalizeTurkish(baseDisplay);

      let entry = stats.get(key);
      if (!entry) {
        entry = { count: 0, ayahCount: 0, forms: new Map() };
        stats.set(key, entry);
      }
      entry.count += 1;
      if (!seenInAyah.has(key)) {
        seenInAyah.add(key);
        entry.ayahCount += 1;
      }
      entry.forms.set(normalizedDisplay, (entry.forms.get(normalizedDisplay) ?? 0) + 1);
    }
  }

  return Array.from(stats.entries())
    .sort((a, b) => b[1].count - a[1].count || b[1].ayahCount - a[1].ayahCount)
    .slice(0, limit)
    .map(([key, info]) => {
      let bestForm = key;
      let bestCount = -1;
      for (const [form, cnt] of info.forms.entries()) {
        if (cnt > bestCount) {
          bestCount = cnt;
          bestForm = form;
        }
      }
      const isQueryMatch = Boolean(
        foldedQuery &&
          foldedQuery.length >= 2 &&
          (key === foldedQuery || key.includes(foldedQuery) || foldedQuery.includes(key))
      );
      return {
        word: bestForm,
        count: info.count,
        ayahCount: info.ayahCount,
        isQueryMatch,
      };
    });
}

