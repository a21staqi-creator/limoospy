import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  ActiveMatch,
  AppSettings,
  ChatMessage,
  GameModeId,
  MatchResult,
  Player,
  RoomSettings,
  RoomState,
  ScreenId,
  ToastItem,
  TelegramContextInfo,
  UserProfile,
} from './types/game';
import {
  calculateLevelFromXp,
  clampSpyCount,
  generateRoomCode,
} from './game/rules';
import {
  OPERATIVES,
  applyMatchProgression,
  claimDailyMission,
  defaultGameEngine,
  getOperativeById,
  getOperativeLevelInfo,
  unlockOperativeWithCoins,
  type OperativeId,
} from './game/engine';
import {
  AVATAR_LIST,
  DEMO_ANSWER_POOL,
  DEMO_BOT_NAMES,
  DEMO_CHAT_COMMENTS,
    getGameModeMeta,
} from './game/wordBank';
import {
  INITIAL_SETTINGS,
  INITIAL_USER_PROFILE,
} from './services/demoData';
import {
  loadAppSettings,
  loadUserProfile,
  resetDemoStorage,
  saveAppSettings,
  saveUserProfile,
} from './services/storage';
import { getTelegramContext, getTelegramInitData, registerTelegramGameAccount, triggerHaptic } from './services/telegram';
import { createRemoteRoom, getRemoteRoom, joinRemoteRoom, leaveRemoteRoom, setRemoteReady, startRemoteGame, getRemoteRole, getRemoteGame, submitRemoteVote, submitRemoteSpyGuess, getRemoteMessages, sendRemoteMessage, type RemoteRoom, type RemoteGameState } from './services/roomApi';
import { spyAudio } from './services/audio';
import { AppShell } from './components/layout/AppShell';
import { ToastStack } from './components/ui/Primitives';
import { SplashScreen } from './components/screens/SplashScreen';
import { HomeScreen } from './components/screens/HomeScreen';
import { GameModesScreen } from './components/screens/GameModesScreen';
import { CreateRoomScreen } from './components/screens/CreateRoomScreen';
import { JoinRoomScreen } from './components/screens/JoinRoomScreen';
import { MatchmakingScreen } from './components/screens/MatchmakingScreen';
import { LobbyScreen } from './components/screens/LobbyScreen';
import { RoleRevealScreen } from './components/screens/RoleRevealScreen';
import { GameplayScreen } from './components/screens/GameplayScreen';
import { VotingScreen } from './components/screens/VotingScreen';
import { ResultsScreen } from './components/screens/ResultsScreen';
import { ProfileScreen } from './components/screens/ProfileScreen';
import { LeaderboardScreen } from './components/screens/LeaderboardScreen';
import { OperativesScreen } from './components/screens/OperativesScreen';
import { SettingsScreen } from './components/screens/SettingsScreen';

function buildDemoPlayers(
  currentUser: UserProfile,
  desiredCount: number,
  anonymousNames: boolean,
): Player[] {
  const levelInfo = calculateLevelFromXp(currentUser.xp);
  const selectedOp = getOperativeById(currentUser.selectedOperativeId);
  const selectedOpProg = currentUser.operatives[selectedOp.id] ?? { xp: 0 };
  const selectedOpLevel = getOperativeLevelInfo(selectedOp.id, selectedOpProg.xp).level;
  const host: Player = {
    id: currentUser.id,
    name: anonymousNames ? 'سایه-01' : currentUser.username,
    avatar: selectedOp.portrait || currentUser.avatar || AVATAR_LIST[0],
    level: levelInfo.level,
    isHost: true,
    isReady: true,
    isCurrentUser: true,
    operativeId: selectedOp.id,
    operativeLevel: selectedOpLevel,
    status: 'active',
  };

  const botCount = Math.max(2, desiredCount - 1);
  const bots: Player[] = Array.from({ length: botCount }).map((_, idx) => {
    const rawName = DEMO_BOT_NAMES[idx % DEMO_BOT_NAMES.length];
    const matchedOp = OPERATIVES.find((o) => o.nameFa.startsWith(rawName));
    const botOp = matchedOp ?? OPERATIVES[(idx + 1) % OPERATIVES.length];
    return {
      id: `demo-bot-${idx + 1}`,
      name: anonymousNames ? `مأمور-${idx + 2}` : rawName,
      avatar: botOp.portrait || AVATAR_LIST[(idx + 1) % AVATAR_LIST.length],
      level: 2 + ((idx * 3) % 9),
      isHost: false,
      isReady: true,
      isCurrentUser: false,
      isBot: true,
      operativeId: botOp.id,
      operativeLevel: 1 + (idx % 5),
      status: 'active',
    };
  });

  return [host, ...bots];
}


function mapRemoteRoom(remote: RemoteRoom, profile: UserProfile, fallback?: RoomSettings): RoomState {
  const settings: RoomSettings = fallback ?? {
    name: `اتاق ${remote.code}`,
    isPrivate: remote.isPrivate,
    maxPlayers: remote.maxPlayers,
    mode: remote.mode,
    category: (remote.category || 'random') as RoomSettings['category'],
    durationMinutes: 5,
    spyCount: clampSpyCount(remote.maxPlayers, 1),
    includeInspector: true,
    anonymousNames: false,
  };
  return {
    code: remote.code,
    settings: { ...settings, maxPlayers: remote.maxPlayers, isPrivate: remote.isPrivate, category: (remote.category || settings.category) as RoomSettings['category'] },
    createdAt: new Date().toISOString(),
    phase: 'lobby',
    isRemote: true,
    players: remote.players.map((player) => ({
      id: player.id,
      name: player.displayName,
      avatar: AVATAR_LIST[player.seat % AVATAR_LIST.length],
      level: 1,
      isHost: player.isHost,
      isReady: player.isReady,
      isCurrentUser: player.id === profile.id,
      status: 'active' as const,
    })),
  };
}


function makeRemoteMatchResult(game: RemoteGameState, match: ActiveMatch): MatchResult | null {
  const result = game.result;
  if (!result) return null;
  const isSpy = match.myAssignment.role === 'spy';
  const won = (isSpy && result.winningTeam === 'spies') || (!isSpy && result.winningTeam === 'civilians');
  return {
    winningTeam: result.winningTeam,
    reason: result.reason,
    secretWord: result.secretWord,
    categoryLabel: match.myAssignment.categoryLabel,
    guessedWord: result.guessedWord || undefined,
    spyIds: result.spyIds,
    inspectorId: null,
    eliminatedPlayerId: result.eliminatedPlayerId,
    xpEarned: won ? 20 : 5,
    scoreDelta: 0,
    durationSeconds: Math.max(0, result.completedAt - game.startedAt),
    questionsAsked: 0,
    userCorrectVote: false,
    voteTally: {
      counts: {},
      skipCount: 0,
      totalVotes: game.voteCount,
      eliminatedPlayerId: result.eliminatedPlayerId,
      isTie: result.reason === 'tie',
    },
    completedAt: new Date(result.completedAt * 1000).toISOString(),
  };
}

function createServerBackedMatch(room: RoomState, profile: UserProfile, assignment: Awaited<ReturnType<typeof getRemoteRole>>): ActiveMatch {
  const created = defaultGameEngine.createMatch({ room, currentUserId: profile.id, timestamp: nowTimeFa() });
  created.myAssignment = {
    playerId: profile.id,
    role: assignment.role,
    secretWord: assignment.secretWord,
    categoryLabel: assignment.categoryLabel,
  };
  delete created._demoSecret;
  created.remoteGameStatus = 'discussion';
  created.remoteVoteCount = 0;
  created.remoteHasVoted = false;
  return created;
}

function nowTimeFa(): string {
  return new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const [telegramInfo, setTelegramInfo] = useState<TelegramContextInfo>(() => getTelegramContext());

  const initialScreen = useMemo<ScreenId>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('screen') === 'profile') return 'profile';
      if (params.get('autostart') === '1') return 'home';
      if (params.get('room')) return 'join_room';
    }
    return 'splash';
  }, []);

  const [screen, setScreen] = useState<ScreenId>(initialScreen);
  const [profile, setProfile] = useState<UserProfile>(() => {
    // Telegram's verified numeric user ID is the account key. Display names
    // are intentionally chosen by the player in the profile screen.
    const loaded = loadUserProfile(telegramInfo.telegramUserId);
    return telegramInfo.telegramUserId
      ? { ...loaded, id: telegramInfo.telegramUserId }
      : loaded;
  });
  const [settings, setSettings] = useState<AppSettings>(() => loadAppSettings());
  const [selectedMode, setSelectedMode] = useState<GameModeId>('classic');
  const [matchmakingAnon, setMatchmakingAnon] = useState(false);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [match, setMatch] = useState<ActiveMatch | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const remoteResultApplied = useRef<string | null>(null);

  // Telegram can inject its WebApp bridge after React starts. Retry briefly
  // rather than freezing an unauthenticated first render for the whole session.
  useEffect(() => {
    let stopped = false;
    let interval: number | undefined;
    const refreshTelegramContext = () => {
      const next = getTelegramContext();
      if (next.isTelegram && next.telegramUserId && getTelegramInitData()) {
        setTelegramInfo(next);
        stopped = true;
        if (interval !== undefined) window.clearInterval(interval);
      }
    };
    refreshTelegramContext();
    interval = window.setInterval(() => { if (!stopped) refreshTelegramContext(); }, 250);
    const timeout = window.setTimeout(() => {
      stopped = true;
      if (interval !== undefined) window.clearInterval(interval);
    }, 12000);
    return () => {
      stopped = true;
      if (interval !== undefined) window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, []);

  useEffect(() => {
    saveUserProfile(profile);
  }, [profile]);

  useEffect(() => {
    saveAppSettings(settings);
    spyAudio.setEnabled(settings.soundEffects);
  }, [settings]);

  useEffect(() => {
    document.body.dataset.state =
      screen === 'splash'
        ? 'title'
        : screen === 'gameplay' || screen === 'voting' || screen === 'role_reveal'
          ? 'playing'
          : screen === 'results'
            ? 'gameover'
            : 'menu';
  }, [screen]);

  const notify = useCallback(
    (title: string, description?: string, tone: ToastItem['tone'] = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, description, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3000);
    },
    [],
  );

  // Live countdown timer during active gameplay
  useEffect(() => {
    if (screen !== 'gameplay' || !match || match.result) return undefined;
    const interval = window.setInterval(() => {
      setMatch((prev) => {
        if (!prev || prev.result) return prev;
        if (prev.remainingSeconds <= 1) {
          return { ...prev, remainingSeconds: 0 };
        }
        return { ...prev, remainingSeconds: prev.remainingSeconds - 1 };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [screen, match?.result]);

  const handleCreateRoom = useCallback(
    async (roomSettings: RoomSettings) => {
      if (!telegramInfo.isTelegram) {
        notify('ورود آنلاین لازم است', 'برای ساخت اتاق واقعی، بازی را از داخل مینی‌اپ تلگرام باز کنید.', 'warning');
        return;
      }
      if (profile.username.trim() === INITIAL_USER_PROFILE.username) {
        notify('اول نام نمایشی را انتخاب کن', 'از بخش پروفایل یک نام دلخواه ثبت کن، سپس اتاق بساز.', 'warning');
        setScreen('profile');
        return;
      }
      if (roomSettings.mode !== 'classic') {
        notify('این حالت هنوز آنلاین نشده', 'فعلاً فقط اتاق کلاسیک آنلاین فعال است.', 'warning');
        return;
      }
      try {
        if (!getTelegramInitData()) throw new Error('اطلاعات ورود تلگرام در دسترس نیست؛ مینی‌اپ را دوباره باز کنید.');
        await registerTelegramGameAccount(profile.username);
        const maxPlayers = Math.min(10, Math.max(4, roomSettings.maxPlayers));
        const remote = await createRemoteRoom(maxPlayers, roomSettings.isPrivate, roomSettings.category);
        setRoom(mapRemoteRoom(remote, profile, { ...roomSettings, maxPlayers }));
        spyAudio.click();
        triggerHaptic('light');
        notify('اتاق آنلاین ساخته شد', remote.code, 'success');
        setScreen('lobby');
      } catch (error) {
        notify('ساخت اتاق ناموفق بود', error instanceof Error ? error.message : 'خطای ارتباط با سرور', 'warning');
      }
    },
    [telegramInfo.isTelegram, profile, notify],
  );

  const handleJoinRoom = useCallback(
    async (rawCode: string): Promise<string | null> => {
      if (!telegramInfo.isTelegram) return 'برای ورود به اتاق آنلاین، بازی را از داخل مینی‌اپ تلگرام باز کنید.';
      if (profile.username.trim() === INITIAL_USER_PROFILE.username) return 'ابتدا در بخش پروفایل نام نمایشی دلخواه خودت را ذخیره کن.';
      try {
        if (!getTelegramInitData()) throw new Error('اطلاعات ورود تلگرام در دسترس نیست؛ مینی‌اپ را دوباره باز کنید.');
        await registerTelegramGameAccount(profile.username);
        const remote = await joinRemoteRoom(rawCode);
        setRoom(mapRemoteRoom(remote, profile));
        spyAudio.click();
        notify('وارد اتاق آنلاین شدید', remote.code, 'success');
        setScreen('lobby');
        return null;
      } catch (error) {
        return error instanceof Error ? error.message : 'ورود به اتاق ناموفق بود.';
      }
    },
    [telegramInfo.isTelegram, profile, notify],
  );

  const handleStartMatchmaking = useCallback(
    (mode: GameModeId = 'classic', anonymous = false) => {
      spyAudio.click();
      if (telegramInfo.isTelegram) {
        if (mode === 'duel') {
          notify('حالت دوئل آنلاین در راه است', 'فعلاً بازی آنلاین کلاسیک با ۴ تا ۱۰ بازیکن در دسترس است.', 'info');
          return;
        }
        setSelectedMode('classic');
        setMatchmakingAnon(anonymous || settings.anonymousByDefault);
        setScreen('create_room');
        return;
      }
      notify('ورود واقعی تلگرام لازم است', 'برای جلوگیری از بازیکنان ساختگی، مسابقه فقط با حساب تأییدشده تلگرام اجرا می‌شود. بازی را از داخل ربات باز کنید.', 'warning');
      return;
    },
    [telegramInfo.isTelegram, settings.anonymousByDefault, notify],
  );

  const handleMatchFound = useCallback(() => {
    const modeMeta = getGameModeMeta(selectedMode);
    const code = generateRoomCode();
    const roomSettings: RoomSettings = {
      name: modeMeta.titleFa,
      isPrivate: false,
      maxPlayers: modeMeta.defaultPlayers,
      mode: selectedMode,
      category: 'random',
      durationMinutes: modeMeta.durationMinutes,
      spyCount: modeMeta.defaultSpies,
      includeInspector: selectedMode !== 'duel',
      anonymousNames: matchmakingAnon,
    };
    setRoom({
      code,
      settings: roomSettings,
      players: buildDemoPlayers(profile, modeMeta.defaultPlayers, matchmakingAnon),
      createdAt: new Date().toISOString(),
      phase: 'lobby',
    });
    notify('اتاق آماده شد', `کد: ${code}`, 'success');
    setScreen('lobby');
  }, [selectedMode, matchmakingAnon, profile, notify]);

  const handleLeaveRoom = useCallback(async () => {
    const currentRoom = room;
    if (currentRoom?.isRemote) {
      try {
        await leaveRemoteRoom(currentRoom.code);
      } catch (error) {
        notify('خروج از اتاق کامل نشد', error instanceof Error ? error.message : undefined, 'warning');
      }
    }
    setRoom(null);
    setMatch(null);
    setScreen('home');
  }, [room, notify]);

  const handleToggleReady = useCallback(() => {
    const currentRoom = room;
    const currentPlayer = currentRoom?.players.find((player) => player.isCurrentUser);
    if (!currentRoom || !currentPlayer) return;
    if (currentRoom.isRemote) {
      void setRemoteReady(currentRoom.code, !currentPlayer.isReady)
        .then((remote) => setRoom(mapRemoteRoom(remote, profile, currentRoom.settings)))
        .catch((error: unknown) => notify('تغییر وضعیت آماده‌بودن ناموفق بود', error instanceof Error ? error.message : undefined, 'warning'));
    } else {
      setRoom((prev) => prev ? {
        ...prev,
        players: prev.players.map((p) => (p.isCurrentUser ? { ...p, isReady: !p.isReady } : p)),
      } : prev);
    }
    spyAudio.click();
  }, [room, profile, notify]);

  const handleAddDemoBot = useCallback(() => {
    setRoom((prev) => {
      if (!prev || prev.players.length >= prev.settings.maxPlayers) return prev;
      const idx = prev.players.length;
      const newBot: Player = {
        id: `demo-bot-${Date.now()}-${idx}`,
        name: prev.settings.anonymousNames
          ? `مأمور-${idx + 1}`
          : DEMO_BOT_NAMES[idx % DEMO_BOT_NAMES.length],
        avatar: AVATAR_LIST[idx % AVATAR_LIST.length],
        level: 3 + (idx % 7),
        isHost: false,
        isReady: true,
        isCurrentUser: false,
        isBot: true,
        status: 'active',
      };
      return { ...prev, players: [...prev.players, newBot] };
    });
    spyAudio.click();
  }, []);

  const handleStartMatch = useCallback(() => {
    if (!room) return;
    if (room.isRemote) {
      if (!room.players.find((player) => player.isCurrentUser)?.isHost) {
        notify('منتظر میزبان بمان', 'به‌محض شروع مسابقه، نقش محرمانه‌ات نمایش داده می‌شود.', 'info');
        return;
      }
      void (async () => {
        try {
          await startRemoteGame(room.code);
          const assignment = await getRemoteRole(room.code);
          const nextMatch = createServerBackedMatch(room, profile, assignment);
          remoteResultApplied.current = null;
          setMatch(nextMatch);
          setRoom((prev) => (prev ? { ...prev, phase: 'role_reveal' } : prev));
          triggerHaptic('medium');
          setScreen('role_reveal');
        } catch (error) {
          notify('شروع مسابقه ناموفق بود', error instanceof Error ? error.message : 'خطای سرور', 'warning');
        }
      })();
      return;
    }
    const nextMatch = defaultGameEngine.createMatch({ room, currentUserId: profile.id, timestamp: nowTimeFa() });
    setMatch(nextMatch);
    setRoom((prev) => (prev ? { ...prev, phase: 'role_reveal' } : prev));
    triggerHaptic('medium');
    setScreen('role_reveal');
  }, [room, profile, notify]);


  useEffect(() => {
    if (!room?.isRemote || !telegramInfo.isTelegram || !match || !['role_reveal', 'gameplay', 'voting'].includes(screen)) return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const [remote, remoteMessages] = await Promise.all([
          getRemoteGame(room.code),
          getRemoteMessages(room.code),
        ]);
        if (!active) return;
        const mappedMessages: ChatMessage[] = remoteMessages.map((message) => ({
          id: message.id,
          senderId: message.senderId,
          senderName: message.senderName,
          senderAvatar: room.players.find((player) => player.id === message.senderId)?.avatar,
          isCurrentUser: message.senderId === profile.id,
          text: message.text,
          timestamp: new Date(message.timestamp * 1000).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
          kind: message.kind,
        }));
        setMatch((previous) => previous?.roomCode === room.code ? {
          ...previous,
          remoteGameStatus: remote.status,
          remoteVoteCount: remote.voteCount,
          remoteHasVoted: remote.hasVoted,
          messages: mappedMessages,
        } : previous);
        if (remote.status === 'spy_guess' && screen === 'voting') setScreen('gameplay');
        if (remote.status === 'finished' && remote.result && remoteResultApplied.current !== remote.id) {
          remoteResultApplied.current = remote.id;
          const currentMatch = match;
          const result = makeRemoteMatchResult(remote, currentMatch);
          if (result) {
            setMatch((previous) => previous?.roomCode === room.code ? { ...previous, result, remainingSeconds: 0 } : previous);
            const won = (currentMatch.myAssignment.role === 'spy' && result.winningTeam === 'spies') ||
              (currentMatch.myAssignment.role !== 'spy' && result.winningTeam === 'civilians');
            setProfile((previous) => ({
              ...previous,
              xp: previous.xp + result.xpEarned,
              wins: previous.wins + (won ? 1 : 0),
              losses: previous.losses + (won ? 0 : 1),
              spyWins: previous.spyWins + (won && currentMatch.myAssignment.role === 'spy' ? 1 : 0),
              civilianWins: previous.civilianWins + (won && currentMatch.myAssignment.role !== 'spy' ? 1 : 0),
            }));
            setScreen('results');
            spyAudio.victory();
          }
        }
      } catch {
        // Keep last known server state while reconnecting.
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 2200);
    return () => { active = false; window.clearInterval(timer); };
  }, [room?.code, room?.isRemote, match?.roomCode, screen, telegramInfo.isTelegram, profile.id]);

  useEffect(() => {
    if (screen !== 'lobby' || !room?.isRemote || !telegramInfo.isTelegram) return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const remote = await getRemoteRoom(room.code);
        if (!active) return;
        const mapped = mapRemoteRoom(remote, profile, room.settings);
        setRoom((previous) => previous?.code === remote.code ? mapped : previous);
        if (remote.status === 'playing' && !match) {
          const assignment = await getRemoteRole(room.code);
          if (!active) return;
          remoteResultApplied.current = null;
          setMatch(createServerBackedMatch(mapped, profile, assignment));
          setScreen('role_reveal');
        }
      } catch {
        // Keep the last known lobby state during brief network interruptions.
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 2200);
    return () => { active = false; window.clearInterval(timer); };
  }, [screen, room?.code, room?.isRemote, telegramInfo.isTelegram, profile, match]);

  const handleSelectOperative = useCallback(
    (id: OperativeId) => {
      const op = getOperativeById(id);
      setProfile((prev) => ({
        ...prev,
        selectedOperativeId: id,
        avatar: op.portrait || prev.avatar,
      }));
      spyAudio.click();
      triggerHaptic('light');
      notify('مأمور انتخاب شد', op.nameFa, 'success');
    },
    [notify],
  );

  const handleUnlockOperativeWithCoins = useCallback(
    (id: OperativeId) => {
      const result = unlockOperativeWithCoins(profile, id);
      if ('error' in result) {
        triggerHaptic('error');
        notify('امکان آزادسازی نیست', result.error, 'warning');
        return;
      }
      const op = getOperativeById(id);
      setProfile({
        ...result.nextProfile,
        selectedOperativeId: id,
        avatar: op.portrait || result.nextProfile.avatar,
      });
      spyAudio.victory();
      triggerHaptic('success');
      notify('مأمور آزاد شد!', `${op.nameFa} · \u2066-${result.cost}\u2069 سکه`, 'success');
    },
    [profile, notify],
  );

  const handleClaimDailyMission = useCallback(() => {
    const claimed = claimDailyMission(profile);
    if (!claimed) return;
    setProfile(claimed.nextProfile);
    spyAudio.victory();
    triggerHaptic('success');
    notify(
      claimed.leveledUp ? `تبریک! سطح ${claimed.newLevel}` : 'پاداش مأموریت دریافت شد',
      `\u2066+${claimed.xpEarned} XP\u2069 · \u2066+${claimed.coinsEarned}\u2069 سکه`,
      'success',
    );
  }, [profile, notify]);

  const handleUseAbility = useCallback(() => {
    if (!room || !match) return;
    if (room.isRemote) {
      notify('توانایی مأموران هنوز آنلاین نشده', 'این قابلیت فعلاً فقط در بازی محلی فعال است.', 'info');
      return;
    }
    const opProg = profile.operatives[profile.selectedOperativeId] ?? {
      id: profile.selectedOperativeId,
      level: 1,
      xp: 0,
      wins: 0,
      losses: 0,
      streak: 0,
      bestStreak: 0,
    };
    const opLvl = getOperativeLevelInfo(profile.selectedOperativeId, opProg.xp).level;
    const dispatched = defaultGameEngine.dispatch(match, room.players, {
      type: 'USE_ABILITY',
      actorId: profile.id,
      operativeId: profile.selectedOperativeId,
      operativeLevel: opLvl,
    });
    setMatch(dispatched.match);
    const abilityEvent = dispatched.events.find((e) => e.type === 'ability:triggered');
    if (abilityEvent && abilityEvent.type === 'ability:triggered') {
      if (abilityEvent.payload.success) {
        spyAudio.vote();
        triggerHaptic('success');
        notify(abilityEvent.payload.title, abilityEvent.payload.intelText, 'success');
      } else {
        notify(abilityEvent.payload.title, abilityEvent.payload.intelText, 'warning');
      }
    }
  }, [room, match, profile.id, profile.selectedOperativeId, profile.operatives, notify]);

  // Send question into the Telegram chat feed + realistic instant answer bubble
  const handleAskQuestion = useCallback(
    (question: string) => {
      if (!room || !match) return;
      if (room.isRemote) {
        void sendRemoteMessage(room.code, question, 'question')
          .catch((error: unknown) => notify('ارسال سؤال ناموفق بود', error instanceof Error ? error.message : undefined, 'warning'));
        return;
      }
      const targetPlayer = room.players[match.currentTargetIndex % room.players.length];
      const answerBot = targetPlayer && !targetPlayer.isCurrentUser
        ? targetPlayer
        : room.players.find((p) => !p.isCurrentUser);
      const demoAnswer = DEMO_ANSWER_POOL[match.turns.length % DEMO_ANSWER_POOL.length];
      const timeLabel = nowTimeFa();

      setMatch((prev) => {
        if (!prev) return prev;
        const nextAsker = (prev.currentAskerIndex + 1) % room.players.length;
        const nextTarget = (nextAsker + 1) % room.players.length;
        const nextRound = nextAsker === 0 ? prev.round + 1 : prev.round;
        const nextMessages: ChatMessage[] = [
          ...prev.messages,
          {
            id: `q-${Date.now()}`,
            senderId: profile.id,
            senderName: profile.username,
            senderAvatar: profile.avatar,
            isCurrentUser: true,
            text: question,
            timestamp: timeLabel,
            kind: 'question',
          },
        ];

        return {
          ...prev,
          round: nextRound,
          currentAskerIndex: nextAsker,
          currentTargetIndex: nextTarget,
          turns: [
            ...prev.turns,
            {
              id: `turn-${Date.now()}`,
              round: prev.round,
              fromPlayerId: profile.id,
              toPlayerId: answerBot?.id ?? profile.id,
              question,
              answer: demoAnswer,
              timestamp: timeLabel,
            },
          ],
          messages: nextMessages,
        };
      });

      spyAudio.click();

      if (answerBot) {
        window.setTimeout(() => {
          setMatch((prev) => {
            if (!prev || prev.result) return prev;
            return {
              ...prev,
              messages: [
                ...prev.messages,
                {
                  id: `ans-${Date.now()}`,
                  senderId: answerBot.id,
                  senderName: answerBot.name,
                  senderAvatar: answerBot.avatar,
                  text: demoAnswer,
                  timestamp: nowTimeFa(),
                  kind: 'answer',
                },
              ],
            };
          });
        }, 650);
      }
    },
    [room, match, profile.id, profile.username, profile.avatar],
  );

  // Free chat message + natural demo teammate reaction
  const handleSendChat = useCallback(
    (text: string) => {
      if (!room) return;
      if (room.isRemote) {
        void sendRemoteMessage(room.code, text, 'chat')
          .catch((error: unknown) => notify('ارسال پیام ناموفق بود', error instanceof Error ? error.message : undefined, 'warning'));
        return;
      }
      const timeLabel = nowTimeFa();
      const bots = room.players.filter((p) => !p.isCurrentUser);
      const replyBot = bots[Math.floor(Math.random() * bots.length)];
      const replyText = DEMO_CHAT_COMMENTS[Math.floor(Math.random() * DEMO_CHAT_COMMENTS.length)];

      setMatch((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          messages: [
            ...prev.messages,
            {
              id: `chat-${Date.now()}`,
              senderId: profile.id,
              senderName: profile.username,
              senderAvatar: profile.avatar,
              isCurrentUser: true,
              text,
              timestamp: timeLabel,
              kind: 'chat',
            },
          ],
        };
      });
      spyAudio.click();

      if (replyBot) {
        window.setTimeout(() => {
          setMatch((prev) => {
            if (!prev || prev.result) return prev;
            return {
              ...prev,
              messages: [
                ...prev.messages,
                {
                  id: `bot-${Date.now()}`,
                  senderId: replyBot.id,
                  senderName: replyBot.name,
                  senderAvatar: replyBot.avatar,
                  text: replyText,
                  timestamp: nowTimeFa(),
                  kind: 'chat',
                },
              ],
            };
          });
        }, 850);
      }
    },
    [room, profile.id, profile.username, profile.avatar, notify],
  );

  const handleReactMessage = useCallback((messageId: string, emoji: string) => {
    setMatch((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        messages: prev.messages.map((msg) => {
          if (msg.id !== messageId) return msg;
          const nextReactions = { ...(msg.reactions ?? {}) };
          nextReactions[emoji] = (nextReactions[emoji] ?? 0) + 1;
          return { ...msg, reactions: nextReactions };
        }),
      };
    });
    spyAudio.click();
    triggerHaptic('light');
  }, []);

  const finalizeMatch = useCallback(
    (baseResult: MatchResult, activeMatch: ActiveMatch, spyGuessedWord = false) => {
      const userIsSpy = activeMatch.myAssignment.role === 'spy';
      const userWon =
        (baseResult.winningTeam === 'spies' && userIsSpy) ||
        (baseResult.winningTeam === 'civilians' && !userIsSpy);

      const { nextProfile, outcome: ratingOutcome } = applyMatchProgression(profile, {
        userWon,
        userRole: activeMatch.myAssignment.role,
        userCorrectVote: baseResult.userCorrectVote,
        mode: activeMatch.mode,
        spyGuessedWord,
        activeLossShieldPercent: activeMatch.abilityState?.activeLossShieldPercent ?? 0,
        questionsAsked: activeMatch.turns.filter((t) => t.fromPlayerId === profile.id).length,
        secretWord: baseResult.secretWord,
        roomCode: activeMatch.roomCode,
        opponentAvgMmr: profile.mmr + Math.round((Math.random() - 0.4) * 120),
      });

      const enrichedResult: MatchResult = {
        ...baseResult,
        xpEarned: ratingOutcome.xpEarned,
        scoreDelta: ratingOutcome.mmrDelta,
        coinsEarned: ratingOutcome.coinsEarned,
        ratingOutcome,
      };

      if (userWon) {
        spyAudio.victory();
        triggerHaptic('success');
      } else {
        spyAudio.defeat();
        triggerHaptic('error');
      }

      setMatch((prev) => (prev ? { ...prev, result: enrichedResult } : prev));
      setProfile(nextProfile);

      if (ratingOutcome.accountLeveledUp) {
        notify(
          `ارتقای سطح حساب به ${ratingOutcome.accountLevelAfter}!`,
          `+${ratingOutcome.levelUpCoinBonus} سکه پاداش`,
          'success',
        );
      } else if (ratingOutcome.operativeDemotionSaved) {
        notify(
          'سپر محافظت از سقوط فعال شد',
          'باخت بعدی باعث کاهش سطح این مأمور می‌شود',
          'warning',
        );
      } else if (ratingOutcome.dailyMissionCompletedNow) {
        notify('مأموریت روزانه تکمیل شد', 'برای دریافت سکه به خانه سر بزنید', 'success');
      }

      setScreen('results');
    },
    [profile, notify],
  );

  const handleSpyGuess = useCallback(
    (guessedWord: string) => {
      if (!room || !match) return;
      if (room.isRemote) {
        void submitRemoteSpyGuess(room.code, guessedWord)
          .then(() => notify('حدس ثبت شد', 'نتیجه مسابقه در حال دریافت است.', 'success'))
          .catch((error: unknown) => notify('ثبت حدس ناموفق بود', error instanceof Error ? error.message : undefined, 'warning'));
        return;
      }
      if (!match._demoSecret) return;
      const dispatched = defaultGameEngine.dispatch(match, room.players, {
        type: 'SPY_GUESS',
        actorId: profile.id,
        guessedWord,
        mode: match.mode,
      });
      const finalized = dispatched.events.find((e) => e.type === 'match:finalized');
      if (finalized && finalized.type === 'match:finalized') {
        finalizeMatch(
          finalized.result,
          dispatched.match,
          finalized.result.reason === 'spy_guessed_word',
        );
      }
    },
    [room, match, profile.id, finalizeMatch, notify],
  );

  const handleSubmitVote = useCallback(
    (targetPlayerId: string | 'skip') => {
      if (!room || !match) return;
      if (room.isRemote) {
        if (targetPlayerId === 'skip') {
          notify('امتناع در رأی‌گیری آنلاین فعال نیست', 'یک بازیکن را انتخاب کن.', 'warning');
          return;
        }
        void submitRemoteVote(room.code, targetPlayerId)
          .then((response) => {
            setMatch((prev) => prev ? {
              ...prev,
              remoteHasVoted: true,
              remoteVoteCount: response.voteCount ?? (prev.remoteVoteCount || 0) + 1,
              remoteGameStatus: response.nextPhase === 'spy_guess' ? 'spy_guess' : 'voting',
            } : prev);
            if (response.nextPhase === 'spy_guess') setScreen('gameplay');
            notify('رأی محرمانه ثبت شد', 'تا ثبت رأی همه بازیکنان منتظر بمان.', 'success');
          })
          .catch((error: unknown) => notify('ثبت رأی ناموفق بود', error instanceof Error ? error.message : undefined, 'warning'));
        spyAudio.vote();
        return;
      }
      if (!match._demoSecret) return;
      spyAudio.vote();

      const allVotes: Record<string, string> = {
        [profile.id]: targetPlayerId,
      };
      const spyIds = match._demoSecret.spyIds;

      for (const p of room.players) {
        if (p.isCurrentUser) continue;
        if (spyIds.includes(p.id)) {
          const nonSpies = room.players.filter((cand) => !spyIds.includes(cand.id) && cand.id !== p.id);
          allVotes[p.id] = nonSpies[Math.floor(Math.random() * nonSpies.length)]?.id ?? 'skip';
        } else {
          const shouldVoteSpy = Math.random() < 0.65;
          if (shouldVoteSpy && spyIds[0]) {
            allVotes[p.id] = spyIds[0];
          } else {
            const others = room.players.filter((cand) => cand.id !== p.id);
            allVotes[p.id] = others[Math.floor(Math.random() * others.length)]?.id ?? 'skip';
          }
        }
      }

      const dispatched = defaultGameEngine.dispatch(match, room.players, {
        type: 'SUBMIT_VOTE',
        votes: allVotes,
        actorId: profile.id,
        targetPlayerId,
        mode: match.mode,
      });
      const finalized = dispatched.events.find((e) => e.type === 'match:finalized');
      if (finalized && finalized.type === 'match:finalized') {
        setMatch(dispatched.match);
        finalizeMatch(finalized.result, dispatched.match, false);
      }
    },
    [room, match, profile.id, finalizeMatch],
  );

  const handleResetDemo = useCallback(() => {
    resetDemoStorage();
    setProfile(INITIAL_USER_PROFILE);
    setSettings(INITIAL_SETTINGS);
    setRoom(null);
    setMatch(null);
    notify('داده‌ها بازنشانی شدند', undefined, 'info');
    setScreen('home');
  }, [notify]);

  const renderScreen = () => {
    switch (screen) {
      case 'splash':
        return <SplashScreen onComplete={() => setScreen('home')} />;

      case 'home':
        return (
          <HomeScreen
            profile={profile}
            onNavigate={setScreen}
            onQuickMatch={handleStartMatchmaking}
            onClaimDailyMission={handleClaimDailyMission}
          />
        );

      case 'modes':
        return (
          <GameModesScreen
            onBack={() => setScreen('home')}
            onStartMode={(mode) => {
              if (mode === 'private') {
                setSelectedMode('private');
                setScreen('create_room');
              } else {
                handleStartMatchmaking(mode, false);
              }
            }}
            onConfigureRoom={(mode) => {
              setSelectedMode(mode);
              setScreen('create_room');
            }}
          />
        );

      case 'create_room':
        return (
          <CreateRoomScreen
            initialMode={selectedMode}
            onBack={() => setScreen('home')}
            onCreate={handleCreateRoom}
          />
        );

      case 'join_room':
        return <JoinRoomScreen onBack={() => setScreen('home')} onJoinCode={handleJoinRoom} />;

      case 'matchmaking':
        return (
          <MatchmakingScreen
            mode={selectedMode}
            anonymous={matchmakingAnon}
            onCancel={() => setScreen('home')}
            onMatched={handleMatchFound}
          />
        );

      case 'lobby':
        if (!room) return null;
        return (
          <LobbyScreen
            room={room}
            onBack={handleLeaveRoom}
            onToggleReady={handleToggleReady}
            onAddDemoBot={handleAddDemoBot}
            onStartGame={handleStartMatch}
            onNotify={notify}
          />
        );

      case 'role_reveal':
        if (!match || !room) return null;
        return (
          <RoleRevealScreen
            roomCode={room.code}
            assignment={match.myAssignment}
            onEnterGameplay={() => setScreen('gameplay')}
          />
        );

      case 'gameplay':
        if (!match || !room) return null;
        return (
          <GameplayScreen
            match={match}
            players={room.players}
            activeOperativeId={profile.selectedOperativeId}
            activeOperativeLevel={
              getOperativeLevelInfo(
                profile.selectedOperativeId,
                profile.operatives[profile.selectedOperativeId]?.xp ?? 0,
              ).level
            }
            soundEnabled={settings.soundEffects}
            onToggleSound={() => setSettings((prev) => ({ ...prev, soundEffects: !prev.soundEffects }))}
            onAskQuestion={handleAskQuestion}
            onSendChat={handleSendChat}
            onReactMessage={handleReactMessage}
            onUseAbility={handleUseAbility}
            onProceedToVoting={() => setScreen('voting')}
            onSpyGuess={handleSpyGuess}
            onLeaveMatch={() => setScreen('home')}
          />
        );

      case 'voting':
        if (!match || !room) return null;
        return (
          <VotingScreen
            match={match}
            players={room.players}
            onSubmitVote={handleSubmitVote}
            allowSkip={!room.isRemote}
          />
        );

      case 'results':
        if (!match?.result || !room) return null;
        return (
          <ResultsScreen
            result={match.result}
            players={room.players}
            onPlayAgain={handleStartMatch}
            onReturnHome={() => setScreen('home')}
            onOpenOperatives={() => setScreen('operatives')}
          />
        );

      case 'operatives':
        return (
          <OperativesScreen
            profile={profile}
            onSelectOperative={handleSelectOperative}
            onUnlockWithCoins={handleUnlockOperativeWithCoins}
          />
        );

      case 'profile':
        return (
          <ProfileScreen
            profile={profile}
            onUpdateProfile={(patch) => {
              setProfile((prev) => ({ ...prev, ...patch }));
              if (patch.username && telegramInfo.isTelegram) {
                // Only an explicit player-selected display name is registered server-side.
                void registerTelegramGameAccount(patch.username).then(({ account }) => {
                  const gamesPlayed = Number(account.games_played) || 0;
                  const gamesWon = Number(account.games_won) || 0;
                  setProfile((prev) => ({
                    ...prev,
                    id: account.telegram_id,
                    username: account.display_name,
                    xp: Number(account.xp) || 0,
                    wins: gamesWon,
                    losses: Math.max(0, gamesPlayed - gamesWon),
                  }));
                  notify('حساب واقعی ثبت شد', 'شناسه تلگرام و آمار بازی از سرور دریافت شد.', 'success');
                }).catch((error: unknown) => notify('ثبت حساب انجام نشد', error instanceof Error ? error.message : 'اتصال به سرور برقرار نشد.', 'warning'));
              } else {
                notify('ذخیره شد', undefined, 'success');
              }
            }}
          />
        );

      case 'leaderboard':
        return <LeaderboardScreen profile={profile} />;

      case 'settings':
        return (
          <SettingsScreen
            settings={settings}
            profile={profile}
            telegramInfo={telegramInfo}
            onBack={() => setScreen('home')}
            onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
            onResetDemoData={handleResetDemo}
          />
        );

      default:
        return null;
    }
  };

  return (
    <>
      <AppShell
        activeScreen={screen}
        profile={profile}
        soundEnabled={settings.soundEffects}
        onToggleSound={() => setSettings((prev) => ({ ...prev, soundEffects: !prev.soundEffects }))}
        onNavigate={(next) => {
          spyAudio.click();
          setScreen(next);
        }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={screen}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 flex flex-col min-h-0"
          >
            {renderScreen()}
          </motion.div>
        </AnimatePresence>
      </AppShell>

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
      />
    </>
  );
}
