import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OPERATIVES,
  OPERATIVE_MAP,
  SpyGameEngine,
  applyMatchProgression,
  applyOperativeMatchOutcome,
  claimDailyMission,
  createInitialOperativesRoster,
  cumulativeXpForOperativeLevel,
  evaluateMatchRating,
  getDivisionForMmr,
  getOperativeLevelInfo,
  isOperativeUnlocked,
  operativeXpThresholdForLevel,
  unlockOperativeWithCoins,
} from './index';
import { createSeededRng } from '../rules';
import { INITIAL_USER_PROFILE } from '../../services/demoData';
import type { Player, RoomState } from '../../types/game';

function createFixtureRoom(): { room: RoomState; players: Player[] } {
  const players: Player[] = [
    { id: 'u1', name: 'آرش', avatar: '', level: 3, isHost: true, isReady: true, isCurrentUser: true, status: 'active' },
    { id: 'b1', name: 'سارا', avatar: '', level: 4, isHost: false, isReady: true, isCurrentUser: false, isBot: true, status: 'active' },
    { id: 'b2', name: 'کیان', avatar: '', level: 5, isHost: false, isReady: true, isCurrentUser: false, isBot: true, status: 'active' },
    { id: 'b3', name: 'نیلوفر', avatar: '', level: 2, isHost: false, isReady: true, isCurrentUser: false, isBot: true, status: 'active' },
  ];
  const room: RoomState = {
    code: 'LM4821',
    settings: {
      name: 'آزمایش موتور',
      isPrivate: false,
      maxPlayers: 4,
      mode: 'classic',
      category: 'locations',
      durationMinutes: 5,
      spyCount: 1,
      includeInspector: true,
      anonymousNames: false,
    },
    players,
    createdAt: '2026-01-01T00:00:00.000Z',
    phase: 'lobby',
  };
  return { room, players };
}

test('14-agent roster (7 female + 7 male) has unique visuals, abilities, and dual unlock gating', () => {
  assert.equal(OPERATIVES.length, 14);
  const females = OPERATIVES.filter((op) => op.gender === 'female');
  const males = OPERATIVES.filter((op) => op.gender === 'male');
  assert.equal(females.length, 7);
  assert.equal(males.length, 7);

  const imagePortraits = OPERATIVES.map((op) => op.portrait).filter(Boolean);
  assert.equal(imagePortraits.length, 14, 'all 14 operatives must have generated portrait files');
  assert.equal(new Set(imagePortraits).size, 14, 'every image portrait must be unique');

  assert.equal(isOperativeUnlocked(OPERATIVE_MAP.cipher, { xp: 0, wins: 0, spyWins: 0, mmr: 1000 }), true);
  assert.equal(isOperativeUnlocked(OPERATIVE_MAP.sentinel, { xp: 0, wins: 0, spyWins: 0, mmr: 1000 }), true);
  assert.equal(isOperativeUnlocked(OPERATIVE_MAP.ghost, { xp: 500, wins: 5, spyWins: 1, mmr: 1100 }), false);
  assert.equal(isOperativeUnlocked(OPERATIVE_MAP.ghost, { xp: 2000, wins: 5, spyWins: 1, mmr: 1100 }), true);
  assert.equal(
    isOperativeUnlocked(OPERATIVE_MAP.dorsa, { xp: 0, wins: 0, spyWins: 0, mmr: 1000, unlockedOperativeIds: ['dorsa'] }),
    true,
  );
  assert.equal(isOperativeUnlocked(OPERATIVE_MAP.vega, { xp: 100, wins: 10, spyWins: 2, mmr: 1500 }), true);
});

test('operative mastery rises on wins, applies one-strike demotion shield, and demotes on second loss', () => {
  const startXp = cumulativeXpForOperativeLevel(3) + 10;
  const startProgress = {
    id: 'cipher' as const,
    level: 3,
    xp: startXp,
    wins: 8,
    losses: 2,
    streak: 1,
    bestStreak: 3,
    demotionShield: true,
  };

  // First loss past level floor triggers one-strike demotion protection (saved at L3 floor)
  const savedLoss = applyOperativeMatchOutcome(startProgress, { won: false, xpDelta: -120 });
  assert.equal(savedLoss.demotionSaved, true);
  assert.equal(savedLoss.demotionWarning, true);
  assert.equal(savedLoss.demoted, false);
  assert.equal(savedLoss.after.level, 3);
  assert.equal(savedLoss.next.demotionShield, false);
  assert.equal(savedLoss.next.streak, 0);
  assert.equal(savedLoss.next.losses, 3);

  // Second loss with shield spent actually demotes from L3 -> L2 and restores shield
  const demotedLoss = applyOperativeMatchOutcome(savedLoss.next, { won: false, xpDelta: -120 });
  assert.equal(demotedLoss.demoted, true);
  assert.equal(demotedLoss.after.level, 2);
  assert.equal(demotedLoss.next.demotionShield, true);
  assert.equal(demotedLoss.next.losses, 4);

  // Big win from near threshold should promote upward
  const needed = operativeXpThresholdForLevel(2);
  const nearPromoted = { ...demotedLoss.next, xp: cumulativeXpForOperativeLevel(2) + needed - 30 };
  const won = applyOperativeMatchOutcome(nearPromoted, { won: true, xpDelta: 140 });
  assert.equal(won.leveledUp, true);
  assert.equal(won.after.level, 3);
  assert.equal(won.next.streak, 1);

  // Cannot drop below level 1 / 0 XP
  const floor = applyOperativeMatchOutcome(
    { id: 'sentinel', level: 1, xp: 10, wins: 0, losses: 0, streak: 0, bestStreak: 0, demotionShield: false },
    { won: false, xpDelta: -500 },
  );
  assert.equal(floor.next.level, 1);
  assert.equal(floor.next.xp, 0);
  assert.equal(getOperativeLevelInfo('sentinel', 0).level, 1);
});

test('applyMatchProgression, daily mission claim/rotation, and coin unlock economy', () => {
  // Claim initial daily mission from xp: 1240 (exact L4 floor) -> grants 110 coins and rotates mission
  const claimed = claimDailyMission(INITIAL_USER_PROFILE);
  assert.ok(claimed !== null);
  assert.equal(claimed.leveledUp, false);
  assert.equal(claimed.coinsEarned, 110);
  assert.equal(claimed.nextProfile.dailyMission.progress, 0);
  assert.notEqual(claimed.nextProfile.dailyMission.id, INITIAL_USER_PROFILE.dailyMission.id);

  // Claiming when crossing L3->L4 threshold (1200 + 180 >= 1240) awards level-up coin bonus
  const leveledClaim = claimDailyMission({ ...INITIAL_USER_PROFILE, xp: 1200 });
  assert.ok(leveledClaim !== null);
  assert.equal(leveledClaim.leveledUp, true);
  assert.equal(leveledClaim.newLevel, 4);
  assert.ok(leveledClaim.coinsEarned > 110, 'level-up bonus coins must be included');

  // Unlock a locked operative with coins (insufficient then sufficient)
  const poorAttempt = unlockOperativeWithCoins({ ...INITIAL_USER_PROFILE, coins: 100 }, 'tara');
  assert.ok('error' in poorAttempt);

  const richAttempt = unlockOperativeWithCoins({ ...INITIAL_USER_PROFILE, coins: 1000 }, 'tara');
  assert.ok('nextProfile' in richAttempt);
  if ('nextProfile' in richAttempt) {
    assert.equal(richAttempt.cost, 750);
    assert.equal(richAttempt.nextProfile.coins, 250);
    assert.equal(richAttempt.nextProfile.unlockedOperativeIds.includes('tara'), true);
  }

  // End-of-match progression updates XP, coins, achievements, history, and daily mission
  const prog = applyMatchProgression(claimed.nextProfile, {
    userWon: true,
    userRole: 'spy',
    userCorrectVote: true,
    mode: 'public',
    spyGuessedWord: true,
    questionsAsked: 2,
    secretWord: 'فرودگاه بین‌المللی',
    roomCode: 'LM4821',
  });
  assert.ok(prog.outcome.coinsEarned > 0);
  assert.ok(prog.nextProfile.coins > claimed.nextProfile.coins);
  assert.equal(prog.nextProfile.history.length, claimed.nextProfile.history.length + 1);
  assert.equal(prog.nextProfile.spyWins, claimed.nextProfile.spyWins + 1);
});

test('competitive MMR engine calculates win/loss deltas, divisions, and loss shield mitigation', () => {
  const roster = createInitialOperativesRoster();
  assert.equal(getDivisionForMmr(950).id, 'bronze');
  assert.equal(getDivisionForMmr(1150).id, 'silver');
  assert.equal(getDivisionForMmr(1250).id, 'gold');
  assert.equal(getDivisionForMmr(1900).id, 'obsidian');

  const winOutcome = evaluateMatchRating({
    currentMmr: 1190,
    opponentAvgMmr: 1240,
    operativeId: 'ghost',
    operativeProgress: roster.ghost,
    userWon: true,
    userRole: 'spy',
    userCorrectVote: false,
    mode: 'public',
    currentStreak: 2,
    spyGuessedWord: true,
  });
  assert.ok(winOutcome.mmrDelta > 25);
  assert.equal(winOutcome.promoted, true);
  assert.equal(winOutcome.divisionAfter.id, 'gold');
  assert.ok(winOutcome.operativeXpDelta > 150);

  const rawLoss = evaluateMatchRating({
    currentMmr: 1300,
    operativeId: 'cipher',
    operativeProgress: { ...roster.cipher, xp: 100, level: 1 },
    userWon: false,
    userRole: 'civilian',
    userCorrectVote: false,
    mode: 'classic',
    currentStreak: 0,
    activeLossShieldPercent: 0,
  });

  const shieldedLoss = evaluateMatchRating({
    currentMmr: 1300,
    operativeId: 'velvet',
    operativeProgress: { ...roster.velvet, xp: 100, level: 1 },
    userWon: false,
    userRole: 'civilian',
    userCorrectVote: false,
    mode: 'classic',
    currentStreak: 0,
    activeLossShieldPercent: 50,
  });

  assert.ok(shieldedLoss.mmrDelta > rawLoss.mmrDelta, 'shielded loss must lose strictly fewer MMR points');
  assert.equal(shieldedLoss.shieldMitigated, true);
  assert.ok(shieldedLoss.operativeXpDelta < 0);
});

test('SpyGameEngine runs full extensible lifecycle, abilities, and custom role registration', () => {
  const engine = new SpyGameEngine();
  engine.registerRole({
    id: 'double_agent',
    labelFa: 'مأمور دوچهره',
    labelEn: 'DOUBLE AGENT',
    team: 'spies',
    knowsSecretWord: true,
    canGuessWord: true,
    receivesClueWord: false,
  });
  assert.equal(engine.getRole('double_agent').team, 'spies');
  assert.equal(engine.listRoles().length, 4);

  const { room, players } = createFixtureRoom();
  const rng = createSeededRng(101);
  let match = engine.createMatch({
    room,
    currentUserId: 'u1',
    timestamp: '۲۰:۰۰',
    rng,
  });

  // Trigger ghost ability (adds timer bonus + shield)
  const beforeTime = match.remainingSeconds;
  const abilityRun = engine.dispatch(
    match,
    players,
    { type: 'USE_ABILITY', actorId: 'u1', operativeId: 'ghost', operativeLevel: 3 },
    rng,
  );
  match = abilityRun.match;
  assert.ok(match.remainingSeconds > beforeTime);
  assert.equal(match.abilityState?.used, true);
  assert.ok((match.abilityState?.activeLossShieldPercent ?? 0) > 0);
  assert.equal(abilityRun.events[0]?.type, 'ability:triggered');

  // Cannot use ability twice in the same match
  const secondRun = engine.dispatch(
    match,
    players,
    { type: 'USE_ABILITY', actorId: 'u1', operativeId: 'ghost', operativeLevel: 3 },
    rng,
  );
  assert.equal(secondRun.events[0]?.type, 'ability:triggered');
  if (secondRun.events[0]?.type === 'ability:triggered') {
    assert.equal(secondRun.events[0].payload.success, false);
  }

  // Ask question advances turn
  const qRun = engine.dispatch(match, players, {
    type: 'ASK_QUESTION',
    actorId: 'u1',
    actorName: 'آرش',
    question: 'جاش کجاست؟',
    timestamp: '۲۰:۰۱',
  });
  match = qRun.match;
  assert.equal(match.turns.length, 1);
  assert.equal(match.currentAskerIndex, 1);

  // Vote correctly catches spy
  const spyId = match._demoSecret!.spyIds[0];
  const votes: Record<string, string> = { u1: spyId, b1: spyId, b2: spyId, b3: 'skip' };
  const voteRun = engine.dispatch(match, players, {
    type: 'SUBMIT_VOTE',
    votes,
    actorId: 'u1',
    targetPlayerId: spyId,
    mode: 'classic',
  });
  assert.equal(voteRun.match.result?.winningTeam, 'civilians');
  assert.equal(voteRun.match.result?.reason, 'spy_caught');
});
