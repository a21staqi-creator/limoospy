import type { GameModeId, SecretRole } from '../../types/game';
import type {
  DivisionTier,
  MatchRatingOutcome,
  OperativeId,
  OperativeProgress,
  RatingBreakdownItem,
} from './types';
import { applyOperativeMatchOutcome, getOperativeById, getOperativeLevelInfo } from './operatives';

export const STARTING_MMR = 1150;
export const MIN_MMR = 400;

export const DIVISION_TIERS: DivisionTier[] = [
  {
    id: 'bronze',
    labelFa: 'برنزی',
    labelEn: 'BRONZE',
    minMmr: 0,
    maxMmr: 999,
    color: '#D99B66',
    accentBg: 'rgba(217, 155, 102, 0.14)',
    accentBorder: 'rgba(217, 155, 102, 0.38)',
  },
  {
    id: 'silver',
    labelFa: 'نقره‌ای',
    labelEn: 'SILVER',
    minMmr: 1000,
    maxMmr: 1199,
    color: '#CBD5E1',
    accentBg: 'rgba(203, 213, 225, 0.14)',
    accentBorder: 'rgba(203, 213, 225, 0.35)',
  },
  {
    id: 'gold',
    labelFa: 'طلایی',
    labelEn: 'GOLD',
    minMmr: 1200,
    maxMmr: 1399,
    color: '#FACC15',
    accentBg: 'rgba(250, 204, 21, 0.14)',
    accentBorder: 'rgba(250, 204, 21, 0.4)',
  },
  {
    id: 'platinum',
    labelFa: 'پلاتینیوم',
    labelEn: 'PLATINUM',
    minMmr: 1400,
    maxMmr: 1599,
    color: '#67E8F9',
    accentBg: 'rgba(103, 232, 249, 0.14)',
    accentBorder: 'rgba(103, 232, 249, 0.4)',
  },
  {
    id: 'diamond',
    labelFa: 'الماس',
    labelEn: 'DIAMOND',
    minMmr: 1600,
    maxMmr: 1849,
    color: '#C084FC',
    accentBg: 'rgba(192, 132, 252, 0.15)',
    accentBorder: 'rgba(192, 132, 252, 0.42)',
  },
  {
    id: 'obsidian',
    labelFa: 'افسانه لیمو',
    labelEn: 'LIMOO APEX',
    minMmr: 1850,
    maxMmr: null,
    color: '#C6F432',
    accentBg: 'rgba(198, 244, 50, 0.16)',
    accentBorder: 'rgba(198, 244, 50, 0.5)',
  },
];

export function getDivisionForMmr(mmr: number): DivisionTier {
  const safeMmr = Math.max(0, Math.round(mmr));
  for (let i = DIVISION_TIERS.length - 1; i >= 0; i -= 1) {
    if (safeMmr >= DIVISION_TIERS[i].minMmr) {
      return DIVISION_TIERS[i];
    }
  }
  return DIVISION_TIERS[0];
}

export function getDivisionProgressPercent(mmr: number): number {
  const div = getDivisionForMmr(mmr);
  if (div.maxMmr === null) return 100;
  const span = Math.max(1, div.maxMmr - div.minMmr + 1);
  return Math.min(100, Math.max(0, Math.round(((mmr - div.minMmr) / span) * 100)));
}

export interface EvaluateMatchRatingParams {
  currentMmr: number;
  opponentAvgMmr?: number;
  operativeId: OperativeId;
  operativeProgress: OperativeProgress;
  userWon: boolean;
  userRole: SecretRole;
  userCorrectVote: boolean;
  mode: GameModeId;
  currentStreak: number;
  spyGuessedWord?: boolean;
  activeLossShieldPercent?: number;
}

/**
 * Computes competitive Elo/MMR shift, Division promotion/demotion,
 * Account XP reward, and Operative Mastery Win/Loss XP shift (including demotion risk!).
 */
export function evaluateMatchRating(params: EvaluateMatchRatingParams): MatchRatingOutcome {
  const operative = getOperativeById(params.operativeId);
  const opSnap = getOperativeLevelInfo(params.operativeId, params.operativeProgress.xp);
  const mmrBefore = Math.max(MIN_MMR, Math.round(params.currentMmr));
  const opponentAvg = params.opponentAvgMmr ?? mmrBefore;

  const modeFactor = params.mode === 'public' ? 1.25 : params.mode === 'duel' ? 1.15 : 1;
  const expectedScore = 1 / (1 + Math.pow(10, (opponentAvg - mmrBefore) / 400));
  const kFactor = 40 * modeFactor;
  const rawEloDelta = Math.round(kFactor * ((params.userWon ? 1 : 0) - expectedScore));

  const breakdown: RatingBreakdownItem[] = [];
  let mmrDelta = rawEloDelta;
  let shieldMitigated = false;

  if (params.userWon) {
    mmrDelta = Math.max(16, mmrDelta);
    breakdown.push({ label: 'برد رقابتی', delta: mmrDelta, kind: 'mmr' });

    if (params.userRole === 'spy' && operative.spyWinMmrBonus > 0) {
      mmrDelta += operative.spyWinMmrBonus;
      breakdown.push({ label: `تخصص جاسوس (${operative.codename})`, delta: operative.spyWinMmrBonus, kind: 'mmr' });
    }

    if (params.spyGuessedWord) {
      mmrDelta += 10;
      breakdown.push({ label: 'حدس دقیق کلمه', delta: 10, kind: 'mmr' });
    }

    if (params.userCorrectVote) {
      mmrDelta += 6;
      breakdown.push({ label: 'رأی دقیق', delta: 6, kind: 'mmr' });
    }

    const streakBonus = Math.min(12, Math.max(0, params.currentStreak) * 3);
    if (streakBonus > 0) {
      mmrDelta += streakBonus;
      breakdown.push({ label: `زنجیره برد (${params.currentStreak + 1})`, delta: streakBonus, kind: 'mmr' });
    }
  } else {
    mmrDelta = Math.min(-14, rawEloDelta);
    breakdown.push({ label: 'افت باخت', delta: mmrDelta, kind: 'mmr' });

    const totalShield = Math.min(
      65,
      opSnap.passiveShieldPercent + (params.activeLossShieldPercent ?? 0),
    );
    if (totalShield > 0) {
      const reduced = Math.round(Math.abs(mmrDelta) * (totalShield / 100));
      if (reduced > 0) {
        mmrDelta += reduced;
        shieldMitigated = true;
        breakdown.push({
          label: `سپر مأمور (${totalShield}%)`,
          delta: reduced,
          kind: 'mmr',
        });
      }
    }

    if (params.userCorrectVote) {
      mmrDelta += 5;
      breakdown.push({ label: 'رأی درست (تخفیف)', delta: 5, kind: 'mmr' });
    }
  }

  const mmrAfter = Math.max(MIN_MMR, mmrBefore + mmrDelta);
  const effectiveMmrDelta = mmrAfter - mmrBefore;
  const divisionBefore = getDivisionForMmr(mmrBefore);
  const divisionAfter = getDivisionForMmr(mmrAfter);

  const promoted = divisionAfter.minMmr > divisionBefore.minMmr;
  const demoted = divisionAfter.minMmr < divisionBefore.minMmr;

  // Account XP always moves forward modestly on participation, bigger on wins + operative bonus.
  const baseAccountXp = params.userWon ? 150 : 35;
  const roleAccountBonus = params.userWon && params.userRole === 'spy' ? 40 : 0;
  const voteAccountBonus = params.userCorrectVote ? 25 : 0;
  const opBonusMultiplier = 1 + opSnap.winXpBonusPercent / 100;
  const xpEarned = Math.round(
    (baseAccountXp + roleAccountBonus + voteAccountBonus) * modeFactor * (params.userWon ? opBonusMultiplier : 1),
  );

  // Operative Mastery XP genuinely rises on Win and DROPS on Loss (with shield reduction!).
  let operativeXpDelta = params.userWon
    ? Math.round((130 + (params.userRole === 'spy' ? 35 : 0) + (params.userCorrectVote ? 20 : 0)) * modeFactor)
    : -Math.round((75 + Math.max(0, opSnap.level - 1) * 10) * modeFactor);

  if (!params.userWon) {
    const shieldFactor = 1 - Math.min(65, opSnap.passiveShieldPercent + (params.activeLossShieldPercent ?? 0)) / 100;
    operativeXpDelta = Math.min(-18, Math.round(operativeXpDelta * shieldFactor));
  }

  const mastery = applyOperativeMatchOutcome(params.operativeProgress, {
    won: params.userWon,
    xpDelta: operativeXpDelta,
  });

  return {
    mmrBefore,
    mmrAfter,
    mmrDelta: effectiveMmrDelta,
    divisionBefore,
    divisionAfter,
    promoted,
    demoted,
    xpEarned,
    coinsEarned: 0,
    breakdown,
    operativeId: params.operativeId,
    operativeXpDelta,
    operativeBefore: mastery.before,
    operativeAfter: mastery.after,
    operativeLeveledUp: mastery.leveledUp,
    operativeDemoted: mastery.demoted,
    operativeDemotionSaved: mastery.demotionSaved,
    operativeDemotionWarning: mastery.demotionWarning,
    shieldMitigated,
    accountLevelBefore: 1,
    accountLevelAfter: 1,
    accountLeveledUp: false,
    levelUpCoinBonus: 0,
    newlyUnlockedOperativeIds: [],
    newlyUnlockedAchievementTitles: [],
    dailyMissionCompletedNow: false,
  };
}
