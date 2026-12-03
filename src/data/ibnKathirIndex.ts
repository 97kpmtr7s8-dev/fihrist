export const IBN_KATHIR_BOOK_ID = 8473;
export const IBN_KATHIR_MAX_PAGE = 4588;
export const IBN_KATHIR_BOOK_TITLE = 'Tefsîrü’l-Kur’âni’l-Azîm (İbn Kesîr)';
export const IBN_KATHIR_EDITION = 'Tahkik: Sâmî b. Muhammed es-Selâme · Dâru Taybe · shamela.ws';

export interface IbnKathirSurahRange {
  surahNumber: number; // 0 = Mukaddime, 1..114 = Surahs
  startPage: number;
  endPage: number;
  arabicHeading: string;
}

// Verified exact starting pages from https://shamela.ws/book/8473
const RAW_SURAH_STARTS: Array<{ surahNumber: number; startPage: number; arabicHeading: string }> = [
  { surahNumber: 0, startPage: 56, arabicHeading: 'مقدمة ابن كثير' },
  { surahNumber: 1, startPage: 151, arabicHeading: 'فاتحة الكتاب' },
  { surahNumber: 2, startPage: 198, arabicHeading: 'تفسير سورة البقرة' },
  { surahNumber: 3, startPage: 788, arabicHeading: 'تفسير سورة آل عمران' },
  { surahNumber: 4, startPage: 987, arabicHeading: 'تفسير سورة النساء' },
  { surahNumber: 5, startPage: 1270, arabicHeading: 'تفسير سورة المائدة' },
  { surahNumber: 6, startPage: 1502, arabicHeading: 'تفسير سورة الأنعام' },
  { surahNumber: 7, startPage: 1651, arabicHeading: 'تفسير سورة الأعراف' },
  { surahNumber: 8, startPage: 1804, arabicHeading: 'تفسير سورة الأنفال' },
  { surahNumber: 9, startPage: 1900, arabicHeading: 'تفسير سورة التوبة' },
  { surahNumber: 10, startPage: 2044, arabicHeading: 'تفسير سورة يونس' },
  { surahNumber: 11, startPage: 2101, arabicHeading: 'تفسير سورة هود' },
  { surahNumber: 12, startPage: 2164, arabicHeading: 'تفسير سورة يوسف' },
  { surahNumber: 13, startPage: 2227, arabicHeading: 'تفسير سورة الرعد' },
  { surahNumber: 14, startPage: 2275, arabicHeading: 'تفسير سورة إبراهيم' },
  { surahNumber: 15, startPage: 2323, arabicHeading: 'تفسير سورة الحجر' },
  { surahNumber: 16, startPage: 2354, arabicHeading: 'تفسير سورة النحل' },
  { surahNumber: 17, startPage: 2416, arabicHeading: 'تفسير سورة الإسراء' },
  { surahNumber: 18, startPage: 2543, arabicHeading: 'تفسير سورة الكهف' },
  { surahNumber: 19, startPage: 2620, arabicHeading: 'تفسير سورة مريم' },
  { surahNumber: 20, startPage: 2680, arabicHeading: 'تفسير سورة طه' },
  { surahNumber: 21, startPage: 2740, arabicHeading: 'سورة الأنبياء' },
  { surahNumber: 22, startPage: 2798, arabicHeading: 'تفسير سورة الحج' },
  { surahNumber: 23, startPage: 2867, arabicHeading: 'تفسير سورة المؤمنون' },
  { surahNumber: 24, startPage: 2911, arabicHeading: 'سورة النور' },
  { surahNumber: 25, startPage: 2997, arabicHeading: 'تفسير سورة الفرقان' },
  { surahNumber: 26, startPage: 3040, arabicHeading: 'تفسير سورة الشعراء' },
  { surahNumber: 27, startPage: 3083, arabicHeading: 'تفسير سورة النمل' },
  { surahNumber: 28, startPage: 3125, arabicHeading: 'تفسير سورة القصص' },
  { surahNumber: 29, startPage: 3168, arabicHeading: 'تفسير سورة العنكبوت' },
  { surahNumber: 30, startPage: 3202, arabicHeading: 'تفسير سورة الروم' },
  { surahNumber: 31, startPage: 3235, arabicHeading: 'تفسير سورة لقمان' },
  { surahNumber: 32, startPage: 3263, arabicHeading: 'تفسير سورة السجدة' },
  { surahNumber: 33, startPage: 3280, arabicHeading: 'تفسير سورة الأحزاب' },
  { surahNumber: 34, startPage: 3399, arabicHeading: 'تفسير سورة سبأ' },
  { surahNumber: 35, startPage: 3437, arabicHeading: 'تفسير سورة فاطر' },
  { surahNumber: 36, startPage: 3466, arabicHeading: 'تفسير سورة يس' },
  { surahNumber: 37, startPage: 3503, arabicHeading: 'تفسير سورة الصافات' },
  { surahNumber: 38, startPage: 3549, arabicHeading: 'تفسير سورة ص' },
  { surahNumber: 39, startPage: 3582, arabicHeading: 'تفسير سورة الزمر' },
  { surahNumber: 40, startPage: 3624, arabicHeading: 'تفسير سورة غافر' },
  { surahNumber: 41, startPage: 3659, arabicHeading: 'تفسير سورة فصلت' },
  { surahNumber: 42, startPage: 3687, arabicHeading: 'تفسير سورة الشورى' },
  { surahNumber: 43, startPage: 3716, arabicHeading: 'تفسير سورة الزخرف' },
  { surahNumber: 44, startPage: 3743, arabicHeading: 'تفسير سورة الدخان' },
  { surahNumber: 45, startPage: 3762, arabicHeading: 'تفسير سورة الجاثية' },
  { surahNumber: 46, startPage: 3772, arabicHeading: 'تفسير سورة الأحقاف' },
  { surahNumber: 47, startPage: 3804, arabicHeading: 'تفسير سورة محمد (القتال)' },
  { surahNumber: 48, startPage: 3823, arabicHeading: 'تفسير سورة الفتح' },
  { surahNumber: 49, startPage: 3862, arabicHeading: 'تفسير سورة الحجرات' },
  { surahNumber: 50, startPage: 3890, arabicHeading: 'تفسير سورة ق' },
  { surahNumber: 51, startPage: 3911, arabicHeading: 'تفسير سورة الذاريات' },
  { surahNumber: 52, startPage: 3925, arabicHeading: 'تفسير سورة الطور' },
  { surahNumber: 53, startPage: 3940, arabicHeading: 'تفسير سورة النجم' },
  { surahNumber: 54, startPage: 3968, arabicHeading: 'تفسير سورة القمر' },
  { surahNumber: 55, startPage: 3986, arabicHeading: 'تفسير سورة الرحمن' },
  { surahNumber: 56, startPage: 4010, arabicHeading: 'تفسير سورة الواقعة' },
  { surahNumber: 57, startPage: 4051, arabicHeading: 'تفسير سورة الحديد' },
  { surahNumber: 58, startPage: 4080, arabicHeading: 'تفسير سورة المجادلة' },
  { surahNumber: 59, startPage: 4102, arabicHeading: 'تفسير سورة الحشر' },
  { surahNumber: 60, startPage: 4128, arabicHeading: 'تفسير سورة الممتحنة' },
  { surahNumber: 61, startPage: 4150, arabicHeading: 'تفسير سورة الصف' },
  { surahNumber: 62, startPage: 4161, arabicHeading: 'تفسير سورة الجمعة' },
  { surahNumber: 63, startPage: 4171, arabicHeading: 'تفسير سورة المنافقون' },
  { surahNumber: 64, startPage: 4181, arabicHeading: 'تفسير سورة التغابن' },
  { surahNumber: 65, startPage: 4188, arabicHeading: 'تفسير سورة الطلاق' },
  { surahNumber: 66, startPage: 4204, arabicHeading: 'تفسير سورة التحريم' },
  { surahNumber: 67, startPage: 4220, arabicHeading: 'تفسير سورة الملك' },
  { surahNumber: 68, startPage: 4230, arabicHeading: 'تفسير سورة القلم (ن)' },
  { surahNumber: 69, startPage: 4254, arabicHeading: 'تفسير سورة الحاقة' },
  { surahNumber: 70, startPage: 4266, arabicHeading: 'تفسير سورة المعارج' },
  { surahNumber: 71, startPage: 4277, arabicHeading: 'تفسير سورة نوح' },
  { surahNumber: 72, startPage: 4284, arabicHeading: 'تفسير سورة الجن' },
  { surahNumber: 73, startPage: 4295, arabicHeading: 'تفسير سورة المزمل' },
  { surahNumber: 74, startPage: 4307, arabicHeading: 'تفسير سورة المدثر' },
  { surahNumber: 75, startPage: 4321, arabicHeading: 'تفسير سورة القيامة' },
  { surahNumber: 76, startPage: 4331, arabicHeading: 'تفسير سورة الإنسان' },
  { surahNumber: 77, startPage: 4342, arabicHeading: 'تفسير سورة المرسلات' },
  { surahNumber: 78, startPage: 4348, arabicHeading: 'تفسير سورة النبأ' },
  { surahNumber: 79, startPage: 4358, arabicHeading: 'تفسير سورة النازعات' },
  { surahNumber: 80, startPage: 4365, arabicHeading: 'تفسير سورة عبس' },
  { surahNumber: 81, startPage: 4374, arabicHeading: 'تفسير سورة التكوير' },
  { surahNumber: 82, startPage: 4387, arabicHeading: 'تفسير سورة الانفطار' },
  { surahNumber: 83, startPage: 4392, arabicHeading: 'تفسير سورة المطففين' },
  { surahNumber: 84, startPage: 4400, arabicHeading: 'تفسير سورة الانشقاق' },
  { surahNumber: 85, startPage: 4408, arabicHeading: 'تفسير سورة البروج' },
  { surahNumber: 86, startPage: 4420, arabicHeading: 'تفسير سورة الطارق' },
  { surahNumber: 87, startPage: 4423, arabicHeading: 'تفسير سورة الأعلى' },
  { surahNumber: 88, startPage: 4430, arabicHeading: 'تفسير سورة الغاشية' },
  { surahNumber: 89, startPage: 4436, arabicHeading: 'تفسير سورة الفجر' },
  { surahNumber: 90, startPage: 4448, arabicHeading: 'تفسير سورة البلد' },
  { surahNumber: 91, startPage: 4456, arabicHeading: 'تفسير سورة الشمس' },
  { surahNumber: 92, startPage: 4462, arabicHeading: 'تفسير سورة الليل' },
  { surahNumber: 93, startPage: 4469, arabicHeading: 'تفسير سورة الضحى' },
  { surahNumber: 94, startPage: 4475, arabicHeading: 'تفسير سورة الشرح' },
  { surahNumber: 95, startPage: 4480, arabicHeading: 'تفسير سورة التين' },
  { surahNumber: 96, startPage: 4482, arabicHeading: 'تفسير سورة العلق' },
  { surahNumber: 97, startPage: 4487, arabicHeading: 'تفسير سورة القدر' },
  { surahNumber: 98, startPage: 4500, arabicHeading: 'تفسير سورة البينة' },
  { surahNumber: 99, startPage: 4505, arabicHeading: 'تفسير سورة الزلزلة' },
  { surahNumber: 100, startPage: 4511, arabicHeading: 'تفسير سورة العاديات' },
  { surahNumber: 101, startPage: 4514, arabicHeading: 'تفسير سورة القارعة' },
  { surahNumber: 102, startPage: 4518, arabicHeading: 'تفسير سورة التكاثر' },
  { surahNumber: 103, startPage: 4525, arabicHeading: 'تفسير سورة العصر' },
  { surahNumber: 104, startPage: 4527, arabicHeading: 'تفسير سورة الهمزة' },
  { surahNumber: 105, startPage: 4529, arabicHeading: 'تفسير سورة الفيل' },
  { surahNumber: 106, startPage: 4537, arabicHeading: 'تفسير سورة قريش' },
  { surahNumber: 107, startPage: 4539, arabicHeading: 'تفسير سورة الماعون' },
  { surahNumber: 108, startPage: 4544, arabicHeading: 'تفسير سورة الكوثر' },
  { surahNumber: 109, startPage: 4552, arabicHeading: 'تفسير سورة الكافرون' },
  { surahNumber: 110, startPage: 4555, arabicHeading: 'تفسير سورة النصر' },
  { surahNumber: 111, startPage: 4560, arabicHeading: 'تفسير سورة المسد (تبت)' },
  { surahNumber: 112, startPage: 4564, arabicHeading: 'تفسير سورة الإخلاص' },
  { surahNumber: 113, startPage: 4576, arabicHeading: 'تفسير سورة الفلق' },
  { surahNumber: 114, startPage: 4584, arabicHeading: 'تفسير سورة الناس' },
];

export const IBN_KATHIR_RANGES: IbnKathirSurahRange[] = RAW_SURAH_STARTS.map((item, idx) => {
  const next = RAW_SURAH_STARTS[idx + 1];
  return {
    ...item,
    endPage: next ? next.startPage - 1 : IBN_KATHIR_MAX_PAGE,
  };
});

export const IBN_KATHIR_BY_SURAH: Map<number, IbnKathirSurahRange> = new Map(
  IBN_KATHIR_RANGES.map((r) => [r.surahNumber, r])
);

export function findSurahNumberForShamelaPage(pageId: number): number | null {
  if (pageId < 56) return null;
  for (let i = IBN_KATHIR_RANGES.length - 1; i >= 0; i--) {
    const r = IBN_KATHIR_RANGES[i];
    if (pageId >= r.startPage && pageId <= r.endPage) {
      return r.surahNumber;
    }
  }
  return null;
}
