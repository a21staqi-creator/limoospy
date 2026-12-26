import type { GameModeId, WordCategoryId } from '../types/game';

export interface WordCategoryMeta {
  id: WordCategoryId;
  labelFa: string;
  labelEn: string;
  description: string;
  words: string[];
  clues: Record<string, string>;
}

export interface GameModeMeta {
  id: GameModeId;
  titleFa: string;
  titleEn: string;
  description: string;
  playerRange: string;
  minPlayers: number;
  maxPlayers: number;
  defaultPlayers: number;
  defaultSpies: number;
  durationMinutes: number;
  featuredLabel: string;
}

export const AVATAR_LIST = [
  '/src/assets/images/agent_avatar_1_1798316552428.jpg',
  '/src/assets/images/agent_avatar_2_1798316551188.jpg',
  '/src/assets/images/agent_avatar_3_1798316551761.jpg',
  '/src/assets/images/agent_avatar_4_1798316553027.jpg',
  '/src/assets/images/operative_diplomat_1798318274432.jpg',
  '/src/assets/images/operative_legend_1798318273501.jpg',
  '/src/assets/images/op_f_dorsa_1798318560011.jpg',
  '/src/assets/images/op_f_tara_1798318558886.jpg',
  '/src/assets/images/op_f_melika_1798318557874.jpg',
  '/src/assets/images/op_m_roham_1798318559507.jpg',
  '/src/assets/images/op_m_soroush_1798318558969.jpg',
  '/src/assets/images/op_m_mani_1798318558642.jpg',
  '/src/assets/images/op_m_arta_1798319180181.jpg',
  '/src/assets/images/op_m_pouyan_1798319182964.jpg',
] as const;

export const HERO_BACKDROP_PATH = '/src/assets/images/hero_spy_backdrop_1798316550257.jpg';

export const GAME_MODES: GameModeMeta[] = [
  {
    id: 'classic',
    titleFa: 'جاسوس کلاسیک',
    titleEn: 'CLASSIC SPY',
    description: 'نسخه اصلی عملیات؛ با پرسش‌های هوشمندانه جاسوس را پیش از پایان زمان شناسایی کنید.',
    playerRange: '۴ تا ۱۰ بازیکن',
    minPlayers: 4,
    maxPlayers: 10,
    defaultPlayers: 6,
    defaultSpies: 1,
    durationMinutes: 6,
    featuredLabel: 'محبوب‌ترین',
  },
  {
    id: 'duel',
    titleFa: 'دوئل سایه‌ها',
    titleEn: 'DUEL MODE',
    description: 'رقابت سریع و نفس‌گیر بین مأموران محدود با فشار زمانی بالا و امتیاز دوچندان.',
    playerRange: '۳ تا ۴ بازیکن',
    minPlayers: 3,
    maxPlayers: 4,
    defaultPlayers: 4,
    defaultSpies: 1,
    durationMinutes: 3,
    featuredLabel: 'سریع و تاکتیکی',
  },
  {
    id: 'private',
    titleFa: 'مهمانی خصوصی',
    titleEn: 'PRIVATE PARTY',
    description: 'اتاق رمزدار با لینک دعوت اختصاصی برای دوستان و گروه‌های تلگرامی.',
    playerRange: '۴ تا ۱۲ بازیکن',
    minPlayers: 4,
    maxPlayers: 12,
    defaultPlayers: 6,
    defaultSpies: 2,
    durationMinutes: 8,
    featuredLabel: 'مخصوص دوستان',
  },
  {
    id: 'public',
    titleFa: 'رقابت عمومی',
    titleEn: 'PUBLIC MATCHMAKING',
    description: 'ورود فوری به عملیات رده‌بندی‌شده با بازیکنان هم‌سطح و امتیاز لیدربورد.',
    playerRange: '۵ تا ۸ بازیکن',
    minPlayers: 5,
    maxPlayers: 8,
    defaultPlayers: 6,
    defaultSpies: 1,
    durationMinutes: 5,
    featuredLabel: 'رده‌بندی‌شده',
  },
];

export const WORD_CATEGORIES: WordCategoryMeta[] = [
  {
    id: 'locations',
    labelFa: 'مکان‌های مخفی',
    labelEn: 'Locations',
    description: 'فضاهای عمومی و خاص برای بازجویی‌های دقیق',
    words: [
      'فرودگاه بین‌المللی',
      'کتابخانه مرکزی',
      'زیردریایی تحقیقاتی',
      'موزه ملی',
      'ایستگاه مترو',
      'بیمارستان شبانه‌روزی',
      'سفارتخانه',
      'کشتی کروز',
      'رصدخانه کوهستانی',
      'کافه روف‌تاپ',
    ],
    clues: {
      'فرودگاه بین‌المللی': 'سفر و کنترل گذرنامه',
      'کتابخانه مرکزی': 'سکوت و آرشیو',
      'زیردریایی تحقیقاتی': 'فشار و عمق',
      'موزه ملی': 'میراث و نگهبانی',
      'ایستگاه مترو': 'زیرزمین و حرکت',
      'بیمارستان شبانه‌روزی': 'کشیک و اورژانس',
      'سفارتخانه': 'پروتکل دیپلماتیک',
      'کشتی کروز': 'اقیانوس و عرشه',
      'رصدخانه کوهستانی': 'ستاره‌شناسی و ارتفاع',
      'کافه روف‌تاپ': 'نوشیدنی و منظره شهر',
    },
  },
  {
    id: 'jobs',
    labelFa: 'مشاغل و نقش‌ها',
    labelEn: 'Professions',
    description: 'تخصص‌ها و هویت‌های روزمره و حساس',
    words: [
      'جراح مغز',
      'خلبان مسافربری',
      'معمار برج',
      'روزنامه‌نگار تحقیقی',
      'سرآشپز هتل',
      'کارآگاه خصوصی',
      'مهندس شبکه',
      'عکاس خبری',
    ],
    clues: {
      'جراح مغز': 'دقت در اتاق عمل',
      'خلبان مسافربری': 'ارتفاع و کابین',
      'معمار برج': 'نقشه و سازه',
      'روزنامه‌نگار تحقیقی': 'منبع موثق',
      'سرآشپز هتل': 'طعم و زمان‌بندی',
      'کارآگاه خصوصی': 'ردیابی و مدارک',
      'مهندس شبکه': 'امنیت و پروتکل',
      'عکاس خبری': 'لحظه و لنز',
    },
  },
  {
    id: 'foods',
    labelFa: 'غذاها و نوشیدنی‌ها',
    labelEn: 'Cuisine',
    description: 'خوراکی‌های آشنا با سرنخ‌های چالشی',
    words: [
      'ته‌چین زعفرانی',
      'قورمه‌سبزی',
      'سوشی سالمون',
      'پیتزا ناپولیتن',
      'آش رشته',
      'اسپرسو تونیک',
      'فلافل آبادانی',
      'لیموناد نعنا',
    ],
    clues: {
      'ته‌چین زعفرانی': 'لایه طلایی و عطر',
      'قورمه‌سبزی': 'زمان پخت طولانی',
      'سوشی سالمون': 'سرد و دقیق',
      'پیتزا ناپولیتن': 'تنور داغ',
      'آش رشته': 'مراسم و جمع',
      'اسپرسو تونیک': 'تلخ و گازدار',
      'فلافل آبادانی': 'ترد و جنوبی',
      'لیموناد نعنا': 'ترش و خنک',
    },
  },
  {
    id: 'tech',
    labelFa: 'فناوری و امنیت',
    labelEn: 'Cyber & Tech',
    description: 'مفاهیم دنیای دیجیتال، شبکه و رمزنگاری',
    words: [
      'سرور ابری',
      'تونل رمزنگاری',
      'ماهواره مخابراتی',
      'فایروال سخت‌افزاری',
      'هوش مصنوعی',
      'مرکز داده',
      'کلید رمزنگاری',
      'پروتکل شبکه',
    ],
    clues: {
      'سرور ابری': 'دسترسی توزیع‌شده',
      'تونل رمزنگاری': 'مسیر امن',
      'ماهواره مخابراتی': 'مدار و سیگنال',
      'فایروال سخت‌افزاری': 'فیلتر ورودی',
      'هوش مصنوعی': 'مدل و یادگیری',
      'مرکز داده': 'خنک‌سازی و پایداری',
      'کلید رمزنگاری': 'احراز اصالت',
      'پروتکل شبکه': 'تبادل بسته',
    },
  },
  {
    id: 'travel',
    labelFa: 'سفر و مقصدها',
    labelEn: 'Destinations',
    description: 'شهرها و مقاصد پرطرفدار جهان و ایران',
    words: [
      'اصفهان',
      'توکیو',
      'استانبول',
      'کیش',
      'ونیز',
      'دبی',
      'پاریس',
      'شیراز',
    ],
    clues: {
      'اصفهان': 'پل‌های تاریخی',
      'توکیو': 'نور و قطار سریع',
      'استانبول': 'دو قاره و تنگه',
      'کیش': 'جزیره و ساحل',
      'ونیز': 'کانال آبی',
      'دبی': 'برج‌های مدرن',
      'پاریس': 'هنر و کافه',
      'شیراز': 'شعر و باغ',
    },
  },
];

export const SAMPLE_QUESTIONS: string[] = [
  'اگر بخواهی این را با یک بو یا صدا توصیف کنی، چه می‌گویی؟',
  'معمولاً چه زمانی از شبانه‌روز بیشترین ارتباط را با آن داریم؟',
  'آیا بدون ابزار خاصی هم می‌توانی به آن دسترسی داشته باشی؟',
  'مهم‌ترین خطایی که یک تازه‌کار درباره‌اش مرتکب می‌شود چیست؟',
  'هزینه یا دسترسی به آن برای همه یکسان است یا محدود؟',
  'اگر قرار باشد فقط یک کلمه هم‌خانواده با آن بگویی چه انتخاب می‌کنی؟',
];

export const DEMO_ANSWER_POOL: string[] = [
  'بستگی به شرایط دارد، ولی معمولاً وقتی شلوغ‌تر است بیشتر به چشم می‌آید.',
  'اگر بخواهم بدون لو دادن بگویم، حس نظم و دقت بالایی دارد.',
  'از بیرون ساده به نظر می‌رسد اما جزئیات فنی خودش را دارد.',
  'اکثر افراد حداقل چند بار تجربه‌اش کرده‌اند، به‌خصوص در موقعیت‌های خاص.',
  'فضایش بیشتر رسمی است اما آرامش و ریتم مشخصی دارد.',
  'فکر می‌کنم برای کسی که آشنا باشد، همان ثانیه اول مشخص می‌شود.',
];

export const DEMO_CHAT_COMMENTS: string[] = [
  'پاسخ قبلی کمی کلی بود، بیایید دقیق‌تر سؤال بپرسیم.',
  'من هنوز روی نفر سوم مشکوکم، جوابش با کلمه نمی‌خواند.',
  'عجله نکنیم؛ یک دور دیگر بازجویی تصویر را روشن‌تر می‌کند.',
  'به نظرم جاسوس دارد سعی می‌کند با جواب‌های امن از زیر سؤال فرار کند.',
  'سرنخ خوب بود! الان تقریباً دو گزینه اصلی دارم.',
];

export const DEMO_BOT_NAMES = [
  'آرتا',
  'سارا',
  'کیان',
  'نیلوفر',
  'پویان',
  'ملیکا',
  'رهام',
  'درسا',
  'سروش',
  'تارا',
  'مانی',
];

export const DEMO_JOINABLE_ROOMS: Record<string, { name: string; mode: GameModeId; category: WordCategoryId; playersCount: number; maxPlayers: number }> = {
  LM4821: {
    name: 'عملیات شبانه تهران',
    mode: 'classic',
    category: 'locations',
    playersCount: 4,
    maxPlayers: 6,
  },
  SPY907: {
    name: 'کافه سایه‌ها',
    mode: 'private',
    category: 'tech',
    playersCount: 5,
    maxPlayers: 8,
  },
  VP7742: {
    name: 'دوئل سریع لیمو',
    mode: 'duel',
    category: 'foods',
    playersCount: 3,
    maxPlayers: 4,
  },
};

export function getCategoryMeta(id: WordCategoryId): WordCategoryMeta {
  if (id === 'random') {
    return WORD_CATEGORIES[0];
  }
  return WORD_CATEGORIES.find((cat) => cat.id === id) ?? WORD_CATEGORIES[0];
}

export function getGameModeMeta(id: GameModeId): GameModeMeta {
  return GAME_MODES.find((mode) => mode.id === id) ?? GAME_MODES[0];
}
