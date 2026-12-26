import type {
  AppSettings,
  LeaderboardEntry,
  LeaderboardPeriod,
  UserProfile,
} from '../types/game';
import { AVATAR_LIST } from '../game/wordBank';
import { createInitialOperativesRoster } from '../game/engine/operatives';
import { STARTING_MMR } from '../game/engine/rating';

export const INITIAL_USER_PROFILE: UserProfile = {
  id: 'agent-local-01',
  username: 'آرش وکیلی',
  avatar: AVATAR_LIST[0],
  rankTitle: 'تحلیل‌گر رمز',
  xp: 1240,
  wins: 18,
  losses: 9,
  spyWins: 7,
  civilianWins: 11,
  streak: 3,
  mmr: STARTING_MMR,
  coins: 420,
  selectedOperativeId: 'cipher',
  unlockedOperativeIds: [],
  operatives: createInitialOperativesRoster(),
  dailyMission: {
    id: 'daily-op-01',
    title: 'تکمیل یک عملیات یا ثبت رأی موفق',
    description: 'یک دست بازی را کامل کنید یا در جلسه بازجویی شرکت داشته باشید تا پاداش ویژه بگیرید.',
    progress: 1,
    target: 1,
    xpReward: 180,
    claimed: false,
  },
  achievements: [
    {
      id: 'ach-first-win',
      title: 'نخستین پرونده موفق',
      description: 'برنده شدن در اولین عملیات رسمی',
      progress: 1,
      target: 1,
      unlocked: true,
    },
    {
      id: 'ach-shadow-master',
      title: 'سایه بی‌اثر',
      description: '۵ پیروزی در نقش جاسوس',
      progress: 7,
      target: 5,
      unlocked: true,
    },
    {
      id: 'ach-sharp-eye',
      title: 'چشم تیزبین',
      description: 'شناسایی دقیق جاسوس در ۱۰ رأی‌گیری',
      progress: 8,
      target: 10,
      unlocked: false,
    },
    {
      id: 'ach-streak',
      title: 'موج پیروزی',
      description: 'ثبت ۵ برد متوالی در رقابت عمومی',
      progress: 3,
      target: 5,
      unlocked: false,
    },
    {
      id: 'ach-analyst',
      title: 'معمار بازجویی',
      description: 'طرح ۲۰ پرسش در عملیات‌های مختلف',
      progress: 14,
      target: 20,
      unlocked: false,
    },
    {
      id: 'ach-legend',
      title: 'کد قرمز لیمو',
      description: 'رسیدن به سطح ۱۰ در پروفایل مأمور',
      progress: 3,
      target: 10,
      unlocked: false,
    },
  ],
  history: [
    {
      id: 'h-1',
      dateLabel: 'امروز · ۱۴:۲۰',
      mode: 'classic',
      role: 'civilian',
      won: true,
      xpDelta: 170,
      roomCode: 'LM4821',
      word: 'فرودگاه بین‌المللی',
    },
    {
      id: 'h-2',
      dateLabel: 'دیروز · ۲۲:۰۵',
      mode: 'public',
      role: 'spy',
      won: true,
      xpDelta: 230,
      roomCode: 'SP1049',
      word: 'زیردریایی تحقیقاتی',
    },
    {
      id: 'h-3',
      dateLabel: '۲ روز پیش',
      mode: 'duel',
      role: 'inspector',
      won: false,
      xpDelta: 55,
      roomCode: 'VP7742',
      word: 'تونل رمزنگاری',
    },
    {
      id: 'h-4',
      dateLabel: '۳ روز پیش',
      mode: 'private',
      role: 'civilian',
      won: true,
      xpDelta: 155,
      roomCode: 'KD6612',
      word: 'کافه روف‌تاپ',
    },
  ],
};

export const INITIAL_SETTINGS: AppSettings = {
  soundEffects: true,
  ambientMusic: false,
  notifications: true,
  language: 'bilingual',
  anonymousByDefault: false,
  showOnlineStatus: true,
};

export const DEMO_LEADERBOARD: Record<LeaderboardPeriod, LeaderboardEntry[]> = {
  daily: [
    { id: 'lb-d1', username: 'سارا رادمهر', avatar: AVATAR_LIST[1], rankTitle: 'فرمانده اطلاعات', level: 11, points: 980, wins: 8, winRate: 80 },
    { id: 'lb-d2', username: 'کیان سپهری', avatar: AVATAR_LIST[3], rankTitle: 'بازرس ارشد', level: 8, points: 865, wins: 6, winRate: 75 },
    { id: 'lb-d3', username: 'نیلوفر شایان', avatar: AVATAR_LIST[2], rankTitle: 'بازرس ارشد', level: 7, points: 790, wins: 6, winRate: 67 },
    { id: 'lb-d4', username: 'رهام نادری', avatar: AVATAR_LIST[0], rankTitle: 'مأمور میدانی', level: 5, points: 640, wins: 5, winRate: 63 },
    { id: 'lb-d5', username: 'پویان مهرگان', avatar: AVATAR_LIST[3], rankTitle: 'تحلیل‌گر رمز', level: 4, points: 520, wins: 4, winRate: 57 },
  ],
  weekly: [
    { id: 'lb-w1', username: 'کیان سپهری', avatar: AVATAR_LIST[3], rankTitle: 'بازرس ارشد', level: 8, points: 3420, wins: 29, winRate: 76 },
    { id: 'lb-w2', username: 'سارا رادمهر', avatar: AVATAR_LIST[1], rankTitle: 'فرمانده اطلاعات', level: 11, points: 3180, wins: 26, winRate: 74 },
    { id: 'lb-w3', username: 'درسا بهرامی', avatar: AVATAR_LIST[2], rankTitle: 'فرمانده اطلاعات', level: 10, points: 2950, wins: 24, winRate: 71 },
    { id: 'lb-w4', username: 'سروش کاظمی', avatar: AVATAR_LIST[0], rankTitle: 'مأمور میدانی', level: 6, points: 2310, wins: 19, winRate: 65 },
    { id: 'lb-w5', username: 'ملیکا فرهادی', avatar: AVATAR_LIST[1], rankTitle: 'مأمور میدانی', level: 5, points: 2040, wins: 16, winRate: 62 },
  ],
  monthly: [
    { id: 'lb-m1', username: 'درسا بهرامی', avatar: AVATAR_LIST[2], rankTitle: 'افسانه سایه‌ها', level: 15, points: 12450, wins: 96, winRate: 78 },
    { id: 'lb-m2', username: 'سارا رادمهر', avatar: AVATAR_LIST[1], rankTitle: 'فرمانده اطلاعات', level: 11, points: 11120, wins: 84, winRate: 74 },
    { id: 'lb-m3', username: 'کیان سپهری', avatar: AVATAR_LIST[3], rankTitle: 'بازرس ارشد', level: 8, points: 9840, wins: 75, winRate: 71 },
    { id: 'lb-m4', username: 'آرتا کیانی', avatar: AVATAR_LIST[0], rankTitle: 'بازرس ارشد', level: 9, points: 8690, wins: 68, winRate: 69 },
    { id: 'lb-m5', username: 'تارا شریفی', avatar: AVATAR_LIST[2], rankTitle: 'مأمور میدانی', level: 6, points: 7340, wins: 54, winRate: 64 },
  ],
  all_time: [
    { id: 'lb-a1', username: 'درسا بهرامی', avatar: AVATAR_LIST[2], rankTitle: 'افسانه سایه‌ها', level: 15, points: 48200, wins: 312, winRate: 77 },
    { id: 'lb-a2', username: 'آرتا کیانی', avatar: AVATAR_LIST[0], rankTitle: 'افسانه سایه‌ها', level: 16, points: 46150, wins: 298, winRate: 74 },
    { id: 'lb-a3', username: 'سارا رادمهر', avatar: AVATAR_LIST[1], rankTitle: 'فرمانده اطلاعات', level: 11, points: 39480, wins: 256, winRate: 72 },
    { id: 'lb-a4', username: 'کیان سپهری', avatar: AVATAR_LIST[3], rankTitle: 'بازرس ارشد', level: 8, points: 31740, wins: 214, winRate: 68 },
    { id: 'lb-a5', username: 'سروش کاظمی', avatar: AVATAR_LIST[0], rankTitle: 'بازرس ارشد', level: 7, points: 27900, wins: 191, winRate: 66 },
  ],
};

export interface RecentActivityItem {
  id: string;
  title: string;
  meta: string;
  xpText: string;
  kind: 'win' | 'mission' | 'rank';
}

export const DEMO_RECENT_ACTIVITY: RecentActivityItem[] = [
  { id: 'act-1', title: 'پیروزی در عملیات کلاسیک', meta: 'نقش شهروند · اتاق LM4821', xpText: '+170 XP', kind: 'win' },
  { id: 'act-2', title: 'ثبت برد متوالی سه‌گانه', meta: 'رقابت عمومی · امروز', xpText: '+45 XP', kind: 'rank' },
  { id: 'act-3', title: 'درخشش در نقش جاسوس', meta: 'کلمه حدس زده شد · اتاق SP1049', xpText: '+230 XP', kind: 'win' },
];
