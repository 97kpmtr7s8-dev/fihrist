export type EditionId = 'tr.diyanet' | 'tr.vakfi' | 'tr.yazir' | 'tr.ates';

export type SearchScope = 'auto' | 'tr' | 'ar' | 'translit';

export type MatchMode = 'stem' | 'exact';

export type RevelationFilter = 'all' | 'Mekki' | 'Medeni';

export type SortOrder = 'mushaf' | 'surahFreq' | 'shortest';

export interface EditionMeta {
  id: EditionId;
  name: string;
  shortName: string;
  author: string;
}

export interface SurahMeta {
  number: number;
  turkishName: string;
  arabicName: string;
  meaning: string;
  ayahCount: number;
  revelationType: 'Mekki' | 'Medeni';
}

export interface JuzMeta {
  number: number;
  name: string;
  arabicTitle: string;
  startSurah: number;
  startAyah: number;
  endSurah: number;
  endAyah: number;
  startPage: number;
  endPage: number;
  ayahCount: number;
  surahCount: number;
}

export interface SearchVerseResult {
  globalNumber: number;
  surahNumber: number;
  ayahNumber: number;
  turkishSurahName: string;
  arabicSurahName: string;
  revelationType: 'Mekki' | 'Medeni';
  juz: number;
  page: number;
  arabicText: string;
  translationText: string;
  transliterationText: string;
  matchCount: number;
}

export interface SurahDistributionItem {
  surahNumber: number;
  turkishName: string;
  ayahCount: number;
  occurrenceCount: number;
}

export interface JuzDistributionItem {
  juz: number;
  ayahCount: number;
  occurrenceCount: number;
}

export interface MatchedFormItem {
  form: string;
  count: number;
}

export interface WordFrequencyItem {
  word: string;
  count: number;
  ayahCount: number;
  isQueryMatch: boolean;
}

export interface SearchResponse {
  query: string;
  edition: EditionId;
  detectedScope: 'tr' | 'ar' | 'translit';
  mode: MatchMode;
  revelation: RevelationFilter;
  surahFilter: number | null;
  juzFilter: number | null;
  sort: SortOrder;
  page: number;
  pageSize: number;
  totalAyahs: number;
  totalOccurrences: number;
  surahCount: number;
  mekkiCount: number;
  medeniCount: number;
  surahDistribution: SurahDistributionItem[];
  juzDistribution: JuzDistributionItem[];
  matchedForms: MatchedFormItem[];
  topWords: WordFrequencyItem[];
  results: SearchVerseResult[];
}

export interface CompareTranslationItem {
  edition: EditionId;
  name: string;
  text: string;
}

export interface CompareAyahResponse {
  globalNumber: number;
  surahNumber: number;
  ayahNumber: number;
  turkishSurahName: string;
  arabicSurahName: string;
  revelationType: 'Mekki' | 'Medeni';
  juz: number;
  page: number;
  arabicText: string;
  transliterationText: string;
  translations: CompareTranslationItem[];
}

export interface SurahAyahItem {
  globalNumber: number;
  ayahNumber: number;
  juz: number;
  page: number;
  arabicText: string;
  translationText: string;
  transliterationText: string;
}

export interface SurahDetailResponse {
  surah: SurahMeta;
  edition: EditionId;
  ayahs: SurahAyahItem[];
}

export interface SavedVerse {
  key: string;
  globalNumber: number;
  surahNumber: number;
  ayahNumber: number;
  turkishSurahName: string;
  arabicSurahName: string;
  revelationType: 'Mekki' | 'Medeni';
  juz: number;
  page: number;
  arabicText: string;
  translationText: string;
  transliterationText: string;
  edition: EditionId;
  savedAt: string;
}

export type TafsirRunKind =
  | 'text'
  | 'heading'
  | 'quran'
  | 'hadith'
  | 'emphasis'
  | 'footnoteRef';

export interface TafsirTextRun {
  text: string;
  kind: TafsirRunKind;
}

export interface TafsirParagraph {
  id: string;
  runs: TafsirTextRun[];
}

export interface ShamelaTafsirPage {
  bookId: number;
  pageId: number;
  maxPage: number;
  printedPage: string;
  volume: string;
  surahNumber: number | null;
  surahName: string | null;
  arabicSurahName: string | null;
  surahStartPage: number | null;
  surahEndPage: number | null;
  requestedAyah: number | null;
  referenceVerse?: {
    surahNumber: number;
    ayahNumber: number;
    turkishSurahName: string;
    arabicText: string;
    translationText: string;
  };
  paragraphs: TafsirParagraph[];
  footnotes: string[];
  sourceUrl: string;
}

export interface RecentQueryEntry {
  term: string;
  count: number;
  lastSearchedAt: number;
}

export interface CuratedDuaSeed {
  surahNumber: number;
  ayahNumber: number;
  title: string;
  category: string;
  context: string;
}

export interface HydratedDuaItem extends CuratedDuaSeed {
  key: string;
  globalNumber: number;
  turkishSurahName: string;
  arabicSurahName: string;
  revelationType: 'Mekki' | 'Medeni';
  juz: number;
  page: number;
  arabicText: string;
  translationText: string;
  transliterationText: string;
  edition: EditionId;
}

export interface BookmarkedDua {
  key: string;
  globalNumber: number;
  surahNumber: number;
  ayahNumber: number;
  turkishSurahName: string;
  arabicSurahName: string;
  revelationType: 'Mekki' | 'Medeni';
  juz: number;
  page: number;
  arabicText: string;
  translationText: string;
  transliterationText: string;
  edition: EditionId;
  title: string;
  category: string;
  note: string;
  addedAt: string;
}

export type TafsirSource = 'elmalili' | 'ibn-kathir';

export interface ElmaliliParagraph {
  id: string;
  text: string;
  kind: 'heading' | 'ayahLead' | 'body';
  ayahNumber?: number;
}

export interface ElmaliliTafsirPage {
  surahNumber: number;
  surahName: string;
  arabicSurahName: string;
  surahMeaning: string;
  revelationType: 'Mekki' | 'Medeni';
  ayahCount: number;
  page: number;
  totalPages: number;
  totalParagraphs: number;
  requestedAyah: number | null;
  matchedParagraphId: string | null;
  referenceVerse?: {
    surahNumber: number;
    ayahNumber: number;
    turkishSurahName: string;
    arabicText: string;
    translationText: string;
  };
  paragraphs: ElmaliliParagraph[];
  sourceUrl: string;
}




