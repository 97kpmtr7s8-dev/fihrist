import { useState } from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { POPULAR_CONCEPTS } from '../data/surahs.ts';

interface ConceptsGalleryProps {
  onSelectWord: (word: string, scope?: 'tr' | 'ar') => void;
  standalone?: boolean;
}

const EDITORIAL_IMAGE_URL = '/src/assets/images/editorial_arch_light_1795511007008.jpg';

export function ConceptsGallery({
  onSelectWord,
  standalone = false,
}: ConceptsGalleryProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <section
      className={
        standalone
          ? 'max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12'
          : 'max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pb-16'
      }
    >
      {standalone ? (
        <div className="pb-6 border-b border-[#E4DFD3]">
          <p className="text-xs font-medium tracking-wider uppercase text-[#7A7368]">
            Seçilmiş Kur’an Kavramları · Türkçe ve Arapça
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#1B1917] [text-wrap:balance]">
            Tematik Kavram Fihristi
          </h1>
          <p className="mt-2 text-sm text-[#57524A] max-w-2xl leading-relaxed">
            Bir kavrama tıklayarak Türkçe mealde veya doğrudan Arapça kök karşılığıyla Kur’an’daki tüm geçişlerini inceleyebilirsiniz.
          </p>
        </div>
      ) : (
        /* Editorial 2-column balanced introduction panel */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch pt-4 pb-12 border-t border-[#E4DFD3]">
          <div className="lg:col-span-5 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs font-medium tracking-wider uppercase text-[#7A7368]">
                Arşiv ve Karşılaştırma Rehberi
              </p>
              <h2 className="mt-3 font-serif text-3xl font-semibold text-[#1B1917] leading-tight [text-wrap:balance]">
                Kelimeleri kök, meal ve sure bağlamında inceleyin
              </h2>
              <p className="mt-4 text-sm sm:text-[15px] leading-[1.75] text-[#57524A]">
                Aradığınız sözcüğün hangi surelerde yoğunlaştığını, Mekki ve Medeni ayetlerdeki dağılımını ve dört farklı Türkçe mealdeki karşılıklarını tek ekranda görebilirsiniz.
              </p>
            </div>

            <dl className="mt-8 pt-6 border-t border-[#E4DFD3] grid grid-cols-3 gap-4 tabular-nums">
              <div>
                <dt className="text-xs text-[#7A7368]">Sure</dt>
                <dd className="mt-1 font-serif text-2xl font-semibold text-[#1B1917]">114</dd>
              </div>
              <div>
                <dt className="text-xs text-[#7A7368]">Ayet</dt>
                <dd className="mt-1 font-serif text-2xl font-semibold text-[#1B1917]">6.236</dd>
              </div>
              <div>
                <dt className="text-xs text-[#7A7368]">Türkçe Meal</dt>
                <dd className="mt-1 font-serif text-2xl font-semibold text-[#1B1917]">4</dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-7">
            <figure className="h-full flex flex-col">
              <div className="relative flex-1 min-h-[240px] lg:min-h-[300px] rounded-xl overflow-hidden border border-[#E4DFD3] bg-[#EAE5DA]">
                {!imageFailed ? (
                  <img
                    src={EDITORIAL_IMAGE_URL}
                    alt="Klasik taş kemerler ve geometrik kafesten süzülen gün ışığı"
                    referrerPolicy="no-referrer"
                    onError={() => setImageFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#EFECE4] to-[#E3DDD0]">
                    <BookOpen className="w-8 h-8 text-[#164E3B] mb-3" />
                    <span className="font-serif text-xl text-[#1B1917]">
                      Kur’an-ı Kerim Kelime Fihristi
                    </span>
                  </div>
                )}
              </div>
              <figcaption className="mt-2.5 text-xs text-[#7A7368] font-serif italic">
                Türkçe meal, Osmani hat Arapça metin ve çeviriyazı üzerinde tam metin arama.
              </figcaption>
            </figure>
          </div>
        </div>
      )}

      {/* Curated Concepts Index */}
      <div className={standalone ? 'mt-8' : 'pt-8 border-t border-[#E4DFD3]'}>
        {!standalone && (
          <div className="flex items-baseline justify-between gap-4 mb-6">
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1B1917]">
              Sık Aranan Kavramlar
            </h2>
            <span className="text-xs text-[#7A7368]">
              Türkçe veya Arapça aramak için seçin
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {POPULAR_CONCEPTS.map((concept) => (
            <div
              key={concept.word}
              className="bg-white border border-[#E4DFD3] hover:border-[#CFC7B5] rounded-xl p-5 flex flex-col justify-between transition-colors"
            >
              <div>
                <p className="text-xs text-[#7A7368]">{concept.category}</p>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <h3 className="font-serif text-2xl font-semibold text-[#1B1917] capitalize">
                    {concept.word}
                  </h3>
                  <span
                    dir="rtl"
                    lang="ar"
                    className="font-arabic text-2xl text-[#164E3B]"
                  >
                    {concept.arabic}
                  </span>
                </div>
                <p className="mt-2.5 text-xs sm:text-[13px] leading-relaxed text-[#57524A]">
                  {concept.summary}
                </p>
              </div>

              <div className="mt-5 pt-3.5 border-t border-[#F2EFE8] flex items-center justify-between gap-2 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => onSelectWord(concept.word, 'tr')}
                  className="inline-flex items-center gap-1 text-[#164E3B] hover:text-[#0F382A] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Türkçe ara</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectWord(concept.arabic, 'ar')}
                  className="text-[#57524A] hover:text-[#1B1917] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Arapça ara
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
