import type {
  GameModeId,
  Player,
  PrivateRoleAssignment,
  RoomSettings,
  SecretRole,
  VoteTally,
  WinningTeam,
  WordCategoryId,
} from '../types/game';
import { WORD_CATEGORIES } from './wordBank';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Deterministic PRNG helper for unit tests and reproducible demos. */
export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(normalizeRoomCode(code));
}

export function generateRoomCode(rng: () => number = Math.random): string {
  let result = '';
  for (let i = 0; i < 6; i += 1) {
    const idx = Math.floor(rng() * ROOM_CODE_ALPHABET.length);
    result += ROOM_CODE_ALPHABET[idx];
  }
  return result;
}

export function parseInviteCode(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const queryMatch = trimmed.match(/[?&](?:room|code|startapp)=([A-Za-z0-9]{6})(?:[&#]|$)/i);
  if (queryMatch) {
    return queryMatch[1].toUpperCase();
  }
  const stripped = trimmed.toUpperCase().replace(/[\s-]/g, '');
  if (/^[A-Z0-9]{6}$/.test(stripped)) {
    return stripped;
  }
  return null;
}

export function clampSpyCount(playerCount: number, requestedSpies: number): number {
  const maxAllowed = Math.max(1, Math.floor((playerCount - 1) / 2));
  return Math.min(Math.max(1, requestedSpies), Math.min(3, maxAllowed));
}

export function validateRoomSettings(settings: RoomSettings): string | null {
  if (settings.name.trim().length < 2) {
    return 'نام اتاق باید حداقل ۲ کاراکتر باشد.';
  }
  if (settings.name.trim().length > 36) {
    return 'نام اتاق نباید بیش از ۳۶ کاراکتر باشد.';
  }
  if (settings.maxPlayers < 3 || settings.maxPlayers > 12) {
    return 'تعداد بازیکنان باید بین ۳ تا ۱۲ نفر باشد.';
  }
  if (settings.durationMinutes < 2 || settings.durationMinutes > 15) {
    return 'زمان بازی باید بین ۲ تا ۱۵ دقیقه باشد.';
  }
  const clampedSpies = clampSpyCount(settings.maxPlayers, settings.spyCount);
  if (settings.spyCount !== clampedSpies) {
    return `برای ${settings.maxPlayers} بازیکن، حداکثر ${clampedSpies} جاسوس مجاز است.`;
  }
  return null;
}

export function pickWordAndCategory(
  category: WordCategoryId,
  rng: () => number = Math.random,
): { categoryId: WordCategoryId; categoryLabel: string; word: string; clueWord: string | null } {
  const pool =
    category === 'random'
      ? WORD_CATEGORIES
      : WORD_CATEGORIES.filter((item) => item.id === category);
  const chosenCategory = pool[Math.floor(rng() * pool.length)] ?? WORD_CATEGORIES[0];
  const word = chosenCategory.words[Math.floor(rng() * chosenCategory.words.length)] ?? chosenCategory.words[0];
  const clueWord = chosenCategory.clues[word] ?? null;
  return {
    categoryId: chosenCategory.id,
    categoryLabel: chosenCategory.labelFa,
    word,
    clueWord,
  };
}

/**
 * Assigns roles confidentially. In production, this runs strictly inside a
 * Cloudflare Durable Object and only each player's own record is sent back.
 */
export function assignRoles(
  players: Pick<Player, 'id'>[],
  spyCount: number,
  includeInspector: boolean,
  secretWord: string,
  categoryLabel: string,
  clueWord: string | null,
  rng: () => number = Math.random,
): {
  assignments: Record<string, PrivateRoleAssignment>;
  spyIds: string[];
  inspectorId: string | null;
} {
  if (players.length < 3) {
    throw new Error('حداقل ۳ بازیکن برای شروع عملیات نیاز است.');
  }

  const effectiveSpies = clampSpyCount(players.length, spyCount);
  const shuffledIds = players.map((p) => p.id);
  for (let i = shuffledIds.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledIds[i], shuffledIds[j]] = [shuffledIds[j], shuffledIds[i]];
  }

  const spyIds = shuffledIds.slice(0, effectiveSpies);
  const canHaveInspector = includeInspector && players.length - effectiveSpies >= 2;
  const inspectorId = canHaveInspector ? shuffledIds[effectiveSpies] : null;

  const assignments: Record<string, PrivateRoleAssignment> = {};
  for (const player of players) {
    const isSpy = spyIds.includes(player.id);
    const isInspector = inspectorId === player.id;
    const role: SecretRole = isSpy ? 'spy' : isInspector ? 'inspector' : 'civilian';
    assignments[player.id] = {
      playerId: player.id,
      role,
      secretWord: isSpy ? null : secretWord,
      categoryLabel,
      clueWord: isInspector ? clueWord : null,
    };
  }

  return { assignments, spyIds, inspectorId };
}

export function tallyVotes(votes: Record<string, string>): VoteTally {
  const counts: Record<string, number> = {};
  let skipCount = 0;
  let totalVotes = 0;

  for (const target of Object.values(votes)) {
    totalVotes += 1;
    if (target === 'skip') {
      skipCount += 1;
    } else {
      counts[target] = (counts[target] ?? 0) + 1;
    }
  }

  let topPlayerId: string | null = null;
  let topCount = 0;
  let tied = false;

  for (const [playerId, count] of Object.entries(counts)) {
    if (count > topCount) {
      topCount = count;
      topPlayerId = playerId;
      tied = false;
    } else if (count === topCount && count > 0) {
      tied = true;
    }
  }

  if (topCount === 0 || skipCount >= topCount) {
    return {
      counts,
      skipCount,
      totalVotes,
      eliminatedPlayerId: null,
      isTie: topCount > 0 && skipCount === topCount,
    };
  }

  return {
    counts,
    skipCount,
    totalVotes,
    eliminatedPlayerId: tied ? null : topPlayerId,
    isTie: tied,
  };
}

export function resolveVoteWinner(
  tally: VoteTally,
  spyIds: string[],
): { winningTeam: WinningTeam; reason: 'spy_caught' | 'wrong_accusation' | 'tie' } {
  if (!tally.eliminatedPlayerId) {
    return { winningTeam: 'spies', reason: 'tie' };
  }
  if (spyIds.includes(tally.eliminatedPlayerId)) {
    return { winningTeam: 'civilians', reason: 'spy_caught' };
  }
  return { winningTeam: 'spies', reason: 'wrong_accusation' };
}

export function normalizePersianWord(word: string): string {
  return word
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ');
}

export function checkSpyWordGuess(guess: string, secretWord: string): boolean {
  const g = normalizePersianWord(guess);
  const s = normalizePersianWord(secretWord);
  if (!g || !s) return false;
  return g === s;
}

export const ACCOUNT_MAX_LEVEL = 30;

export function accountLevelThreshold(level: number): number {
  const safeLevel = Math.max(1, Math.min(ACCOUNT_MAX_LEVEL, Math.floor(level)));
  // Non-linear RPG progression: L1->2 = 300, L2->3 = 420, L3->4 = 560, smooth scaling
  return Math.round(220 + safeLevel * 80 + Math.pow(safeLevel - 1, 2) * 20);
}

export function getAccountLevelRewardCoins(level: number): number {
  return 120 + Math.max(0, level - 1) * 35;
}

export function getRankTitleForLevel(level: number): string {
  if (level >= 25) return 'افسانه لیمو';
  if (level >= 18) return 'معمار سایه‌ها';
  if (level >= 12) return 'فرمانده اطلاعات';
  if (level >= 8) return 'بازرس ارشد';
  if (level >= 5) return 'مأمور میدانی';
  if (level >= 2) return 'تحلیل‌گر رمز';
  return 'مأمور تازه‌وارد';
}

export function calculateLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
  rankTitle: string;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  let level = 1;
  let remaining = safeXp;

  while (level < ACCOUNT_MAX_LEVEL) {
    const needed = accountLevelThreshold(level);
    if (remaining >= needed) {
      remaining -= needed;
      level += 1;
    } else {
      break;
    }
  }

  const nextLevelXp = accountLevelThreshold(level);
  const currentLevelXp = level >= ACCOUNT_MAX_LEVEL ? nextLevelXp : remaining;
  const progressPercent = level >= ACCOUNT_MAX_LEVEL ? 100 : Math.min(100, Math.round((currentLevelXp / nextLevelXp) * 100));

  return {
    level,
    currentLevelXp,
    nextLevelXp,
    progressPercent,
    rankTitle: getRankTitleForLevel(level),
  };
}

export function calculateMatchRewards(params: {
  userWon: boolean;
  userRole: SecretRole;
  userCorrectVote: boolean;
  mode: GameModeId;
  spyGuessedWord?: boolean;
}): { xpEarned: number; scoreDelta: number } {
  const modeMultiplier = params.mode === 'public' ? 1.25 : params.mode === 'duel' ? 1.15 : 1;
  const baseXp = params.userWon ? 140 : 45;
  const roleBonus = params.userRole === 'spy' && params.userWon ? 45 : 0;
  const guessBonus = params.spyGuessedWord && params.userWon ? 40 : 0;
  const voteBonus = params.userCorrectVote ? 30 : 0;

  const xpEarned = Math.round((baseXp + roleBonus + guessBonus + voteBonus) * modeMultiplier);
  const scoreDelta = params.userWon
    ? Math.round((32 + (params.userRole === 'spy' ? 14 : 6)) * modeMultiplier)
    : -12;

  return { xpEarned, scoreDelta };
}

export function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
