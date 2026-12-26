import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignRoles,
  calculateLevelFromXp,
  calculateMatchRewards,
  checkSpyWordGuess,
  clampSpyCount,
  createSeededRng,
  formatCountdown,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  parseInviteCode,
  resolveVoteWinner,
  tallyVotes,
  validateRoomSettings,
} from './rules';

test('room code normalization, validation, and invite parsing', () => {
  assert.equal(normalizeRoomCode('ab-12 c34'), 'AB12C3');
  assert.equal(isValidRoomCode('LM4821'), true);
  assert.equal(isValidRoomCode('LM48'), false);
  assert.equal(parseInviteCode('https://limoo-spy.example/?room=spy907'), 'SPY907');
  assert.equal(parseInviteCode('VP7742'), 'VP7742');
  assert.equal(parseInviteCode('invalid'), null);

  const generated = generateRoomCode(createSeededRng(42));
  assert.equal(isValidRoomCode(generated), true);
});

test('spy count clamping and room settings validation', () => {
  assert.equal(clampSpyCount(3, 2), 1);
  assert.equal(clampSpyCount(6, 2), 2);
  assert.equal(clampSpyCount(10, 5), 3);

  assert.ok(
    validateRoomSettings({
      name: 'ا',
      isPrivate: true,
      maxPlayers: 6,
      mode: 'classic',
      category: 'locations',
      durationMinutes: 6,
      spyCount: 1,
      includeInspector: true,
      anonymousNames: false,
    }),
  );

  assert.equal(
    validateRoomSettings({
      name: 'اتاق آزمایشی',
      isPrivate: true,
      maxPlayers: 6,
      mode: 'classic',
      category: 'locations',
      durationMinutes: 6,
      spyCount: 1,
      includeInspector: true,
      anonymousNames: false,
    }),
    null,
  );
});

test('assignRoles enforces exact counts and hides word from spies only', () => {
  const players = [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }, { id: 'p5' }, { id: 'p6' }];
  const { assignments, spyIds, inspectorId } = assignRoles(
    players,
    2,
    true,
    'فرودگاه بین‌المللی',
    'مکان‌های مخفی',
    'سفر و کنترل گذرنامه',
    createSeededRng(101),
  );

  assert.equal(spyIds.length, 2);
  assert.ok(inspectorId !== null);
  assert.equal(spyIds.includes(inspectorId), false);

  for (const spyId of spyIds) {
    assert.equal(assignments[spyId].role, 'spy');
    assert.equal(assignments[spyId].secretWord, null);
  }

  assert.equal(assignments[inspectorId].role, 'inspector');
  assert.equal(assignments[inspectorId].secretWord, 'فرودگاه بین‌المللی');
  assert.equal(assignments[inspectorId].clueWord, 'سفر و کنترل گذرنامه');
});

test('vote tallying handles majority, ties, and skip votes', () => {
  const majority = tallyVotes({ p1: 'p3', p2: 'p3', p3: 'p1', p4: 'skip' });
  assert.equal(majority.eliminatedPlayerId, 'p3');
  assert.equal(majority.isTie, false);
  assert.equal(resolveVoteWinner(majority, ['p3']).winningTeam, 'civilians');
  assert.equal(resolveVoteWinner(majority, ['p1']).winningTeam, 'spies');

  const tie = tallyVotes({ p1: 'p2', p2: 'p1', p3: 'p2', p4: 'p1' });
  assert.equal(tie.eliminatedPlayerId, null);
  assert.equal(tie.isTie, true);
  assert.equal(resolveVoteWinner(tie, ['p2']).winningTeam, 'spies');

  const skipped = tallyVotes({ p1: 'skip', p2: 'skip', p3: 'p4' });
  assert.equal(skipped.eliminatedPlayerId, null);
});

test('Persian word normalization matches spy guesses reliably', () => {
  assert.equal(checkSpyWordGuess('فرودگاه بین المللی', 'فرودگاه بین‌المللی'), true);
  assert.equal(checkSpyWordGuess('سفارت خانه', 'سفارتخانه'), false);
  assert.equal(checkSpyWordGuess('كافه روف تاپ', 'کافه روف‌تاپ'), true);
});

test('non-linear XP leveling, coin bonuses, match rewards, and countdown formatting', () => {
  // L1->L2 = 300, L2->L3 = 400 (cumul 700), L3->L4 = 540 (cumul 1240)
  const lvl = calculateLevelFromXp(970);
  assert.equal(lvl.level, 3);
  assert.equal(lvl.currentLevelXp, 270);
  assert.equal(lvl.nextLevelXp, 540);
  assert.equal(lvl.progressPercent, 50);

  const l1 = calculateLevelFromXp(0);
  const l30 = calculateLevelFromXp(999999);
  assert.equal(l1.level, 1);
  assert.equal(l30.level, 30);
  assert.equal(l30.progressPercent, 100);

  const spyWin = calculateMatchRewards({
    userWon: true,
    userRole: 'spy',
    userCorrectVote: false,
    mode: 'public',
    spyGuessedWord: true,
  });
  assert.ok(spyWin.xpEarned > 200);
  assert.ok(spyWin.scoreDelta > 0);

  assert.equal(formatCountdown(125), '02:05');
  assert.equal(formatCountdown(-4), '00:00');
});
