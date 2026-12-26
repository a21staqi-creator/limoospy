import type {
  OperativeDefinition,
  OperativeId,
  OperativeLevelSnapshot,
  OperativeProgress,
} from './types';
import { calculateLevelFromXp } from '../rules';

export const OPERATIVE_MAX_LEVEL = 10;

/**
 * Complete 14-Character Release Roster: 7 Female (زن) + 7 Male (مرد).
 * Every operative has unique stats, rarity, level mastery (L1-L10 with Win/Loss stakes),
 * active tactical ability, and dual unlock path (Milestone OR L-Coin purchase).
 */
export const OPERATIVES: OperativeDefinition[] = [
  // ==================== 7 FEMALE OPERATIVES (زن) ====================
  {
    id: 'sentinel',
    codename: 'SENTINEL',
    nameFa: 'سارا · نگهبان',
    gender: 'female',
    classId: 'inspector',
    classLabelFa: 'بازرس',
    rarity: 'common',
    rarityLabelFa: 'عادی',
    portrait: '/src/assets/images/agent_avatar_2_1798316551188.jpg',
    bioFa: 'نگهبان تیم شهروندان با دقت بالا در تشخیص دروغ در جلسات رأی‌گیری.',
    accentHex: '#7BE89B',
    unlock: { labelFa: 'مأمور پایه (آزاد)' },
    ability: {
      id: 'pulse_scan',
      nameFa: 'اسکن نبض',
      summaryFa: 'اسکن سریع دو بازیکن و مشخص‌کردن فرد مشکوک‌تر.',
      civilianEffectFa: 'یک مظنون واقعی را در کنار یک بازیکن تصادفی برجسته می‌کند.',
      spyEffectFa: 'یک شهروند کم‌ریسک را برای جلب اعتماد معرفی می‌کند.',
    },
    winXpBonusPerLevel: 3,
    lossShieldPerLevel: 4,
    spyWinMmrBonus: 1,
    stats: { intel: 90, stealth: 58, influence: 78 },
  },
  {
    id: 'velvet',
    codename: 'VELVET',
    nameFa: 'نیلوفر · مخمل',
    gender: 'female',
    classId: 'diplomat',
    classLabelFa: 'دیپلمات',
    rarity: 'rare',
    rarityLabelFa: 'نادر',
    portrait: '/src/assets/images/operative_diplomat_1798318274432.jpg',
    bioFa: 'استاد تغییر جهت افکار در چت و کاهش آسیب در عملیات‌های سخت.',
    accentHex: '#E8FF8A',
    unlock: { minAccountLevel: 2, minWins: 10, coinCost: 350, labelFa: 'سطح ۲ یا ۱۰ برد' },
    ability: {
      id: 'loss_shield',
      nameFa: 'سپر دیپلماتیک',
      summaryFa: 'کاهش چشمگیر افت امتیاز و تجربه در صورت شکست در این دست.',
      civilianEffectFa: 'تا ۶۰٪ از افت MMR و XP باخت را مهار می‌کند.',
      spyEffectFa: 'تا ۶۰٪ از افت امتیاز را در صورت لو رفتن مهار می‌کند.',
    },
    winXpBonusPerLevel: 5,
    lossShieldPerLevel: 5,
    spyWinMmrBonus: 3,
    stats: { intel: 74, stealth: 76, influence: 94 },
  },
  {
    id: 'dorsa',
    codename: 'OPTIC',
    nameFa: 'درسا · رصدگر',
    gender: 'female',
    classId: 'sniper',
    classLabelFa: 'رصدگر',
    rarity: 'rare',
    rarityLabelFa: 'نادر',
    portrait: '/src/assets/images/op_f_dorsa_1798318560011.jpg',
    bioFa: 'دیده‌بان دقیق عملیات که محدوده مظنونان را کوچک‌تر و زمان را مدیریت می‌کند.',
    accentHex: '#A3E635',
    unlock: { minAccountLevel: 3, minWins: 16, coinCost: 450, labelFa: 'سطح ۳ یا ۱۶ برد' },
    ability: {
      id: 'spy_radar',
      nameFa: 'رادار سایه',
      summaryFa: 'محدودکردن حلقه مظنونان به چند نفر + افزودن زمان به اتاق.',
      civilianEffectFa: 'نام ۲ تا ۳ نفر (شامل جاسوس) را جدا کرده و زمان اضافه می‌دهد.',
      spyEffectFa: 'مهلت اضافه + معرفی یک شهروند امن برای تغییر مسیر رأی.',
    },
    winXpBonusPerLevel: 4,
    lossShieldPerLevel: 3,
    spyWinMmrBonus: 4,
    stats: { intel: 92, stealth: 74, influence: 70 },
  },
  {
    id: 'tara',
    codename: 'VIXEN',
    nameFa: 'تارا · نفوذگر',
    gender: 'female',
    classId: 'shadow',
    classLabelFa: 'نفوذگر',
    rarity: 'epic',
    rarityLabelFa: 'حماسی',
    portrait: '/src/assets/images/op_f_tara_1798318558886.jpg',
    bioFa: 'چابک و غیرقابل پیش‌بینی؛ در نقش جاسوس امتیاز اضافه و زمان تنفس می‌گیرد.',
    accentHex: '#38BDF8',
    unlock: { minAccountLevel: 5, minSpyWins: 8, coinCost: 750, labelFa: 'سطح ۵ یا ۸ برد جاسوس' },
    ability: {
      id: 'phantom_clock',
      nameFa: 'زمان‌بند سایه',
      summaryFa: 'افزایش تایمر عملیات و فعال‌سازی سپر ریسک برای حرکت آخر.',
      civilianEffectFa: '۴۵ تا ۷۰ ثانیه زمان بازجویی اضافه می‌کند.',
      spyEffectFa: '۳۵ تا ۶۰ ثانیه مهلت اضافه + سپر امن ۲۵٪.',
    },
    winXpBonusPerLevel: 5,
    lossShieldPerLevel: 4,
    spyWinMmrBonus: 7,
    stats: { intel: 78, stealth: 94, influence: 82 },
  },
  {
    id: 'hex',
    codename: 'HEX',
    nameFa: 'مایا · رمز‌شکن',
    gender: 'female',
    classId: 'hacker',
    classLabelFa: 'هکر',
    rarity: 'epic',
    rarityLabelFa: 'حماسی',
    portrait: '/src/assets/images/agent_avatar_3_1798316551761.jpg',
    bioFa: 'نفوذگر خاموش که داده‌های رأی‌گیری را می‌خواند و مهره‌های پاک را جدا می‌کند.',
    accentHex: '#C59BFF',
    unlock: { minAccountLevel: 6, minSpyWins: 10, coinCost: 850, labelFa: 'سطح ۶ یا ۱۰ برد جاسوس' },
    ability: {
      id: 'vote_insight',
      nameFa: 'نفوذ در فایل',
      summaryFa: 'افشای یک بازیکن کاملاً پاک در گزارش محرمانه‌ی فقط شما.',
      civilianEffectFa: 'یک شهروند واقعی را به‌صورت قطعی تأیید می‌کند.',
      spyEffectFa: 'اسم یک بازیکن امن را برای همراهی و فریب می‌دهد.',
    },
    winXpBonusPerLevel: 6,
    lossShieldPerLevel: 4,
    spyWinMmrBonus: 6,
    stats: { intel: 94, stealth: 88, influence: 80 },
  },
  {
    id: 'melika',
    codename: 'SYNTH',
    nameFa: 'ملیکا · سایبر',
    gender: 'female',
    classId: 'analyst',
    classLabelFa: 'سایبر',
    rarity: 'epic',
    rarityLabelFa: 'حماسی',
    portrait: '/src/assets/images/op_f_melika_1798318557874.jpg',
    bioFa: 'استراتژیست اطلاعات سایبری که آخرین پاسخ‌دهنده را با دقت بالا راستی‌آزمایی می‌کند.',
    accentHex: '#2DD4BF',
    unlock: { minAccountLevel: 7, minWins: 30, coinCost: 950, labelFa: 'سطح ۷ یا ۳۰ برد' },
    ability: {
      id: 'counter_intel',
      nameFa: 'ضدجاسوسی',
      summaryFa: 'بررسی آخرین بازیکن پاسخ‌گو + فعال‌سازی سپر امتیازی.',
      civilianEffectFa: 'پاک یا مشکوک بودن آخرین هدف را تأیید می‌کند.',
      spyEffectFa: 'الگوی اتاق را تحلیل کرده و سپر دفاعی فعال می‌کند.',
    },
    winXpBonusPerLevel: 6,
    lossShieldPerLevel: 5,
    spyWinMmrBonus: 5,
    stats: { intel: 96, stealth: 80, influence: 84 },
  },
  {
    id: 'vega',
    codename: 'VEGA',
    nameFa: 'وگا · فرمانده لیمو',
    gender: 'female',
    classId: 'legend',
    classLabelFa: 'افسانه',
    rarity: 'legendary',
    rarityLabelFa: 'افسانه‌ای',
    portrait: '/src/assets/images/operative_legend_1798318273501.jpg',
    bioFa: 'نخبه‌ترین فرمانده زن سازمان لیمو؛ ترکیب نفوذ اطلاعاتی و سپر امتیازی در اوج.',
    accentHex: '#FACC15',
    unlock: { minAccountLevel: 10, minWins: 45, minMmr: 1500, coinCost: 1400, labelFa: 'سطح ۱۰ یا ۴۵ برد' },
    ability: {
      id: 'double_cross',
      nameFa: 'کد لیمو',
      summaryFa: 'تأیید یک بازیکن امن هم‌زمان با فعال‌سازی سپر امن ۵۰٪+.',
      civilianEffectFa: 'تأیید یک شهروند پاک + کاهش چشمگیر افت باخت.',
      spyEffectFa: 'پیشنهاد هدف امن برای فریب + سپر امتیازی.',
    },
    winXpBonusPerLevel: 7,
    lossShieldPerLevel: 6,
    spyWinMmrBonus: 10,
    stats: { intel: 96, stealth: 94, influence: 95 },
  },

  // ==================== 7 MALE OPERATIVES (مرد) ====================
  {
    id: 'cipher',
    codename: 'CIPHER',
    nameFa: 'آرش · رمزگشا',
    gender: 'male',
    classId: 'analyst',
    classLabelFa: 'تحلیل‌گر',
    rarity: 'common',
    rarityLabelFa: 'عادی',
    portrait: '/src/assets/images/agent_avatar_1_1798316552428.jpg',
    bioFa: 'متخصص خواندن الگوهای کلامی و شکار تناقض در پاسخ‌های کوتاه.',
    accentHex: '#C6F432',
    unlock: { labelFa: 'مأمور پایه (آزاد)' },
    ability: {
      id: 'word_echo',
      nameFa: 'ردیاب رمز',
      summaryFa: 'بازگشایی یک سرنخ دقیق از کلمه یا محدودکردن موضوع برای جاسوس.',
      civilianEffectFa: 'طول و حرف اول (و در سطح ۵ حرف آخر) کلمه رمز را نشان می‌دهد.',
      spyEffectFa: 'دو یا سه حرف کلیدی از کلمه هدف را فاش می‌کند.',
    },
    winXpBonusPerLevel: 4,
    lossShieldPerLevel: 2,
    spyWinMmrBonus: 2,
    stats: { intel: 86, stealth: 64, influence: 72 },
  },
  {
    id: 'roham',
    codename: 'WARDEN',
    nameFa: 'رهام · تاکتیسین',
    gender: 'male',
    classId: 'tactician',
    classLabelFa: 'تاکتیسین',
    rarity: 'rare',
    rarityLabelFa: 'نادر',
    portrait: '/src/assets/images/op_m_roham_1798318559507.jpg',
    bioFa: 'فرمانده میدانی با قدرت مدیریت اتاق و خنثی‌کردن بازی‌های روانی جاسوس.',
    accentHex: '#84CC16',
    unlock: { minAccountLevel: 2, minWins: 12, coinCost: 350, labelFa: 'سطح ۲ یا ۱۲ برد' },
    ability: {
      id: 'counter_intel',
      nameFa: 'ضدجاسوسی',
      summaryFa: 'بازبینی آخرین هدف پرسش‌شونده + سپر کاهش افت باخت.',
      civilianEffectFa: 'وضعیت پاک یا مشکوک بودن آخرین نفر را لو می‌دهد.',
      spyEffectFa: 'پوشش امن و سپر محافظتی برای فاز رأی‌گیری.',
    },
    winXpBonusPerLevel: 4,
    lossShieldPerLevel: 4,
    spyWinMmrBonus: 3,
    stats: { intel: 84, stealth: 68, influence: 88 },
  },
  {
    id: 'ghost',
    codename: 'GHOST',
    nameFa: 'کیان · شبح',
    gender: 'male',
    classId: 'shadow',
    classLabelFa: 'سایه',
    rarity: 'rare',
    rarityLabelFa: 'نادر',
    portrait: '/src/assets/images/agent_avatar_4_1798316553027.jpg',
    bioFa: 'متخصص عملیات‌های مخفی و کنترل زمان بحرانی پیش از رأی‌گیری.',
    accentHex: '#7CC4FF',
    unlock: { minAccountLevel: 4, minWins: 20, coinCost: 500, labelFa: 'سطح ۴ یا ۲۰ برد' },
    ability: {
      id: 'phantom_clock',
      nameFa: 'زمان‌بند سایه',
      summaryFa: 'تغییر هوشمند تایمر و گرفتن مهلت بیشتر برای کشف یا فرار.',
      civilianEffectFa: '۴۵ تا ۷۰ ثانیه زمان بازجویی بیشتر به اتاق اضافه می‌کند.',
      spyEffectFa: '۳۵ تا ۶۰ ثانیه مهلت اضافه + سپر امن ۲۵٪.',
    },
    winXpBonusPerLevel: 5,
    lossShieldPerLevel: 3,
    spyWinMmrBonus: 8,
    stats: { intel: 70, stealth: 95, influence: 68 },
  },
  {
    id: 'soroush',
    codename: 'NODE',
    nameFa: 'سروش · رمزنگار',
    gender: 'male',
    classId: 'hacker',
    classLabelFa: 'رمزنگار',
    rarity: 'epic',
    rarityLabelFa: 'حماسی',
    portrait: '/src/assets/images/op_m_soroush_1798318558969.jpg',
    bioFa: 'مغز متفکر کدگذاری و ردگیری بسته‌های اطلاعاتی در اتاق عملیات.',
    accentHex: '#A78BFA',
    unlock: { minAccountLevel: 5, minWins: 24, coinCost: 700, labelFa: 'سطح ۵ یا ۲۴ برد' },
    ability: {
      id: 'word_echo',
      nameFa: 'ردیاب رمز',
      summaryFa: 'شکستن لایه‌ی اول کلمه رمز برای شناسایی بهتر یا حدس سریع‌تر.',
      civilianEffectFa: 'تأییدیه حروف کلمه برای مچ‌کردن جواب‌های مشکوک.',
      spyEffectFa: 'نمایش حروف کلیدی کلمه رمز جهت حدس قطعی.',
    },
    winXpBonusPerLevel: 6,
    lossShieldPerLevel: 4,
    spyWinMmrBonus: 6,
    stats: { intel: 95, stealth: 84, influence: 74 },
  },
  {
    id: 'mani',
    codename: 'CONSUL',
    nameFa: 'مانی · دیپلمات',
    gender: 'male',
    classId: 'diplomat',
    classLabelFa: 'دیپلمات',
    rarity: 'epic',
    rarityLabelFa: 'حماسی',
    portrait: '/src/assets/images/op_m_mani_1798318558642.jpg',
    bioFa: 'چهره‌ی خونسرد عملیات‌های بین‌المللی که همیشه یک راه خروج مطمئن دارد.',
    accentHex: '#FDBA74',
    unlock: { minAccountLevel: 6, minMmr: 1320, coinCost: 800, labelFa: 'سطح ۶ یا MMR 1320' },
    ability: {
      id: 'loss_shield',
      nameFa: 'سپر دیپلماتیک',
      summaryFa: 'فعال‌سازی سپر قوی برای حفظ رتبه در رقابت‌های سنگین.',
      civilianEffectFa: 'تا ۶۰٪ از افت MMR و XP باخت را خنثی می‌کند.',
      spyEffectFa: 'مصونیت امتیازی قدرتمند برای ریسک حدس کلمه.',
    },
    winXpBonusPerLevel: 5,
    lossShieldPerLevel: 6,
    spyWinMmrBonus: 5,
    stats: { intel: 80, stealth: 78, influence: 96 },
  },
  {
    id: 'arta',
    codename: 'PHANTOM',
    nameFa: 'آرتا · سایه‌سردار',
    gender: 'male',
    classId: 'shadow',
    classLabelFa: 'سایه‌سردار',
    rarity: 'epic',
    rarityLabelFa: 'حماسی',
    portrait: '/src/assets/images/op_m_arta_1798319180181.jpg',
    bioFa: 'فرمانده عملیات‌های مخفی سازمان؛ متخصص فیلترکردن سریع حلقه مظنونان.',
    accentHex: '#34D399',
    unlock: { minAccountLevel: 8, minSpyWins: 12, coinCost: 1000, labelFa: 'سطح ۸ یا ۱۲ برد جاسوس' },
    ability: {
      id: 'spy_radar',
      nameFa: 'رادار سایه',
      summaryFa: 'رهگیری فوری حلقه جاسوس‌ها همراه با زمان اضافه عملیات.',
      civilianEffectFa: 'محدودسازی مظنونان واقعی و افزایش تایمر.',
      spyEffectFa: 'افزایش مهلت + هدف امن برای منحرف‌سازی.',
    },
    winXpBonusPerLevel: 6,
    lossShieldPerLevel: 5,
    spyWinMmrBonus: 9,
    stats: { intel: 90, stealth: 96, influence: 82 },
  },
  {
    id: 'pouyan',
    codename: 'APEX',
    nameFa: 'پویان · کدشکن ارشد',
    gender: 'male',
    classId: 'legend',
    classLabelFa: 'افسانه',
    rarity: 'legendary',
    rarityLabelFa: 'افسانه‌ای',
    portrait: '/src/assets/images/op_m_pouyan_1798319182964.jpg',
    bioFa: 'نخبه‌ترین مأمور مرد سازمان لیمو؛ مدیر عملیات با بالاترین امتیاز برد.',
    accentHex: '#FACC15',
    unlock: { minAccountLevel: 11, minWins: 50, minMmr: 1550, coinCost: 1500, labelFa: 'سطح ۱۱ یا ۵۰ برد' },
    ability: {
      id: 'double_cross',
      nameFa: 'کد لیمو',
      summaryFa: 'ترکیب تأیید یک بازیکن پاک با سپر امتیازی ۵۰٪+.',
      civilianEffectFa: 'تأیید بازیکن پاک + سپر دفاعی سنگین.',
      spyEffectFa: 'انتخاب طعمه‌ی امن + سپر ریسک بالا.',
    },
    winXpBonusPerLevel: 8,
    lossShieldPerLevel: 6,
    spyWinMmrBonus: 11,
    stats: { intel: 97, stealth: 95, influence: 94 },
  },
];

export const OPERATIVE_MAP: Record<OperativeId, OperativeDefinition> = OPERATIVES.reduce(
  (acc, op) => {
    acc[op.id] = op;
    return acc;
  },
  {} as Record<OperativeId, OperativeDefinition>,
);

export function getOperativeById(id: OperativeId | string | undefined): OperativeDefinition {
  if (id && id in OPERATIVE_MAP) {
    return OPERATIVE_MAP[id as OperativeId];
  }
  return OPERATIVE_MAP.cipher;
}

export function createInitialOperativeProgress(id: OperativeId, seed?: Partial<OperativeProgress>): OperativeProgress {
  return {
    id,
    level: seed?.level ?? 1,
    xp: seed?.xp ?? 0,
    wins: seed?.wins ?? 0,
    losses: seed?.losses ?? 0,
    streak: seed?.streak ?? 0,
    bestStreak: seed?.bestStreak ?? 0,
    demotionShield: seed?.demotionShield ?? true,
  };
}

export function createInitialOperativesRoster(): Record<OperativeId, OperativeProgress> {
  return {
    sentinel: createInitialOperativeProgress('sentinel', { level: 2, xp: 300, wins: 5, losses: 3, streak: 1, bestStreak: 3 }),
    velvet: createInitialOperativeProgress('velvet', { level: 1, xp: 110, wins: 2, losses: 1, streak: 1, bestStreak: 1 }),
    dorsa: createInitialOperativeProgress('dorsa'),
    tara: createInitialOperativeProgress('tara'),
    hex: createInitialOperativeProgress('hex'),
    melika: createInitialOperativeProgress('melika'),
    vega: createInitialOperativeProgress('vega'),
    cipher: createInitialOperativeProgress('cipher', { level: 3, xp: 620, wins: 11, losses: 5, streak: 2, bestStreak: 4 }),
    roham: createInitialOperativeProgress('roham', { level: 1, xp: 80, wins: 1, losses: 1, streak: 0, bestStreak: 1 }),
    ghost: createInitialOperativeProgress('ghost'),
    soroush: createInitialOperativeProgress('soroush'),
    mani: createInitialOperativeProgress('mani'),
    arta: createInitialOperativeProgress('arta'),
    pouyan: createInitialOperativeProgress('pouyan'),
  };
}

export function operativeXpThresholdForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.min(OPERATIVE_MAX_LEVEL, Math.floor(level)));
  return Math.round(120 + safeLevel * 80 + Math.pow(safeLevel - 1, 2) * 18);
}

export function cumulativeXpForOperativeLevel(level: number): number {
  let total = 0;
  for (let l = 1; l < Math.max(1, level); l += 1) {
    total += operativeXpThresholdForLevel(l);
  }
  return total;
}

export function getOperativeTitle(level: number): string {
  if (level >= 10) return 'نخبه کامل';
  if (level >= 8) return 'استاد عملیات';
  if (level >= 6) return 'کهنه‌کار';
  if (level >= 4) return 'حرفه‌ای';
  if (level >= 2) return 'تازه‌نفس';
  return 'آغازگر';
}

export function getOperativeMilestone(level: number): string {
  if (level >= 10) return 'قاب طلایی لیمو فعال';
  if (level >= 8) return 'تخصص III فعال';
  if (level >= 5) return 'تخصص II (مهارت ارتقایافته)';
  if (level >= 3) return 'تخصص I (پاسیف قوی‌تر)';
  return 'در حال آموزش';
}

export function getOperativeLevelInfo(id: OperativeId, totalXp: number): OperativeLevelSnapshot {
  const op = getOperativeById(id);
  const safeXp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let remaining = safeXp;

  while (level < OPERATIVE_MAX_LEVEL) {
    const needed = operativeXpThresholdForLevel(level);
    if (remaining >= needed) {
      remaining -= needed;
      level += 1;
    } else {
      break;
    }
  }

  const xpRequired =
    level >= OPERATIVE_MAX_LEVEL
      ? operativeXpThresholdForLevel(OPERATIVE_MAX_LEVEL)
      : operativeXpThresholdForLevel(level);
  const xpInLevel = level >= OPERATIVE_MAX_LEVEL ? xpRequired : remaining;
  const progressPercent =
    level >= OPERATIVE_MAX_LEVEL ? 100 : Math.min(100, Math.round((xpInLevel / xpRequired) * 100));

  const abilityTier: 1 | 2 | 3 = level >= 8 ? 3 : level >= 5 ? 2 : 1;

  return {
    level,
    xpInLevel,
    xpRequired,
    progressPercent,
    titleFa: getOperativeTitle(level),
    milestoneFa: getOperativeMilestone(level),
    winXpBonusPercent: op.winXpBonusPerLevel * level,
    passiveShieldPercent: Math.min(45, op.lossShieldPerLevel * level),
    abilityTier,
  };
}

export function isOperativeUnlocked(
  op: OperativeDefinition,
  profileStats: { xp: number; wins: number; spyWins: number; mmr: number; unlockedOperativeIds?: string[] },
): boolean {
  if (profileStats.unlockedOperativeIds?.includes(op.id)) {
    return true;
  }
  const { unlock } = op;
  if (!unlock.minAccountLevel && !unlock.minWins && !unlock.minSpyWins && !unlock.minMmr) {
    return true;
  }
  const accountLevel = calculateLevelFromXp(profileStats.xp).level;
  if (unlock.minAccountLevel && accountLevel >= unlock.minAccountLevel) return true;
  if (unlock.minWins && profileStats.wins >= unlock.minWins) return true;
  if (unlock.minSpyWins && profileStats.spyWins >= unlock.minSpyWins) return true;
  if (unlock.minMmr && profileStats.mmr >= unlock.minMmr) return true;
  return false;
}

/**
 * Applies a real Win/Loss outcome to an Operative's Mastery XP & Level
 * with competitive One-Strike Demotion Protection:
 * - Winning restores demotionShield and grants XP (can promote upward).
 * - Losing deducts XP. If crossing below current level floor:
 *   - With shield ON -> clamped to level floor (0 XP in level), shield turns OFF, warning triggers!
 *   - With shield OFF -> actually demotes 1 level, shield resets ON!
 */
export function applyOperativeMatchOutcome(
  current: OperativeProgress,
  params: {
    won: boolean;
    xpDelta: number;
  },
): {
  next: OperativeProgress;
  before: OperativeLevelSnapshot;
  after: OperativeLevelSnapshot;
  leveledUp: boolean;
  demoted: boolean;
  demotionSaved: boolean;
  demotionWarning: boolean;
} {
  const before = getOperativeLevelInfo(current.id, current.xp);
  const currentShield = current.demotionShield !== false;
  let nextXp = Math.max(0, current.xp + Math.round(params.xpDelta));
  let demotionSaved = false;
  let nextShield = currentShield;

  if (params.won) {
    nextShield = true;
  } else if (before.level > 1 && params.xpDelta < 0) {
    const levelFloorXp = cumulativeXpForOperativeLevel(before.level);
    if (nextXp < levelFloorXp) {
      if (currentShield) {
        // Competitive one-strike protection: hold at level floor, warn player!
        nextXp = levelFloorXp;
        demotionSaved = true;
        nextShield = false;
      } else {
        // Shield already broken: real demotion down 1 level!
        nextShield = true;
      }
    }
  }

  const after = getOperativeLevelInfo(current.id, nextXp);
  const demoted = after.level < before.level;
  const leveledUp = after.level > before.level;
  const nextStreak = params.won ? current.streak + 1 : 0;

  return {
    next: {
      ...current,
      level: after.level,
      xp: nextXp,
      wins: params.won ? current.wins + 1 : current.wins,
      losses: params.won ? current.losses : current.losses + 1,
      streak: nextStreak,
      bestStreak: Math.max(current.bestStreak, nextStreak),
      demotionShield: leveledUp || demoted ? true : nextShield,
    },
    before,
    after,
    leveledUp,
    demoted,
    demotionSaved,
    demotionWarning: !params.won && !demoted && after.level > 1 && !nextShield,
  };
}
