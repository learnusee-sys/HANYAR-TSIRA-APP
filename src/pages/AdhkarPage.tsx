import { useEffect, useMemo, useState } from 'react';
import { Check, Flame, Moon, RotateCcw, Search, Sparkles, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ASMA_UL_HUSNA, type AsmaName } from '../data/asmaUlHusna';
import { triggerHaptic } from '../lib/native';

interface DhikrPreset {
  id: string;
  arabic: string;
  translit: string;
  meaningEn: string;
  meaningHa: string;
  meaningAr: string;
  defaultTarget: number;
}

interface AdhkarItem {
  id: string;
  period: 'morning' | 'evening';
  titleEn: string;
  titleHa: string;
  titleAr: string;
  arabic: string;
  translit: string;
  meaningEn: string;
  meaningHa: string;
  repeatTarget: number;
}

const DHIKR_PRESETS: DhikrPreset[] = [
  {
    id: 'subhanallah',
    arabic: 'سُبْحَانَ اللَّهِ',
    translit: 'SubhanAllah',
    meaningEn: 'Glory be to Allah',
    meaningHa: 'Tsarki ya tabbata ga Allah',
    meaningAr: 'تنزيه الله عن كل نقص',
    defaultTarget: 33,
  },
  {
    id: 'alhamdulillah',
    arabic: 'الْحَمْدُ لِلَّهِ',
    translit: 'Alhamdulillah',
    meaningEn: 'All praise is due to Allah',
    meaningHa: 'Godiya ta tabbata ga Allah',
    meaningAr: 'الثناء والشكر لله',
    defaultTarget: 33,
  },
  {
    id: 'allahuakbar',
    arabic: 'اللَّهُ أَكْبَرُ',
    translit: 'Allahu Akbar',
    meaningEn: 'Allah is the Greatest',
    meaningHa: 'Allah ne Mafi Girma',
    meaningAr: 'الله أعظم من كل شيء',
    defaultTarget: 34,
  },
  {
    id: 'tahlil',
    arabic: 'لَا إِلَهَ إِلَّا اللَّهُ',
    translit: 'La ilaha illAllah',
    meaningEn: 'There is none worthy of worship except Allah',
    meaningHa: 'Babu abin bautawa da gaskiya sai Allah',
    meaningAr: 'كلمة التوحيد الخالصة',
    defaultTarget: 100,
  },
  {
    id: 'istighfar',
    arabic: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ',
    translit: 'Astaghfirullaha wa atubu ilayh',
    meaningEn: 'I seek Allah’s forgiveness and repent to Him',
    meaningHa: 'Ina neman gafarar Allah kuma ina tuba zuwa gare Shi',
    meaningAr: 'طلب المغفرة والتوبة إلى الله',
    defaultTarget: 100,
  },
  {
    id: 'salawat',
    arabic: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ',
    translit: 'Allahumma salli wa sallim ‘ala Nabiyyina Muhammad',
    meaningEn: 'O Allah, send peace and blessings upon Prophet Muhammad ﷺ',
    meaningHa: 'Ya Allah ka yi salati da aminci ga Annabinmu Muhammad ﷺ',
    meaningAr: 'الصلاة والسلام على النبي ﷺ',
    defaultTarget: 100,
  },
];

const ADHKAR_LIST: AdhkarItem[] = [
  {
    id: 'morning-1',
    period: 'morning',
    titleEn: 'Sayyidul Istighfar (Master Supplication for Forgiveness)',
    titleHa: 'Shugaban Istigfari',
    titleAr: 'سيد الاستغفار',
    arabic:
      'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
    translit:
      'Allahumma Anta Rabbi la ilaha illa Anta, khalaqtani wa ana ‘abduka...',
    meaningEn: 'O Allah, You are my Lord, none has the right to be worshipped except You. You created me and I am Your servant...',
    meaningHa: 'Ya Allah Kai ne Ubangijina, babu abin bautawa da gaskiya sai Kai. Ka halicce ni kuma ni bawanKa ne...',
    repeatTarget: 1,
  },
  {
    id: 'morning-2',
    period: 'morning',
    titleEn: 'Protection Throughout the Day',
    titleHa: 'Kariya a Cikin Yini',
    titleAr: 'الحفظ من كل سوء',
    arabic:
      'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
    translit:
      'Bismillahi allazi la yadurru ma’a ismihi shay’un fil-ardi wa la fis-sama’i wa Huwas-Sami‘ul-‘Alim',
    meaningEn: 'In the Name of Allah, with whose Name nothing on earth or in the heavens can cause harm, and He is the All-Hearing, All-Knowing.',
    meaningHa: 'Da sunan Allah Wanda tare da sunanSa babu abin da ke cutarwa a ƙasa ko a sama, kuma Shi ne Mai ji, Masani.',
    repeatTarget: 3,
  },
  {
    id: 'morning-3',
    period: 'morning',
    titleEn: 'Contentment with Islam',
    titleHa: 'Yardar da Addinin Musulunci',
    titleAr: 'الرضا بالله رباً',
    arabic:
      'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا',
    translit: 'Raditu billahi Rabban, wa bil-Islami dinan, wa bi Muhammadin ﷺ nabiyyan',
    meaningEn: 'I am pleased with Allah as my Lord, Islam as my religion, and Muhammad ﷺ as my Prophet.',
    meaningHa: 'Na yarda da Allah a matsayin Ubangiji, da Musulunci a matsayin addini, da Muhammad ﷺ a matsayin Annabi.',
    repeatTarget: 3,
  },
  {
    id: 'evening-1',
    period: 'evening',
    titleEn: 'Evening Reliance Upon Allah',
    titleHa: 'Dogaro ga Allah da Yamma',
    titleAr: 'أذكار المساء والتوكل',
    arabic:
      'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    translit:
      'Amsayna wa amsal-mulku lillah, wal-hamdu lillah, la ilaha illAllahu wahdahu la sharika lah...',
    meaningEn: 'We have reached the evening and at this very time all sovereignty belongs to Allah, and all praise is for Allah.',
    meaningHa: 'Mun shiga maraice kuma mulki gaba ɗaya na Allah ne, godiya ta tabbata ga Allah.',
    repeatTarget: 1,
  },
  {
    id: 'evening-2',
    period: 'evening',
    titleEn: 'Seeking Refuge in Allah’s Perfect Words',
    titleHa: 'Neman Tsari da Kalmomin Allah',
    titleAr: 'التعوذ بكلمات الله التامات',
    arabic: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',
    translit: 'A‘udhu bikalimatillahit-tammati min sharri ma khalaq',
    meaningEn: 'I seek refuge in the Perfect Words of Allah from the evil of what He has created.',
    meaningHa: 'Ina neman tsari da cikakkun kalmomin Allah daga sharrin abin da Ya halitta.',
    repeatTarget: 3,
  },
  {
    id: 'evening-3',
    period: 'evening',
    titleEn: 'Sufficiency of Allah',
    titleHa: 'Allah Ya Ishe Ni',
    titleAr: 'حسبي الله',
    arabic: 'حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',
    translit: 'HasbiyAllahu la ilaha illa Huwa, ‘alayhi tawakkaltu wa Huwa Rabbul-‘Arshil-‘Azim',
    meaningEn: 'Allah is sufficient for me; none has the right to be worshipped except Him. Upon Him I rely, and He is the Lord of the Mighty Throne.',
    meaningHa: 'Allah ya ishe ni, babu abin bautawa da gaskiya sai Shi, gare Shi na dogara kuma Shi ne Ubangijin Al’arshi Mai Girma.',
    repeatTarget: 7,
  },
];

const TARGET_OPTIONS = [33, 99, 100, 1000];

function getDateOffsetKey(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export function AdhkarPage() {
  const { lang, t } = useAuth();
  const todayKey = new Date().toISOString().slice(0, 10);
  const yesterdayKey = getDateOffsetKey(1);

  const [mode, setMode] = useState<'tasbih' | 'asma'>('tasbih');
  const [selectedId, setSelectedId] = useState<string>('subhanallah');
  const [customDhikr, setCustomDhikr] = useState<DhikrPreset | null>(null);
  const [count, setCount] = useState<number>(() => {
    const raw = localStorage.getItem('ht_tasbih_count');
    return raw ? Number(raw) || 0 : 0;
  });
  const [target, setTarget] = useState<number>(() => {
    const raw = localStorage.getItem('ht_tasbih_target');
    return raw ? Number(raw) || 33 : 33;
  });
  const [dailyTotal, setDailyTotal] = useState<number>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('ht_tasbih_daily') || '{}') as {
        date?: string;
        total?: number;
      };
      return saved.date === todayKey ? saved.total || 0 : 0;
    } catch {
      return 0;
    }
  });
  const [streak, setStreak] = useState<{ lastDate: string; count: number }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('ht_dhikr_streak') || '{}') as {
        lastDate?: string;
        count?: number;
      };
      if (saved.lastDate === todayKey || saved.lastDate === yesterdayKey) {
        return { lastDate: saved.lastDate, count: Number(saved.count) || 0 };
      }
      return { lastDate: '', count: 0 };
    } catch {
      return { lastDate: '', count: 0 };
    }
  });
  const [adhkarPeriod, setAdhkarPeriod] = useState<'morning' | 'evening'>('morning');
  const [adhkarProgress, setAdhkarProgress] = useState<Record<string, number>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('ht_adhkar_progress') || '{}') as {
        date?: string;
        counts?: Record<string, number>;
      };
      return saved.date === todayKey && saved.counts ? saved.counts : {};
    } catch {
      return {};
    }
  });

  // 99 Names of Allah state
  const [asmaSearch, setAsmaSearch] = useState('');
  const [memorizedNums, setMemorizedNums] = useState<number[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('ht_asma_memorized') || '[]') as number[];
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  });

  const activePreset =
    customDhikr || DHIKR_PRESETS.find((d) => d.id === selectedId) || DHIKR_PRESETS[0];

  useEffect(() => {
    localStorage.setItem('ht_tasbih_count', String(count));
  }, [count]);

  useEffect(() => {
    localStorage.setItem('ht_tasbih_target', String(target));
  }, [target]);

  useEffect(() => {
    localStorage.setItem('ht_tasbih_daily', JSON.stringify({ date: todayKey, total: dailyTotal }));
  }, [dailyTotal, todayKey]);

  useEffect(() => {
    localStorage.setItem('ht_dhikr_streak', JSON.stringify(streak));
  }, [streak]);

  useEffect(() => {
    localStorage.setItem(
      'ht_adhkar_progress',
      JSON.stringify({ date: todayKey, counts: adhkarProgress })
    );
  }, [adhkarProgress, todayKey]);

  useEffect(() => {
    localStorage.setItem('ht_asma_memorized', JSON.stringify(memorizedNums));
  }, [memorizedNums]);

  const bumpStreakForToday = () => {
    setStreak((prev) => {
      if (prev.lastDate === todayKey && prev.count > 0) return prev;
      if (prev.lastDate === yesterdayKey) {
        return { lastDate: todayKey, count: prev.count + 1 };
      }
      return { lastDate: todayKey, count: 1 };
    });
  };

  const handleTapTasbih = () => {
    const next = count + 1;
    setCount(next);
    setDailyTotal((prev) => prev + 1);
    bumpStreakForToday();
    void triggerHaptic(next % target === 0 ? 'heavy' : 'light');
  };

  const handleSelectPreset = (preset: DhikrPreset) => {
    setCustomDhikr(null);
    setSelectedId(preset.id);
    setCount(0);
    setTarget(preset.defaultTarget);
  };

  const handleTapAdhkar = (item: AdhkarItem) => {
    setAdhkarProgress((prev) => {
      const current = prev[item.id] || 0;
      if (current >= item.repeatTarget) return prev;
      void triggerHaptic('light');
      bumpStreakForToday();
      return { ...prev, [item.id]: current + 1 };
    });
  };

  const toggleMemorized = (num: number) => {
    void triggerHaptic('light');
    setMemorizedNums((prev) =>
      prev.includes(num) ? prev.filter((n) => n !== num) : [...prev, num]
    );
  };

  const practiceNameInTasbih = (name: AsmaName) => {
    setCustomDhikr({
      id: `asma-${name.num}`,
      arabic: `يَا ${name.ar}`,
      translit: `Ya ${name.translit.replace(/^(Al-|Ar-|As-|Ash-|At-|Az-|Ad-|An-)/i, '')}`,
      meaningEn: name.en,
      meaningHa: name.ha,
      meaningAr: name.ar,
      defaultTarget: 99,
    });
    setCount(0);
    setTarget(99);
    setMode('tasbih');
  };

  const filteredNames = useMemo(() => {
    const q = asmaSearch.trim().toLowerCase();
    if (!q) return ASMA_UL_HUSNA;
    return ASMA_UL_HUSNA.filter(
      (item) =>
        String(item.num) === q ||
        item.ar.includes(q) ||
        item.translit.toLowerCase().includes(q) ||
        item.en.toLowerCase().includes(q) ||
        item.ha.toLowerCase().includes(q)
    );
  }, [asmaSearch]);

  const progressRatio = Math.min(1, (count % target === 0 && count > 0 ? target : count % target) / target);
  const circleRadius = 74;
  const circumference = 2 * Math.PI * circleRadius;
  const strokeDashoffset = circumference * (1 - progressRatio);

  return (
    <div className="space-y-6 sm:space-y-8 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-[#FFFFFF]">
            {t.adhkar.title}
          </h1>
          <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">{t.adhkar.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#171717] px-3.5 py-2 text-end">
            <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8] dark:text-[#FFA500]">
              <Flame className="h-3.5 w-3.5" />
              <span>{t.adhkar.streakDays}</span>
            </p>
            <p className="font-display text-xl font-bold tabular-nums text-[#0F172A] dark:text-[#FFFFFF]">
              {streak.count}
            </p>
          </div>

          <div className="rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#171717] px-3.5 py-2 text-end">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8] dark:text-[#FFA500]">
              {t.adhkar.todayTotal}
            </p>
            <p className="font-display text-xl font-bold tabular-nums text-[#0F172A] dark:text-[#FFFFFF]">
              {dailyTotal}
            </p>
          </div>
        </div>
      </div>

      {/* Mode Switcher: Tasbih & Adhkar vs 99 Names of Allah */}
      <div className="flex overflow-x-auto no-scrollbar gap-2 pb-1">
        <button
          type="button"
          onClick={() => setMode('tasbih')}
          className={`whitespace-nowrap shrink-0 min-h-[42px] rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition-colors ${
            mode === 'tasbih'
              ? 'bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B]'
              : 'border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] text-[#475569] dark:text-[#BDBDBD]'
          }`}
        >
          {t.adhkar.tasbihMode}
        </button>
        <button
          type="button"
          onClick={() => setMode('asma')}
          className={`whitespace-nowrap shrink-0 min-h-[42px] rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition-colors ${
            mode === 'asma'
              ? 'bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B]'
              : 'border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] text-[#475569] dark:text-[#BDBDBD]'
          }`}
        >
          {t.adhkar.asmaMode} ({memorizedNums.length}/99)
        </button>
      </div>

      {mode === 'asma' ? (
        <section className="space-y-4 min-w-0">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B] dark:text-[#BDBDBD]" />
            <input
              type="search"
              size={1}
              value={asmaSearch}
              onChange={(e) => setAsmaSearch(e.target.value)}
              placeholder={t.adhkar.searchNamesPlaceholder}
              className="w-full max-w-full min-w-0 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] py-2.5 ps-10 pe-4 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none shadow-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 min-w-0">
            {filteredNames.map((item) => {
              const memorized = memorizedNums.includes(item.num);
              return (
                <div
                  key={item.num}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 shadow-sm transition-colors ${
                    memorized
                      ? 'border-[#2563EB] bg-[#EFF6FF] dark:border-[#FFA500] dark:bg-[#FFA500]/10'
                      : 'border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-xs font-mono font-bold tabular-nums text-[#2563EB] dark:text-[#FFA500]">
                        #{item.num}
                      </span>
                      <span
                        dir="rtl"
                        className="text-2xl font-bold text-[#0F172A] dark:text-[#FFFFFF]"
                      >
                        {item.ar}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                      {item.translit}
                    </p>
                    <p className="text-xs text-[#475569] dark:text-[#BDBDBD] leading-relaxed">
                      {lang === 'ha' ? item.ha : item.en}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#333333]">
                    <button
                      type="button"
                      onClick={() => practiceNameInTasbih(item)}
                      className="flex-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] px-3 py-2 text-xs font-bold cursor-pointer"
                    >
                      {t.adhkar.practiceInTasbih}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleMemorized(item.num)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                        memorized
                          ? 'border-[#2563EB] text-[#2563EB] dark:border-[#FFA500] dark:text-[#FFA500]'
                          : 'border-[#DBEAFE] dark:border-[#333333] text-[#475569] dark:text-[#BDBDBD]'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{t.adhkar.memorized}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <>
          {/* Digital Tasbih Section */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-[1.1fr_1fr] min-w-0">
            <div className="min-w-0 rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 sm:p-8 flex flex-col items-center justify-between gap-5 sm:gap-6 shadow-sm">
              <div className="w-full flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#FFA500]">
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>{t.adhkar.tasbihTitle}</span>
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  {TARGET_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setTarget(opt)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-mono font-bold tabular-nums cursor-pointer transition-colors ${
                        target === opt
                          ? 'bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B]'
                          : 'border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] text-[#475569] dark:text-[#BDBDBD]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="text-center space-y-2 max-w-full">
                <p
                  dir="rtl"
                  className="text-2xl sm:text-3xl font-bold leading-relaxed text-[#0F172A] dark:text-[#FFFFFF] break-words"
                >
                  {activePreset.arabic}
                </p>
                <p className="text-sm font-semibold text-[#2563EB] dark:text-[#FFA500]">
                  {activePreset.translit}
                </p>
                <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">
                  {lang === 'ha'
                    ? activePreset.meaningHa
                    : lang === 'ar'
                      ? activePreset.meaningAr
                      : activePreset.meaningEn}
                </p>
              </div>

              {/* Interactive Circular Tasbih Button */}
              <button
                type="button"
                onClick={handleTapTasbih}
                aria-label={t.adhkar.tapToCount}
                className="relative flex h-40 w-40 sm:h-44 sm:w-44 items-center justify-center rounded-full bg-[#EFF6FF] dark:bg-[#0B0B0B] border border-[#BFDBFE] dark:border-[#333333] shadow-inner active:scale-95 transition-transform cursor-pointer select-none"
              >
                <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 176 176">
                  <circle
                    cx="88"
                    cy="88"
                    r={circleRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    className="text-[#DBEAFE] dark:text-[#262626]"
                  />
                  <circle
                    cx="88"
                    cy="88"
                    r={circleRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className="text-[#2563EB] dark:text-[#FFA500] transition-all duration-200"
                  />
                </svg>
                <div className="relative z-10 text-center">
                  <p className="font-display text-4xl font-bold tabular-nums text-[#0F172A] dark:text-[#FFFFFF]">
                    {count}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-[#475569] dark:text-[#BDBDBD]">
                    / {target}
                  </p>
                  <p className="mt-1 text-[11px] font-bold text-[#2563EB] dark:text-[#FFA500]">
                    {t.adhkar.tapToCount}
                  </p>
                </div>
              </button>

              <div className="w-full flex items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0] dark:border-[#333333]">
                <span className="text-xs text-[#475569] dark:text-[#BDBDBD] tabular-nums">
                  {t.adhkar.rounds}: <strong>{Math.floor(count / target)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setCount(0)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-1.5 text-xs font-semibold text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.adhkar.reset}</span>
                </button>
              </div>
            </div>

            {/* Dhikr Preset Selector */}
            <div className="min-w-0 rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 space-y-3 shadow-sm">
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                {t.adhkar.selectDhikr}
              </h2>
              <div className="space-y-2.5">
                {DHIKR_PRESETS.map((preset) => {
                  const active = !customDhikr && preset.id === activePreset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                      className={`w-full rounded-xl border p-3.5 text-start transition-colors cursor-pointer ${
                        active
                          ? 'border-[#2563EB] bg-[#EFF6FF] dark:border-[#FFA500] dark:bg-[#FFA500]/10'
                          : 'border-[#E2E8F0] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] hover:border-[#2563EB] dark:hover:border-[#FFA500]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                          {preset.translit}
                        </span>
                        <span dir="rtl" className="text-base font-bold text-[#2563EB] dark:text-[#FFA500]">
                          {preset.arabic}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#475569] dark:text-[#BDBDBD]">
                        {lang === 'ha'
                          ? preset.meaningHa
                          : lang === 'ar'
                            ? preset.meaningAr
                            : preset.meaningEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Morning & Evening Adhkar */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                {t.adhkar.dailyAdhkarTitle}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAdhkarPeriod('morning')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                    adhkarPeriod === 'morning'
                      ? 'bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B]'
                      : 'border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] text-[#475569] dark:text-[#BDBDBD]'
                  }`}
                >
                  <Sun className="h-4 w-4" />
                  <span>{t.adhkar.morning}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAdhkarPeriod('evening')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                    adhkarPeriod === 'evening'
                      ? 'bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B]'
                      : 'border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] text-[#475569] dark:text-[#BDBDBD]'
                  }`}
                >
                  <Moon className="h-4 w-4" />
                  <span>{t.adhkar.evening}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {ADHKAR_LIST.filter((a) => a.period === adhkarPeriod).map((item) => {
                const doneCount = adhkarProgress[item.id] || 0;
                const completed = doneCount >= item.repeatTarget;
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-sm transition-colors ${
                      completed
                        ? 'border-[#2563EB] bg-[#EFF6FF] dark:border-[#FFA500] dark:bg-[#FFA500]/10'
                        : 'border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717]'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                          {lang === 'ha'
                            ? item.titleHa
                            : lang === 'ar'
                              ? item.titleAr
                              : item.titleEn}
                        </h3>
                        <span className="text-xs font-mono font-bold tabular-nums text-[#2563EB] dark:text-[#FFA500] shrink-0">
                          {doneCount}/{item.repeatTarget}
                        </span>
                      </div>

                      <p
                        dir="rtl"
                        className="rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] p-3.5 text-lg leading-loose text-[#0F172A] dark:text-[#FFFFFF]"
                      >
                        {item.arabic}
                      </p>

                      <p className="text-xs italic text-[#1D4ED8] dark:text-[#FFA500]">
                        {item.translit}
                      </p>
                      <p className="text-xs text-[#475569] dark:text-[#BDBDBD] leading-relaxed">
                        {lang === 'ha' ? item.meaningHa : item.meaningEn}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#333333]">
                      <button
                        type="button"
                        onClick={() => handleTapAdhkar(item)}
                        disabled={completed}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold cursor-pointer ${
                          completed
                            ? 'bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B] opacity-90'
                            : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B]'
                        }`}
                      >
                        {completed ? <Check className="h-4 w-4" /> : null}
                        <span>
                          {completed
                            ? t.adhkar.completed
                            : `${t.adhkar.countOnce} (${doneCount}/${item.repeatTarget})`}
                        </span>
                      </button>
                      {doneCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setAdhkarProgress((prev) => ({ ...prev, [item.id]: 0 }))
                          }
                          aria-label={t.adhkar.reset}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#DBEAFE] dark:border-[#333333] text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
