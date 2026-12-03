import { ElmaliliView } from './ElmaliliView.tsx';
import type { ElmaliliTarget } from './ElmaliliView.tsx';
import { IbnKathirView } from './IbnKathirView.tsx';
import type { TafsirTarget } from './IbnKathirView.tsx';
import type { EditionId, TafsirSource } from '../types.ts';

interface TafsirViewProps {
  source: TafsirSource;
  edition: EditionId;
  elmaliliTarget: ElmaliliTarget;
  ibnKathirTarget: TafsirTarget;
  onSelectSource: (next: TafsirSource) => void;
  onChangeElmaliliTarget: (next: ElmaliliTarget) => void;
  onChangeIbnKathirTarget: (next: TafsirTarget) => void;
}

export function TafsirView({
  source,
  edition,
  elmaliliTarget,
  ibnKathirTarget,
  onSelectSource,
  onChangeElmaliliTarget,
  onChangeIbnKathirTarget,
}: TafsirViewProps) {
  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 pb-12">
      {/* Unified Tafsir Source Switcher */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Tefsir kaynağı seçin"
          className="inline-flex items-center p-1 bg-[#EFECE4] rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={source === 'elmalili'}
            onClick={() => onSelectSource('elmalili')}
            className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              source === 'elmalili'
                ? 'bg-white text-[#1B1917] shadow-xs'
                : 'text-[#57524A] hover:text-[#1B1917]'
            }`}
          >
            Elmalılı Hamdi Yazır (Türkçe)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={source === 'ibn-kathir'}
            onClick={() => onSelectSource('ibn-kathir')}
            className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              source === 'ibn-kathir'
                ? 'bg-white text-[#1B1917] shadow-xs'
                : 'text-[#57524A] hover:text-[#1B1917]'
            }`}
          >
            İbn Kesîr (Arapça)
          </button>
        </div>

        <p className="text-xs text-[#7A7368]">
          {source === 'elmalili'
            ? 'Hak Dîni Kur’an Dili · Türkçe tam metin'
            : 'Tefsîru’l-Kur’âni’l-Azîm · shamela.ws Arapça metin'}
        </p>
      </div>

      {source === 'elmalili' ? (
        <ElmaliliView
          target={elmaliliTarget}
          edition={edition}
          onChangeTarget={onChangeElmaliliTarget}
        />
      ) : (
        <IbnKathirView
          embedded
          target={ibnKathirTarget}
          edition={edition}
          onChangeTarget={onChangeIbnKathirTarget}
        />
      )}
    </div>
  );
}
