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

export function createRemoteRoom(maxPlayers: number, isPrivate: boolean): Promise<RemoteRoom> {
  return requestRoom('/api/rooms', 'POST', { mode: 'classic', maxPlayers, isPrivate });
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
