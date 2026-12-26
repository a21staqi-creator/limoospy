import type { ActiveMatch, GameModeId, MatchResult, Player, SecretRole, WinningTeam } from '../../types/game';

export type OperativeGender = 'female' | 'male';

export type OperativeId =
  // 7 Female Operatives
  | 'sentinel'
  | 'velvet'
  | 'hex'
  | 'dorsa'
  | 'tara'
  | 'melika'
  | 'vega'
  // 7 Male Operatives
  | 'cipher'
  | 'ghost'
  | 'roham'
  | 'soroush'
  | 'mani'
  | 'arta'
  | 'pouyan';

export type OperativeClass =
  | 'analyst'
  | 'inspector'
  | 'diplomat'
  | 'shadow'
  | 'hacker'
  | 'sniper'
  | 'tactician'
  | 'legend';

export type OperativeRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type AbilityId =
  | 'word_echo'
  | 'pulse_scan'
  | 'loss_shield'
  | 'phantom_clock'
  | 'vote_insight'
  | 'double_cross'
  | 'spy_radar'
  | 'counter_intel';

export type DivisionId =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'obsidian';

export interface DivisionTier {
  id: DivisionId;
  labelFa: string;
  labelEn: string;
  minMmr: number;
  maxMmr: number | null;
  color: string;
  accentBg: string;
  accentBorder: string;
}

export interface OperativeUnlockRule {
  minAccountLevel?: number;
  minWins?: number;
  minSpyWins?: number;
  minMmr?: number;
  /** Optional soft-currency early unlock price */
  coinCost?: number;
  labelFa: string;
}

export interface OperativeAbilityMeta {
  id: AbilityId;
  nameFa: string;
  summaryFa: string;
  civilianEffectFa: string;
  spyEffectFa: string;
}

export interface OperativeDefinition {
  id: OperativeId;
  codename: string;
  nameFa: string;
  gender: OperativeGender;
  classId: OperativeClass;
  classLabelFa: string;
  rarity: OperativeRarity;
  rarityLabelFa: string;
  portrait: string;
  /** Used for top-secret classified agents rendered via bespoke SVG/CSS portrait */
  classifiedCrest?: 'phantom' | 'apex';
  bioFa: string;
  accentHex: string;
  unlock: OperativeUnlockRule;
  ability: OperativeAbilityMeta;
  /** Base win XP bonus percent scaled per operative level */
  winXpBonusPerLevel: number;
  /** Percent MMR loss reduction granted passively per level (capped) */
  lossShieldPerLevel: number;
  /** Extra MMR gained when winning as Spy */
  spyWinMmrBonus: number;
  /** Base combat power tags for display/comparison */
  stats: {
    intel: number;
    stealth: number;
    influence: number;
  };
}

export interface OperativeProgress {
  id: OperativeId;
  level: number;
  xp: number;
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  /** One-strike competitive demotion protection at current level floor */
  demotionShield?: boolean;
}

export interface OperativeLevelSnapshot {
  level: number;
  xpInLevel: number;
  xpRequired: number;
  progressPercent: number;
  titleFa: string;
  milestoneFa: string;
  winXpBonusPercent: number;
  passiveShieldPercent: number;
  abilityTier: 1 | 2 | 3;
}

export interface RatingBreakdownItem {
  label: string;
  delta: number;
  kind: 'mmr' | 'xp' | 'coin';
}

export interface MatchRatingOutcome {
  mmrBefore: number;
  mmrAfter: number;
  mmrDelta: number;
  divisionBefore: DivisionTier;
  divisionAfter: DivisionTier;
  promoted: boolean;
  demoted: boolean;
  xpEarned: number;
  coinsEarned: number;
  breakdown: RatingBreakdownItem[];
  operativeId: OperativeId;
  operativeXpDelta: number;
  operativeBefore: OperativeLevelSnapshot;
  operativeAfter: OperativeLevelSnapshot;
  operativeLeveledUp: boolean;
  operativeDemoted: boolean;
  operativeDemotionSaved: boolean;
  operativeDemotionWarning: boolean;
  shieldMitigated: boolean;
  accountLevelBefore: number;
  accountLevelAfter: number;
  accountLeveledUp: boolean;
  levelUpCoinBonus: number;
  newlyUnlockedOperativeIds: OperativeId[];
  newlyUnlockedAchievementTitles: string[];
  dailyMissionCompletedNow: boolean;
}

export interface AbilityExecutionResult {
  success: boolean;
  abilityId: AbilityId;
  title: string;
  intelText: string;
  flaggedPlayerId?: string;
  safePlayerId?: string;
  timeBonusSeconds?: number;
  lossShieldPercent?: number;
  error?: string;
}

export interface MatchAbilityState {
  used: boolean;
  activeLossShieldPercent: number;
  revealedSafePlayerIds: string[];
  flaggedSuspectPlayerIds: string[];
  intelLogs: string[];
}

export interface RolePlugin {
  id: SecretRole | string;
  labelFa: string;
  labelEn: string;
  team: WinningTeam;
  knowsSecretWord: boolean;
  canGuessWord: boolean;
  receivesClueWord: boolean;
}

export type EngineCommand =
  | { type: 'USE_ABILITY'; actorId: string; operativeId: OperativeId; operativeLevel: number }
  | { type: 'ASK_QUESTION'; actorId: string; actorName: string; actorAvatar?: string; question: string; demoAnswer?: string; timestamp: string }
  | { type: 'SEND_CHAT'; actorId: string; actorName: string; actorAvatar?: string; text: string; timestamp: string }
  | { type: 'REACT_MESSAGE'; messageId: string; emoji: string }
  | { type: 'TICK_TIMER'; seconds: number }
  | { type: 'SPY_GUESS'; actorId: string; guessedWord: string; mode: GameModeId }
  | { type: 'SUBMIT_VOTE'; votes: Record<string, string>; actorId: string; targetPlayerId: string | 'skip'; mode: GameModeId }
  | { type: 'FORCE_TIMEOUT'; actorId: string; mode: GameModeId };

export type EngineEvent =
  | { type: 'ability:triggered'; payload: AbilityExecutionResult }
  | { type: 'chat:appended'; messageId: string }
  | { type: 'turn:advanced'; round: number; askerIndex: number; targetIndex: number }
  | { type: 'timer:expired' }
  | { type: 'match:finalized'; result: MatchResult };

export interface EngineContext {
  match: ActiveMatch;
  players: Player[];
}

export interface EngineDispatchOutput {
  match: ActiveMatch;
  events: EngineEvent[];
}
