import { ChevronRight, Home } from 'lucide-react';

export interface BreadcrumbItem {
  id: string;
  label: string;
  onClick?: () => void;
}

interface BreadcrumbBarProps {
  items: BreadcrumbItem[];
}

export function BreadcrumbBar({ items }: BreadcrumbBarProps) {
  if (items.length === 0) return null;

  return (
    <div className="bg-[#F4F1EA]/85 border-b border-[#E4DFD3]">
      <nav
        aria-label="Sayfa yolu"
        className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-10 flex items-center"
      >
        <ol className="flex items-center gap-1.5 text-xs text-[#7A7368] min-w-0 overflow-x-auto tabular-nums">
          {items.map((item, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === items.length - 1;

            return (
              <li
                key={item.id}
                className="flex items-center gap-1.5 min-w-0 shrink-0 last:shrink"
              >
                {idx > 0 && (
                  <ChevronRight
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[#B5AEA1] shrink-0"
                  />
                )}

                {isLast || !item.onClick ? (
                  <span
                    aria-current={isLast ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 truncate ${
                      isLast ? 'font-medium text-[#1B1917]' : 'text-[#7A7368]'
                    }`}
                  >
                    {isFirst && <Home aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate">{item.label}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={item.onClick}
                    className="inline-flex items-center gap-1.5 text-[#57524A] hover:text-[#164E3B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164E3B] rounded"
                  >
                    {isFirst && <Home aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />}
                    <span>{item.label}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}
