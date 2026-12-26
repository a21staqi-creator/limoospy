import { getTelegramInitData } from './telegram';

const API_BASE = 'https://limoo-spy-api.limoo-spy.workers.dev';

export interface RemoteRoomPlayer {
  id: string;
  displayName: string;
  seat: number;
  isReady: boolean;
  isHost: boolean;
}

export interface RemoteRoom {
  code: string;
  status: 'waiting' | 'playing' | 'finished' | 'cancelled';
  mode: 'classic' | 'duel';
  category: string;
  maxPlayers: number;
  isPrivate: boolean;
  isHost: boolean;
  expiresAt: number | null;
  players: RemoteRoomPlayer[];
}

interface RoomResponse {
  ok: boolean;
  room: RemoteRoom;
  error?: string;
}

async function requestRoom(path: string, method: 'GET' | 'POST', body?: unknown): Promise<RemoteRoom> {
  const initData = getTelegramInitData();
  if (!initData) throw new Error('ورود امن فقط از داخل مینی‌اپ تلگرام امکان‌پذیر است.');
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      'X-Telegram-Init-Data': initData,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json() as RoomResponse;
  if (!response.ok || !result.ok || !result.room) {
    throw new Error(result.error || 'ارتباط با اتاق بازی برقرار نشد.');
  }
  return result.room;
}

export function createRemoteRoom(maxPlayers: number, isPrivate: boolean, category: string): Promise<RemoteRoom> {
  return requestRoom('/api/rooms', 'POST', { mode: 'classic', maxPlayers, isPrivate, category });
}

export function joinRemoteRoom(code: string): Promise<RemoteRoom> {
  return requestRoom(`/api/rooms/${encodeURIComponent(code)}/join`, 'POST', {});
}

export function getRemoteRoom(code: string): Promise<RemoteRoom> {
  return requestRoom(`/api/rooms/${encodeURIComponent(code)}`, 'GET');
}

export function setRemoteReady(code: string, ready: boolean): Promise<RemoteRoom> {
  return requestRoom(`/api/rooms/${encodeURIComponent(code)}/ready`, 'POST', { ready });
}

export function leaveRemoteRoom(code: string): Promise<{ ok: boolean; left: boolean }> {
  return requestRoomAction(`/api/rooms/${encodeURIComponent(code)}/leave`, {});
}

async function requestRoomAction(path: string, body: unknown): Promise<{ ok: boolean; left: boolean }> {
  const initData = getTelegramInitData();
  if (!initData) throw new Error('ورود امن فقط از داخل مینی‌اپ تلگرام امکان‌پذیر است.');
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData },
    body: JSON.stringify(body),
  });
  const result = await response.json() as { ok?: boolean; left?: boolean; error?: string };
  if (!response.ok || !result.ok) throw new Error(result.error || 'خروج از اتاق انجام نشد.');
  return { ok: true, left: Boolean(result.left) };
}

export interface RemoteGameState {
  id: string;
  status: 'discussion' | 'voting' | 'spy_guess' | 'finished' | 'cancelled';
  category: string;
  playerCount: number;
  voteCount: number;
  hasVoted: boolean;
  startedAt: number;
  endedAt: number | null;
  result: {
    winningTeam: 'civilians' | 'spies';
    reason: 'spy_caught' | 'wrong_accusation' | 'spy_guessed_word' | 'spy_failed_guess' | 'timeout' | 'tie';
    secretWord: string;
    category: string;
    spyIds: string[];
    eliminatedPlayerId: string | null;
    guessedWord?: string | null;
    completedAt: number;
  } | null;
}
async function requestRemote<T>(path: string, method: 'GET' | 'POST', body?: unknown): Promise<T> {
  const initData = getTelegramInitData();
  if (!initData) throw new Error('ورود امن فقط از داخل مینی‌اپ تلگرام امکان‌پذیر است.');
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      'X-Telegram-Init-Data': initData,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(result.error || 'درخواست بازی ناموفق بود.');
  return result;
}
export async function startRemoteGame(code: string): Promise<void> {
  const result = await requestRemote<{ ok: boolean; error?: string }>(`/api/rooms/${encodeURIComponent(code)}/start`, 'POST', {});
  if (!result.ok) throw new Error(result.error || 'شروع مسابقه ناموفق بود.');
}
export async function getRemoteRole(code: string): Promise<{ role: 'spy' | 'civilian'; secretWord: string | null; category: string; categoryLabel: string }> {
  const result = await requestRemote<{ ok: boolean; assignment: { role: 'spy' | 'civilian'; secretWord: string | null; category: string; categoryLabel: string } }>(`/api/rooms/${encodeURIComponent(code)}/role`, 'GET');
  return result.assignment;
}
export async function getRemoteGame(code: string): Promise<RemoteGameState> {
  const result = await requestRemote<{ ok: boolean; game: RemoteGameState }>(`/api/rooms/${encodeURIComponent(code)}/game`, 'GET');
  return result.game;
}
export async function submitRemoteVote(code: string, targetId: string): Promise<{ resolved: boolean; nextPhase?: string; result?: RemoteGameState['result']; voteCount?: number; totalPlayers?: number }> {
  return requestRemote(`/api/rooms/${encodeURIComponent(code)}/vote`, 'POST', { targetId });
}
export async function submitRemoteSpyGuess(code: string, guess: string): Promise<RemoteGameState['result']> {
  const result = await requestRemote<{ ok: boolean; result: RemoteGameState['result'] }>(`/api/rooms/${encodeURIComponent(code)}/guess`, 'POST', { guess });
  return result.result;
}

export interface RemoteGameMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  kind: 'chat' | 'question';
  timestamp: number;
}
export async function getRemoteMessages(code: string): Promise<RemoteGameMessage[]> {
  const result = await requestRemote<{ ok: boolean; messages: RemoteGameMessage[] }>(
    `/api/rooms/${encodeURIComponent(code)}/messages`, 'GET'
  );
  return result.messages;
}
export async function sendRemoteMessage(code: string, text: string, kind: 'chat' | 'question'): Promise<void> {
  await requestRemote<{ ok: boolean; message: RemoteGameMessage }>(
    `/api/rooms/${encodeURIComponent(code)}/message`, 'POST', { text, kind }
  );
}
