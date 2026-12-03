export type ActiveTab = 'search' | 'surahs' | 'juzes' | 'duas' | 'tafsir' | 'concepts' | 'saved';

interface TopBarProps {
  activeTab: ActiveTab;
  savedCount: number;
  duasCount: number;
  onSelectTab: (tab: ActiveTab) => void;
  onRandomAyah: () => void;
  loadingRandom: boolean;
}

export function TopBar({
  activeTab,
  savedCount,
  duasCount,
  onSelectTab,
  onRandomAyah,
  loadingRandom,
}: TopBarProps) {
  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'search', label: 'Kelime Ara' },
    { id: 'surahs', label: 'Sureler' },
    { id: 'juzes', label: 'Cüzler' },
    { id: 'duas', label: duasCount > 0 ? `Dualar (${duasCount})` : 'Dualar' },
    { id: 'tafsir', label: 'Tefsir' },
    { id: 'concepts', label: 'Kavramlar' },
    { id: 'saved', label: savedCount > 0 ? `Kaydedilenler (${savedCount})` : 'Kaydedilenler' },
  ];

  return (
    <header className="sticky top-0 z-30 bg-[#F8F6F1]/95 backdrop-blur-sm border-b border-[#E4DFD3]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('search')}
          className="font-serif text-xl lg:text-2xl font-semibold tracking-tight text-[#1B1917] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164E3B] rounded"
        >
          Kur’an Fihristi
        </button>

        {/* Zone 2: Concise single-line text links */}
        <nav
          aria-label="Ana gezinme"
          className="hidden md:flex items-center gap-4 lg:gap-6 text-[13px] lg:text-sm font-medium text-[#57524A]"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164E3B] rounded ${
                  isActive
                    ? 'text-[#1B1917] font-semibold'
                    : 'text-[#57524A] hover:text-[#1B1917]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-[#164E3B]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onRandomAyah}
            disabled={loadingRandom}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#164E3B] hover:bg-[#113D2E] disabled:opacity-60 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#164E3B]"
          >
            {loadingRandom ? 'Getiriliyor…' : 'Rastgele Ayet'}
          </button>
        </div>
      </div>

      {/* Mobile navigation strip — compact single row kept well within mobile sticky height budget */}
      <nav
        aria-label="Mobil gezinme"
        className="md:hidden border-t border-[#EAE5DA] px-4 flex items-center justify-between gap-2 overflow-x-auto h-10"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`text-xs font-medium py-1.5 px-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                isActive
                  ? 'border-[#164E3B] text-[#1B1917] font-semibold'
                  : 'border-transparent text-[#57524A]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
