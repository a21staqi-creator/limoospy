import type { ActiveMatch, ChatMessage, MatchResult, Player, RoomState } from '../../types/game';
import {
  assignRoles,
  checkSpyWordGuess,
  pickWordAndCategory,
  resolveVoteWinner,
  tallyVotes,
} from '../rules';
import { executeOperativeAbility } from './abilities';
import type {
  EngineCommand,
  EngineDispatchOutput,
  EngineEvent,
  MatchAbilityState,
  RolePlugin,
} from './types';

/**
 * Default extensible Role Registry.
 * New custom roles (e.g. "saboteur", "jester", "double_agent") can be registered
 * at runtime or in server startup without modifying core UI or reducer code.
 */
const DEFAULT_ROLES: RolePlugin[] = [
  {
    id: 'civilian',
    labelFa: 'شهروند',
    labelEn: 'CIVILIAN',
    team: 'civilians',
    knowsSecretWord: true,
    canGuessWord: false,
    receivesClueWord: false,
  },
  {
    id: 'inspector',
    labelFa: 'بازرس ویژه',
    labelEn: 'INSPECTOR',
    team: 'civilians',
    knowsSecretWord: true,
    canGuessWord: false,
    receivesClueWord: true,
  },
  {
    id: 'spy',
    labelFa: 'جاسوس',
    labelEn: 'SPY',
    team: 'spies',
    knowsSecretWord: false,
    canGuessWord: true,
    receivesClueWord: false,
  },
];

export function createInitialAbilityState(): MatchAbilityState {
  return {
    used: false,
    activeLossShieldPercent: 0,
    revealedSafePlayerIds: [],
    flaggedSuspectPlayerIds: [],
    intelLogs: [],
  };
}

export class SpyGameEngine {
  private readonly roles = new Map<string, RolePlugin>();

  constructor(initialRoles: RolePlugin[] = DEFAULT_ROLES) {
    for (const role of initialRoles) {
      this.roles.set(role.id, role);
    }
  }

  registerRole(role: RolePlugin): this {
    this.roles.set(role.id, role);
    return this;
  }

  getRole(roleId: string): RolePlugin {
    return this.roles.get(roleId) ?? DEFAULT_ROLES[0];
  }

  listRoles(): RolePlugin[] {
    return Array.from(this.roles.values());
  }

  createMatch(params: {
    room: RoomState;
    currentUserId: string;
    timestamp: string;
    rng?: () => number;
  }): ActiveMatch {
    const rng = params.rng ?? Math.random;
    const picked = pickWordAndCategory(params.room.settings.category, rng);
    const assigned = assignRoles(
      params.room.players,
      params.room.settings.spyCount,
      params.room.settings.includeInspector,
      picked.word,
      picked.categoryLabel,
      picked.clueWord,
      rng,
    );
    const myAssignment =
      assigned.assignments[params.currentUserId] ??
      assigned.assignments[params.room.players[0].id];
    const durationSeconds = params.room.settings.durationMinutes * 60;
    const introBot = params.room.players.find((p) => !p.isCurrentUser);

    const messages: ChatMessage[] = [
      {
        id: 'sys-start',
        senderId: 'system',
        senderName: 'سیستم',
        text: `دور ۱ شروع شد · موضوع: ${picked.categoryLabel}`,
        timestamp: params.timestamp,
        kind: 'system',
      },
    ];

    if (introBot) {
      messages.push({
        id: `intro-${Date.now()}`,
        senderId: introBot.id,
        senderName: introBot.name,
        senderAvatar: introBot.avatar,
        text: 'سلام بچه‌ها! حواستون جمع باشه، حس می‌کنم جاسوس بینمونه 👀',
        timestamp: params.timestamp,
        kind: 'chat',
        reactions: { '👀': 2 },
      });
    }

    return {
      roomCode: params.room.code,
      mode: params.room.settings.mode,
      category: picked.categoryId,
      categoryLabel: picked.categoryLabel,
      startedAt: Date.now(),
      durationSeconds,
      remainingSeconds: durationSeconds,
      round: 1,
      currentAskerIndex: 0,
      currentTargetIndex: Math.min(1, params.room.players.length - 1),
      turns: [],
      messages,
      myAssignment,
      _demoSecret: {
        word: picked.word,
        spyIds: assigned.spyIds,
        inspectorId: assigned.inspectorId,
        assignments: assigned.assignments,
      },
      votes: {},
      userVotedTarget: null,
      result: null,
      abilityState: createInitialAbilityState(),
    };
  }

  /**
   * Pure command reducer — returns next match snapshot + emitted events.
   * Zero UI or side-effect dependencies so it can run on Cloudflare Durable Objects.
   */
  dispatch(
    match: ActiveMatch,
    players: Player[],
    command: EngineCommand,
    rng: () => number = Math.random,
  ): EngineDispatchOutput {
    const events: EngineEvent[] = [];
    const abilityState = match.abilityState ?? createInitialAbilityState();

    switch (command.type) {
      case 'TICK_TIMER': {
        if (match.result) return { match, events };
        const nextRemaining = Math.max(0, match.remainingSeconds - Math.max(1, command.seconds));
        if (nextRemaining === 0 && match.remainingSeconds > 0) {
          events.push({ type: 'timer:expired' });
        }
        return {
          match: { ...match, remainingSeconds: nextRemaining },
          events,
        };
      }

      case 'USE_ABILITY': {
        if (abilityState.used || match.result) {
          return {
            match,
            events: [
              {
                type: 'ability:triggered',
                payload: {
                  success: false,
                  abilityId: 'word_echo',
                  title: 'مهارت استفاده شده',
                  intelText: 'مهارت ویژه هر مأمور فقط یک بار در هر دست قابل استفاده است.',
                  error: 'ALREADY_USED',
                },
              },
            ],
          };
        }

        const result = executeOperativeAbility(command.operativeId, {
          match,
          players,
          actorId: command.actorId,
          operativeLevel: command.operativeLevel,
          rng,
        });

        const nextSafeIds = result.safePlayerId
          ? Array.from(new Set([...abilityState.revealedSafePlayerIds, result.safePlayerId]))
          : abilityState.revealedSafePlayerIds;
        const nextFlaggedIds = result.flaggedPlayerId
          ? Array.from(new Set([...abilityState.flaggedSuspectPlayerIds, result.flaggedPlayerId]))
          : abilityState.flaggedSuspectPlayerIds;
        const nextShield = Math.max(
          abilityState.activeLossShieldPercent,
          result.lossShieldPercent ?? 0,
        );
        const intelMessageId = `intel-${Date.now()}`;
        const intelMessage: ChatMessage = {
          id: intelMessageId,
          senderId: 'intel',
          senderName: result.title,
          text: `🔒 ${result.title}: ${result.intelText}`,
          timestamp: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
          kind: 'system',
        };

        events.push({ type: 'ability:triggered', payload: result });
        events.push({ type: 'chat:appended', messageId: intelMessageId });

        return {
          match: {
            ...match,
            remainingSeconds: match.remainingSeconds + (result.timeBonusSeconds ?? 0),
            messages: [...match.messages, intelMessage],
            abilityState: {
              used: true,
              activeLossShieldPercent: nextShield,
              revealedSafePlayerIds: nextSafeIds,
              flaggedSuspectPlayerIds: nextFlaggedIds,
              intelLogs: [...abilityState.intelLogs, result.intelText],
            },
          },
          events,
        };
      }

      case 'ASK_QUESTION': {
        if (players.length === 0) return { match, events };
        const nextAsker = (match.currentAskerIndex + 1) % players.length;
        const nextTarget = (nextAsker + 1) % players.length;
        const nextRound = nextAsker === 0 ? match.round + 1 : match.round;
        const msgId = `q-${Date.now()}`;
        const targetPlayer = players[match.currentTargetIndex % players.length];
        const nextMessages: ChatMessage[] = [
          ...match.messages,
          {
            id: msgId,
            senderId: command.actorId,
            senderName: command.actorName,
            senderAvatar: command.actorAvatar,
            isCurrentUser: true,
            text: command.question,
            timestamp: command.timestamp,
            kind: 'question',
          },
        ];

        events.push({ type: 'chat:appended', messageId: msgId });
        events.push({
          type: 'turn:advanced',
          round: nextRound,
          askerIndex: nextAsker,
          targetIndex: nextTarget,
        });

        return {
          match: {
            ...match,
            round: nextRound,
            currentAskerIndex: nextAsker,
            currentTargetIndex: nextTarget,
            turns: [
              ...match.turns,
              {
                id: `turn-${Date.now()}`,
                round: match.round,
                fromPlayerId: command.actorId,
                toPlayerId: targetPlayer?.id ?? command.actorId,
                question: command.question,
                answer: command.demoAnswer,
                timestamp: command.timestamp,
              },
            ],
            messages: nextMessages,
          },
          events,
        };
      }

      case 'SEND_CHAT': {
        const msgId = `chat-${Date.now()}`;
        events.push({ type: 'chat:appended', messageId: msgId });
        return {
          match: {
            ...match,
            messages: [
              ...match.messages,
              {
                id: msgId,
                senderId: command.actorId,
                senderName: command.actorName,
                senderAvatar: command.actorAvatar,
                isCurrentUser: true,
                text: command.text,
                timestamp: command.timestamp,
                kind: 'chat',
              },
            ],
          },
          events,
        };
      }

      case 'REACT_MESSAGE': {
        return {
          match: {
            ...match,
            messages: match.messages.map((msg) => {
              if (msg.id !== command.messageId) return msg;
              const nextReactions = { ...(msg.reactions ?? {}) };
              nextReactions[command.emoji] = (nextReactions[command.emoji] ?? 0) + 1;
              return { ...msg, reactions: nextReactions };
            }),
          },
          events,
        };
      }

      case 'SPY_GUESS': {
        if (!match._demoSecret) return { match, events };
        const correct = checkSpyWordGuess(command.guessedWord, match._demoSecret.word);
        const winningTeam = correct ? 'spies' : 'civilians';
        const result: MatchResult = {
          winningTeam,
          reason: correct ? 'spy_guessed_word' : 'spy_failed_guess',
          secretWord: match._demoSecret.word,
          categoryLabel: match.categoryLabel,
          guessedWord: command.guessedWord,
          spyIds: match._demoSecret.spyIds,
          inspectorId: match._demoSecret.inspectorId,
          eliminatedPlayerId: null,
          xpEarned: 0,
          scoreDelta: 0,
          durationSeconds: Math.max(12, match.durationSeconds - match.remainingSeconds),
          questionsAsked: match.turns.length,
          userCorrectVote: false,
          voteTally: { counts: {}, skipCount: 0, totalVotes: 0, eliminatedPlayerId: null, isTie: false },
          completedAt: new Date().toISOString(),
        };
        events.push({ type: 'match:finalized', result });
        return {
          match: { ...match, result },
          events,
        };
      }

      case 'SUBMIT_VOTE': {
        if (!match._demoSecret) return { match, events };
        const spyIds = match._demoSecret.spyIds;
        const tally = tallyVotes(command.votes);
        const outcome = resolveVoteWinner(tally, spyIds);
        const userCorrectVote = command.targetPlayerId !== 'skip' && spyIds.includes(command.targetPlayerId);

        const result: MatchResult = {
          winningTeam: outcome.winningTeam,
          reason: outcome.reason,
          secretWord: match._demoSecret.word,
          categoryLabel: match.categoryLabel,
          spyIds,
          inspectorId: match._demoSecret.inspectorId,
          eliminatedPlayerId: tally.eliminatedPlayerId,
          xpEarned: 0,
          scoreDelta: 0,
          durationSeconds: Math.max(15, match.durationSeconds - match.remainingSeconds),
          questionsAsked: match.turns.length,
          userCorrectVote,
          voteTally: tally,
          completedAt: new Date().toISOString(),
        };
        events.push({ type: 'match:finalized', result });
        return {
          match: { ...match, votes: command.votes, userVotedTarget: command.targetPlayerId, result },
          events,
        };
      }

      case 'FORCE_TIMEOUT': {
        if (!match._demoSecret) return { match, events };
        const result: MatchResult = {
          winningTeam: 'spies',
          reason: 'timeout',
          secretWord: match._demoSecret.word,
          categoryLabel: match.categoryLabel,
          spyIds: match._demoSecret.spyIds,
          inspectorId: match._demoSecret.inspectorId,
          eliminatedPlayerId: null,
          xpEarned: 0,
          scoreDelta: 0,
          durationSeconds: match.durationSeconds,
          questionsAsked: match.turns.length,
          userCorrectVote: false,
          voteTally: { counts: {}, skipCount: 0, totalVotes: 0, eliminatedPlayerId: null, isTie: false },
          completedAt: new Date().toISOString(),
        };
        events.push({ type: 'match:finalized', result });
        return {
          match: { ...match, remainingSeconds: 0, result },
          events,
        };
      }

      default:
        return { match, events };
    }
  }
}

export const defaultGameEngine = new SpyGameEngine();
