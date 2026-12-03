import {
  highlightArabicText,
  highlightTranslitText,
  highlightTurkishText,
} from '../lib/textSearch.ts';
import type { MatchMode } from '../types.ts';

interface HighlightedTextProps {
  text: string;
  query: string;
  mode: MatchMode;
  scope?: 'tr' | 'ar' | 'translit';
  active?: boolean;
}

export function HighlightedText({
  text,
  query,
  mode,
  scope = 'tr',
  active = true,
}: HighlightedTextProps) {
  if (!active || !query.trim()) {
    return <>{text}</>;
  }

  const { segments } =
    scope === 'ar'
      ? highlightArabicText(text, query, mode)
      : scope === 'translit'
      ? highlightTranslitText(text, query, mode)
      : highlightTurkishText(text, query, mode);

  return (
    <>
      {segments.map((segment, index) =>
        segment.matched ? (
          <mark
            key={index}
            className="bg-[#F3E2B3] text-[#1B1917] rounded-[3px] px-0.5 py-0 font-semibold"
          >
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        )
      )}
    </>
  );
}
