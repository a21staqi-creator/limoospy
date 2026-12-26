import type { Achievement, DailyMission, GameModeId, SecretRole, UserProfile } from '../../types/game';
import { calculateLevelFromXp, getAccountLevelRewardCoins } from '../rules';
import {
  OPERATIVES,
  applyOperativeMatchOutcome,
  createInitialOperativeProgress,
  isOperativeUnlocked,
} from './operatives';
import { evaluateMatchRating } from './rating';
import type { MatchRatingOutcome, OperativeId } from './types';

const DAILY_MISSION_POOL: Omit<DailyMission, 'progress' | 'claimed'>[] = [
  {
    id: 'dm-play-1',
    title: 'تکمیل یک عملیات رسمی',
    description: 'یک دست بازی را تا پایان ادامه دهید و پاداش سکه بگیرید.',
    target: 1,
    xpReward: 160,
  },
  {
    id: 'dm-win-2',
    title: 'کسب ۲ پیروزی تاکتیکی',
    description: 'دو دست را در هر حالتی با پیروزی به پایان برسانید.',
    target: 2,
    xpReward: 240,
  },
  {
    id: 'dm-spy-1',
    title: 'مأموریت نفوذ',
    description: 'یک بار در نقش جاسوس بازی را تمام کنید.',
    target: 1,
    xpReward: 210,
  },
  {
    id: 'dm-vote-1',
    title: 'بازجویی دقیق',
    description: 'در یک رأی‌گیری به جاسوس واقعی رأی دهید.',
    target: 1,
    xpReward: 220,
  },
];

export const DAILY_MISSION_COIN_REWARD = 110;

export interface MatchProgressionInput {
  userWon: boolean;
  userRole: SecretRole;
  userCorrectVote: boolean;
  mode: GameModeId;
  spyGuessedWord?: boolean;
  activeLossShieldPercent?: number;
  questionsAsked: number;
  secretWord: string;
  roomCode: string;
  opponentAvgMmr?: number;
}

export interface MatchProgressionResult {
  nextProfile: UserProfile;
  outcome: MatchRatingOutcome;
}

/**
 * Single source of truth for end-of-match RPG progression:
 * Account XP/Level, L-Coins, Competitive MMR & Division, Operative Mastery
 * (with one-strike demotion shield), Daily Mission, Achievements & Unlocks.
 */
export function applyMatchProgression(
  profile: UserProfile,
  input: MatchProgressionInput,
): MatchProgressionResult {
  const opId = profile.selectedOperativeId;
  const opProg = profile.operatives[opId] ?? createInitialOperativeProgress(opId);

  const ratingBase = evaluateMatchRating({
    currentMmr: profile.mmr,
    opponentAvgMmr: input.opponentAvgMmr,
    operativeId: opId,
    operativeProgress: opProg,
    userWon: input.userWon,
    userRole: input.userRole,
    userCorrectVote: input.userCorrectVote,
    mode: input.mode,
    currentStreak: profile.streak,
    spyGuessedWord: input.spyGuessedWord,
    activeLossShieldPercent: input.activeLossShieldPercent,
  });

  const mastery = applyOperativeMatchOutcome(opProg, {
    won: input.userWon,
    xpDelta: ratingBase.operativeXpDelta,
  });

  // Soft economy coins earned per match
  const modeMult = input.mode === 'public' ? 1.25 : input.mode === 'duel' ? 1.15 : 1;
  const matchCoins = Math.round(
    ((input.userWon ? 65 : 22) + (input.userCorrectVote ? 15 : 0) + (input.userWon && input.userRole === 'spy' ? 20 : 0)) * modeMult,
  );

  // Account level-up detection + coin bonus
  const accountBefore = calculateLevelFromXp(profile.xp);
  const nextXp = profile.xp + ratingBase.xpEarned;
  const accountAfter = calculateLevelFromXp(nextXp);
  const accountLeveledUp = accountAfter.level > accountBefore.level;
  const levelUpCoinBonus = accountLeveledUp ? getAccountLevelRewardCoins(accountAfter.level) : 0;
  const totalCoinsEarned = matchCoins + levelUpCoinBonus;

  const nextWins = input.userWon ? profile.wins + 1 : profile.wins;
  const nextLosses = input.userWon ? profile.losses : profile.losses + 1;
  const nextSpyWins = input.userWon && input.userRole === 'spy' ? profile.spyWins + 1 : profile.spyWins;
  const nextCivilianWins = input.userWon && input.userRole !== 'spy' ? profile.civilianWins + 1 : profile.civilianWins;
  const nextStreak = input.userWon ? profile.streak + 1 : 0;
  const nextCoins = (profile.coins ?? 0) + totalCoinsEarned;

  // Detect newly unlocked operatives from hitting Account Level / Wins / MMR milestones
  const statsBefore = {
    xp: profile.xp,
    wins: profile.wins,
    spyWins: profile.spyWins,
    mmr: profile.mmr,
    unlockedOperativeIds: profile.unlockedOperativeIds,
  };
  const statsAfter = {
    xp: nextXp,
    wins: nextWins,
    spyWins: nextSpyWins,
    mmr: ratingBase.mmrAfter,
    unlockedOperativeIds: profile.unlockedOperativeIds,
  };
  const newlyUnlockedOperativeIds: OperativeId[] = OPERATIVES
    .filter((op) => !isOperativeUnlocked(op, statsBefore) && isOperativeUnlocked(op, statsAfter))
    .map((op) => op.id);

  // Update achievements dynamically
  const newlyUnlockedAchievementTitles: string[] = [];
  const nextAchievements: Achievement[] = profile.achievements.map((ach) => {
    let nextProgress = ach.progress;
    if (ach.id === 'ach-first-win' && input.userWon) nextProgress = Math.max(nextProgress, 1);
    if (ach.id === 'ach-shadow-master') nextProgress = nextSpyWins;
    if (ach.id === 'ach-sharp-eye' && input.userCorrectVote) nextProgress += 1;
    if (ach.id === 'ach-streak') nextProgress = Math.max(nextProgress, nextStreak);
    if (ach.id === 'ach-analyst') nextProgress += input.questionsAsked;
    if (ach.id === 'ach-legend') nextProgress = Math.max(nextProgress, accountAfter.level);

    const unlocked = ach.unlocked || nextProgress >= ach.target;
    if (!ach.unlocked && unlocked) {
      newlyUnlockedAchievementTitles.push(ach.title);
    }
    return { ...ach, progress: Math.min(ach.target, nextProgress), unlocked };
  });

  // Auto-advance Daily Mission
  const dm = profile.dailyMission;
  let dmIncrement = 0;
  if (!dm.claimed && dm.progress < dm.target) {
    if (dm.id.startsWith('dm-play') || dm.id === 'daily-op-01') dmIncrement = 1;
    else if (dm.id.startsWith('dm-win') && input.userWon) dmIncrement = 1;
    else if (dm.id.startsWith('dm-spy') && input.userRole === 'spy') dmIncrement = 1;
    else if (dm.id.startsWith('dm-vote') && input.userCorrectVote) dmIncrement = 1;
  }
  const nextDmProgress = Math.min(dm.target, dm.progress + dmIncrement);
  const dailyMissionCompletedNow = !dm.claimed && dm.progress < dm.target && nextDmProgress >= dm.target;

  const outcome: MatchRatingOutcome = {
    ...ratingBase,
    coinsEarned: totalCoinsEarned,
    operativeBefore: mastery.before,
    operativeAfter: mastery.after,
    operativeLeveledUp: mastery.leveledUp,
    operativeDemoted: mastery.demoted,
    operativeDemotionSaved: mastery.demotionSaved,
    operativeDemotionWarning: mastery.demotionWarning,
    accountLevelBefore: accountBefore.level,
    accountLevelAfter: accountAfter.level,
    accountLeveledUp,
    levelUpCoinBonus,
    newlyUnlockedOperativeIds,
    newlyUnlockedAchievementTitles,
    dailyMissionCompletedNow,
  };

  if (levelUpCoinBonus > 0) {
    outcome.breakdown = [
      ...outcome.breakdown,
      { label: `پاداش سطح ${accountAfter.level}`, delta: levelUpCoinBonus, kind: 'coin' },
    ];
  }

  const nextProfile: UserProfile = {
    ...profile,
    xp: nextXp,
    coins: nextCoins,
    mmr: ratingBase.mmrAfter,
    rankTitle: accountAfter.rankTitle,
    wins: nextWins,
    losses: nextLosses,
    spyWins: nextSpyWins,
    civilianWins: nextCivilianWins,
    streak: nextStreak,
    operatives: {
      ...profile.operatives,
      [opId]: mastery.next,
    },
    achievements: nextAchievements,
    dailyMission: {
      ...dm,
      progress: nextDmProgress,
    },
    history: [
      {
        id: `h-${Date.now()}`,
        dateLabel: 'همین الان',
        mode: input.mode,
        role: input.userRole,
        won: input.userWon,
        xpDelta: ratingBase.xpEarned,
        roomCode: input.roomCode,
        word: input.secretWord,
      },
      ...profile.history.slice(0, 14),
    ],
  };

  return { nextProfile, outcome };
}

export function claimDailyMission(profile: UserProfile): {
  nextProfile: UserProfile;
  xpEarned: number;
  coinsEarned: number;
  leveledUp: boolean;
  newLevel: number;
} | null {
  const dm = profile.dailyMission;
  if (dm.claimed || dm.progress < dm.target) return null;

  const currentIdx = DAILY_MISSION_POOL.findIndex((m) => m.id === dm.id);
  const nextTemplate = DAILY_MISSION_POOL[(currentIdx + 1) % DAILY_MISSION_POOL.length];

  const levelBefore = calculateLevelFromXp(profile.xp);
  const nextXp = profile.xp + dm.xpReward;
  const levelAfter = calculateLevelFromXp(nextXp);
  const leveledUp = levelAfter.level > levelBefore.level;
  const bonusCoins = leveledUp ? getAccountLevelRewardCoins(levelAfter.level) : 0;
  const totalCoinsEarned = DAILY_MISSION_COIN_REWARD + bonusCoins;

  return {
    nextProfile: {
      ...profile,
      xp: nextXp,
      rankTitle: levelAfter.rankTitle,
      coins: (profile.coins ?? 0) + totalCoinsEarned,
      dailyMission: {
        ...nextTemplate,
        progress: 0,
        claimed: false,
      },
    },
    xpEarned: dm.xpReward,
    coinsEarned: totalCoinsEarned,
    leveledUp,
    newLevel: levelAfter.level,
  };
}

export function unlockOperativeWithCoins(
  profile: UserProfile,
  operativeId: OperativeId,
): { nextProfile: UserProfile; cost: number } | { error: string } {
  const op = OPERATIVES.find((item) => item.id === operativeId);
  if (!op) return { error: 'مأمور پیدا نشد.' };
  const stats = {
    xp: profile.xp,
    wins: profile.wins,
    spyWins: profile.spyWins,
    mmr: profile.mmr,
    unlockedOperativeIds: profile.unlockedOperativeIds,
  };
  if (isOperativeUnlocked(op, stats)) return { error: 'این مأمور قبلاً آزاد شده است.' };
  const cost = op.unlock.coinCost ?? 0;
  if (cost <= 0) return { error: 'این مأمور فقط با شرط سطح آزاد می‌شود.' };
  const currentCoins = profile.coins ?? 0;
  if (currentCoins < cost) {
    return { error: `موجودی سکه کافی نیست (${cost} سکه لازم است).` };
  }

  return {
    cost,
    nextProfile: {
      ...profile,
      coins: currentCoins - cost,
      unlockedOperativeIds: Array.from(new Set([...(profile.unlockedOperativeIds ?? []), operativeId])),
    },
  };
}
