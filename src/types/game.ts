export type ScreenId =
  | 'splash'
  | 'home'
  | 'modes'
  | 'create_room'
  | 'join_room'
  | 'matchmaking'
  | 'lobby'
  | 'role_reveal'
  | 'gameplay'
  | 'voting'
  | 'results'
  | 'profile'
  | 'leaderboard'
  | 'operatives'
  | 'settings';

export type GameModeId = 'classic' | 'duel' | 'private' | 'public';

export type WordCategoryId =
  | 'locations'
  | 'jobs'
  | 'foods'
  | 'tech'
  | 'travel'
  | 'random';

export type SecretRole = 'spy' | 'civilian' | 'inspector';

export type WinningTeam = 'civilians' | 'spies';

export type LeaderboardPeriod = 'daily' | 'weekly' | 'monthly' | 'all_time';

export interface Player {
  id: string;
  name: string;
  avatar: string;
  level: number;
  isHost: boolean;
  isReady: boolean;
  isCurrentUser: boolean;
  isBot?: boolean;
  operativeId?: string;
  operativeLevel?: number;
  status: 'active' | 'speaking' | 'asked' | 'eliminated';
  hasVoted?: boolean;
}

export interface RoomSettings {
  name: string;
  isPrivate: boolean;
  maxPlayers: number;
  mode: GameModeId;
  category: WordCategoryId;
  durationMinutes: number;
  spyCount: number;
  includeInspector: boolean;
  anonymousNames: boolean;
}

export interface RoomState {
  code: string;
  settings: RoomSettings;
  players: Player[];
  createdAt: string;
  phase: 'lobby' | 'role_reveal' | 'gameplay' | 'voting' | 'results';
  isRemote?: boolean;
}

export interface QuestionTurn {
  id: string;
  round: number;
  fromPlayerId: string;
  toPlayerId: string;
  question: string;
  answer?: string;
  timestamp: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  isCurrentUser?: boolean;
  text: string;
  timestamp: string;
  kind: 'chat' | 'question' | 'answer' | 'system';
  reactions?: Record<string, number>;
}

/**
 * Private view for the authenticated player only.
 * In production Cloudflare Durable Objects, the server ONLY sends this player's
 * own assignment over their dedicated WebSocket session.
 */
export interface PrivateRoleAssignment {
  playerId: string;
  role: SecretRole;
  secretWord: string | null;
  categoryLabel: string;
  clueWord?: string | null;
}

export interface VoteTally {
  counts: Record<string, number>;
  skipCount: number;
  totalVotes: number;
  eliminatedPlayerId: string | null;
  isTie: boolean;
}

export interface MatchResult {
  winningTeam: WinningTeam;
  reason: 'spy_caught' | 'wrong_accusation' | 'spy_guessed_word' | 'spy_failed_guess' | 'timeout' | 'tie';
  secretWord: string;
  categoryLabel: string;
  guessedWord?: string;
  spyIds: string[];
  inspectorId?: string | null;
  eliminatedPlayerId: string | null;
  xpEarned: number;
  scoreDelta: number;
  coinsEarned?: number;
  durationSeconds: number;
  questionsAsked: number;
  userCorrectVote: boolean;
  voteTally: VoteTally;
  completedAt: string;
  ratingOutcome?: import('../game/engine/types').MatchRatingOutcome;
}

export interface ActiveMatch {
  roomCode: string;
  mode: GameModeId;
  category: WordCategoryId;
  categoryLabel: string;
  startedAt: number;
  durationSeconds: number;
  remainingSeconds: number;
  round: number;
  currentAskerIndex: number;
  currentTargetIndex: number;
  turns: QuestionTurn[];
  messages: ChatMessage[];
  /** Only the current player's secret assignment is exposed in client view models. */
  myAssignment: PrivateRoleAssignment;
  /** Encapsulated secret state used strictly inside demo-mode resolver. */
  _demoSecret?: {
    word: string;
    spyIds: string[];
    inspectorId: string | null;
    assignments: Record<string, PrivateRoleAssignment>;
  };
  votes: Record<string, string>; // voterId -> targetPlayerId | 'skip'
  userVotedTarget: string | null;
  result: MatchResult | null;
  abilityState?: import('../game/engine/types').MatchAbilityState;
  remoteVoteCount?: number;
  remoteHasVoted?: boolean;
  remoteGameStatus?: 'discussion' | 'voting' | 'spy_guess' | 'finished' | 'cancelled';
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  unlocked: boolean;
}

export interface MatchHistoryItem {
  id: string;
  dateLabel: string;
  mode: GameModeId;
  role: SecretRole;
  won: boolean;
  xpDelta: number;
  roomCode: string;
  word: string;
}

export interface DailyMission {
  id: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  xpReward: number;
  claimed: boolean;
}

export interface UserProfile {
  id: string;
  username: string;
  avatar: string;
  rankTitle: string;
  xp: number;
  wins: number;
  losses: number;
  spyWins: number;
  civilianWins: number;
  streak: number;
  mmr: number;
  coins: number;
  selectedOperativeId: import('../game/engine/types').OperativeId;
  unlockedOperativeIds: string[];
  operatives: Record<import('../game/engine/types').OperativeId, import('../game/engine/types').OperativeProgress>;
  achievements: Achievement[];
  history: MatchHistoryItem[];
  dailyMission: DailyMission;
}

export interface LeaderboardEntry {
  id: string;
  username: string;
  avatar: string;
  rankTitle: string;
  level: number;
  points: number;
  wins: number;
  winRate: number;
  isCurrentUser?: boolean;
}

export interface AppSettings {
  soundEffects: boolean;
  ambientMusic: boolean;
  notifications: boolean;
  language: 'fa' | 'bilingual';
  anonymousByDefault: boolean;
  showOnlineStatus: boolean;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'info' | 'warning' | 'danger';
}

export interface TelegramContextInfo {
  isTelegram: boolean;
  telegramUserId: string | null;
  platform: string;
  colorScheme: 'dark' | 'light';
  safeTop: number;
  safeBottom: number;
  userDisplayName: string | null;
  startParam: string | null;
}
