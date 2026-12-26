import type {
  GameModeId,
  LeaderboardEntry,
  LeaderboardPeriod,
  PrivateRoleAssignment,
  RoomSettings,
  RoomState,
  VoteTally,
} from '../types/game';

/**
 * Complete backend contracts prepared for an independent Cloudflare deployment:
 * - Cloudflare Workers (HTTP API + Telegram initData HMAC verification)
 * - Cloudflare Durable Objects (authoritative real-time room & game state via WebSockets)
 * - Cloudflare D1 (users, matches, stats, leaderboard)
 * - Cloudflare Calls (WebRTC SFU voice chat signaling)
 *
 * Zero connection to any existing LIMOO / ACCESS production infrastructure.
 * Zero secrets stored in frontend source.
 */
export interface BackendConfig {
  apiBaseUrl: string;
  wsBaseUrl: string;
  mode: 'demo' | 'cloudflare';
  voiceEnabled: boolean;
}

export type SocketClientEvent =
  | { type: 'room:join'; payload: { code: string; initData?: string } }
  | { type: 'room:ready'; payload: { ready: boolean } }
  | { type: 'chat:send'; payload: { text: string; kind: 'chat' | 'question' | 'answer' } }
  | { type: 'chat:react'; payload: { messageId: string; emoji: string } }
  | { type: 'voice:state'; payload: { joined: boolean; muted: boolean; handRaised: boolean } }
  | { type: 'vote:submit'; payload: { targetPlayerId: string | 'skip' } }
  | { type: 'spy:guess'; payload: { word: string } };

export type SocketServerEvent =
  | { type: 'room:state'; payload: RoomState }
  | { type: 'match:role_private'; payload: PrivateRoleAssignment }
  | { type: 'match:turn_updated'; payload: { round: number; askerId: string; targetId: string } }
  | { type: 'chat:message'; payload: { id: string; senderId: string; senderName: string; text: string; timestamp: string } }
  | { type: 'voice:participant_updated'; payload: { playerId: string; muted: boolean; speaking: boolean; handRaised: boolean } }
  | { type: 'vote:progress'; payload: { votedCount: number; totalPlayers: number } }
  | { type: 'vote:resolved'; payload: VoteTally }
  | { type: 'match:error'; payload: { code: string; message: string } };

export interface LimooSpyApiClient {
  authenticateTelegram(initData: string): Promise<{ token: string; userId: string }>;
  createRoom(settings: RoomSettings, hostName: string): Promise<RoomState>;
  joinRoom(code: string, playerName: string): Promise<RoomState>;
  findMatch(mode: GameModeId, anonymous: boolean): Promise<{ queueId: string; estimatedSeconds: number }>;
  cancelMatch(queueId: string): Promise<void>;
  getVoiceSession(roomCode: string): Promise<{ sessionId: string; trackEndpoint: string }>;
  submitVote(roomCode: string, targetPlayerId: string | 'skip'): Promise<{ accepted: boolean }>;
  submitSpyGuess(roomCode: string, guessedWord: string): Promise<{ correct: boolean }>;
  fetchLeaderboard(period: LeaderboardPeriod): Promise<LeaderboardEntry[]>;
}

export function getBackendConfig(): BackendConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const apiBaseUrl = env.VITE_API_BASE_URL?.trim() ?? '';
  const wsBaseUrl = env.VITE_WS_BASE_URL?.trim() ?? '';
  const enabled = env.VITE_ENABLE_CLOUDFLARE === 'true' && Boolean(apiBaseUrl);

  return {
    apiBaseUrl,
    wsBaseUrl,
    mode: enabled ? 'cloudflare' : 'demo',
    voiceEnabled: true,
  };
}
