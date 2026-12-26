import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';

const PORT = Number(process.env.PORT || 3000);
const ROOM_CODE_RE = /^[A-Z0-9]{6}$/;
const MAX_PEERS_PER_ROOM = 12;
const MAX_SIGNAL_BYTES = 64 * 1024;

// ---------------- Helpers ----------------

function sanitizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toUpperCase();
  return ROOM_CODE_RE.test(clean) ? clean : null;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function isSafeTelegramUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'tg:') return trimmed;
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 't.me' || parsed.hostname === 'telegram.me')
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function buildVoiceChatLink(inviteLink: string, chatId?: string): string {
  // Telegram opens the active group voice chat when ?voicechat is appended to a supergroup link
  if (chatId && /^-100\d+$/.test(chatId)) {
    const internalId = chatId.slice(4);
    return `https://t.me/c/${internalId}?voicechat`;
  }
  const sep = inviteLink.includes('?') ? '&' : '?';
  return `${inviteLink}${sep}voicechat`;
}

// ---------------- Telegram Group Pool Manager ----------------

interface TelegramGroupAssignment {
  roomCode: string;
  source: 'bot_pool' | 'custom_link';
  chatId?: string;
  title: string;
  inviteLink: string;
  voiceChatUrl: string;
  assignedAt: string;
  expiresAt?: string;
}

const roomTelegramAssignments = new Map<string, TelegramGroupAssignment>();
const chatIdToRoom = new Map<string, string>();

function getTelegramPoolConfig() {
  const token = (process.env.TELEGRAM_BOT_TOKEN ?? '').trim();
  const poolRaw = (process.env.TELEGRAM_GROUP_POOL_IDS ?? '').trim();
  const poolIds = poolRaw
    .split(',')
    .map((id) => id.trim())
    .filter((id) => /^-?\d+$/.test(id));
  return {
    token,
    poolIds,
    configured: Boolean(token && poolIds.length > 0),
  };
}

interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
}

async function callTelegramBot<T>(
  token: string,
  method: string,
  payload: Record<string, unknown>,
): Promise<TelegramApiResponse<T>> {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json()) as TelegramApiResponse<T>;
  return data;
}

// ---------------- Express App & API Routes ----------------

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    voiceSignaling: true,
    telegramPoolConfigured: getTelegramPoolConfig().configured,
    activeVoiceRooms: voiceRooms.size,
  });
});

app.get('/api/voice/config', (_req: Request, res: Response) => {
  const iceServers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  const turnUrl = (process.env.TURN_URL ?? '').trim();
  const turnUser = (process.env.TURN_USERNAME ?? '').trim();
  const turnPass = (process.env.TURN_CREDENTIAL ?? '').trim();
  if (turnUrl) {
    iceServers.push({
      urls: turnUrl,
      ...(turnUser ? { username: turnUser } : {}),
      ...(turnPass ? { credential: turnPass } : {}),
    });
  }

  const tgCfg = getTelegramPoolConfig();
  res.json({
    wsPath: '/ws/voice',
    iceServers,
    maxPeersPerRoom: MAX_PEERS_PER_ROOM,
    telegramPool: {
      configured: tgCfg.configured,
      poolSize: tgCfg.poolIds.length,
      availableCount: tgCfg.poolIds.filter((id) => !chatIdToRoom.has(id)).length,
    },
  });
});

app.get('/api/rooms/:code/telegram-group', (req: Request, res: Response) => {
  const roomCode = sanitizeRoomCode(req.params.code);
  if (!roomCode) {
    res.status(400).json({ error: 'کد اتاق نامعتبر است.' });
    return;
  }
  const tgCfg = getTelegramPoolConfig();
  const assignment = roomTelegramAssignments.get(roomCode) ?? null;
  res.json({
    roomCode,
    configured: tgCfg.configured,
    poolSize: tgCfg.poolIds.length,
    availableCount: tgCfg.poolIds.filter((id) => !chatIdToRoom.has(id)).length,
    assignment,
  });
});

app.post('/api/rooms/:code/telegram-group', async (req: Request, res: Response) => {
  const roomCode = sanitizeRoomCode(req.params.code);
  if (!roomCode) {
    res.status(400).json({ error: 'کد اتاق نامعتبر است.' });
    return;
  }

  const existing = roomTelegramAssignments.get(roomCode);
  if (existing && existing.source === 'bot_pool') {
    res.json({ configured: true, assignment: existing, reused: true });
    return;
  }

  const tgCfg = getTelegramPoolConfig();
  if (!tgCfg.configured) {
    res.status(503).json({
      configured: false,
      mode: 'setup_required',
      roomCode,
      error:
        'ربات تلگرام یا استخر گروه‌ها روی سرور تنظیم نشده است. متغیرهای TELEGRAM_BOT_TOKEN و TELEGRAM_GROUP_POOL_IDS را تنظیم کنید یا لینک گروه خود را متصل نمایید.',
    });
    return;
  }

  const freeChatId = tgCfg.poolIds.find((id) => !chatIdToRoom.has(id));
  if (!freeChatId) {
    res.status(409).json({
      configured: true,
      error: 'همه گروه‌های صوتی استخر در حال استفاده هستند. کمی بعد دوباره تلاش کنید.',
    });
    return;
  }

  const memberLimit = Math.min(12, Math.max(3, Number(req.body?.memberLimit ?? 12)));
  const expiresAtEpoch = Math.floor(Date.now() / 1000) + 2 * 60 * 60; // 2 hours

  try {
    const [chatRes, inviteRes] = await Promise.all([
      callTelegramBot<{ title?: string }>(tgCfg.token, 'getChat', { chat_id: freeChatId }),
      callTelegramBot<{ invite_link: string }>(tgCfg.token, 'createChatInviteLink', {
        chat_id: freeChatId,
        name: `LIMOO SPY #${roomCode}`,
        expire_date: expiresAtEpoch,
        member_limit: memberLimit,
      }),
    ]);

    if (!inviteRes.ok || !inviteRes.result?.invite_link) {
      res.status(502).json({
        configured: true,
        error: inviteRes.description || 'ساخت لینک دعوت از API تلگرام ناموفق بود.',
      });
      return;
    }

    // Best-effort rename to highlight current room code (ignores permission mismatch gracefully)
    const desiredTitle = `LIMOO SPY · اتاق #${roomCode}`;
    callTelegramBot(tgCfg.token, 'setChatTitle', {
      chat_id: freeChatId,
      title: desiredTitle,
    }).catch(() => undefined);

    const assignment: TelegramGroupAssignment = {
      roomCode,
      source: 'bot_pool',
      chatId: freeChatId,
      title: chatRes.ok && chatRes.result?.title ? desiredTitle : `گروه صوتی اتاق #${roomCode}`,
      inviteLink: inviteRes.result.invite_link,
      voiceChatUrl: buildVoiceChatLink(inviteRes.result.invite_link, freeChatId),
      assignedAt: new Date().toISOString(),
      expiresAt: new Date(expiresAtEpoch * 1000).toISOString(),
    };

    roomTelegramAssignments.set(roomCode, assignment);
    chatIdToRoom.set(freeChatId, roomCode);
    broadcastRoomTelegramUpdate(roomCode, assignment);

    res.json({ configured: true, assignment, reused: false });
  } catch {
    res.status(502).json({
      configured: true,
      error: 'ارتباط با سرور تلگرام برقرار نشد. وضعیت توکن و دسترسی ادمین ربات را بررسی کنید.',
    });
  }
});

app.post('/api/rooms/:code/telegram-group/custom', (req: Request, res: Response) => {
  const roomCode = sanitizeRoomCode(req.params.code);
  if (!roomCode) {
    res.status(400).json({ error: 'کد اتاق نامعتبر است.' });
    return;
  }

  const safeUrl = isSafeTelegramUrl(req.body?.inviteLink);
  if (!safeUrl) {
    res.status(400).json({ error: 'فقط لینک معتبر تلگرام (https://t.me/... یا tg://...) مجاز است.' });
    return;
  }

  const title = sanitizeText(req.body?.title, 48) || `گروه صوتی اتاق #${roomCode}`;
  const assignment: TelegramGroupAssignment = {
    roomCode,
    source: 'custom_link',
    title,
    inviteLink: safeUrl,
    voiceChatUrl: buildVoiceChatLink(safeUrl),
    assignedAt: new Date().toISOString(),
  };

  const prev = roomTelegramAssignments.get(roomCode);
  if (prev?.chatId && chatIdToRoom.get(prev.chatId) === roomCode) {
    chatIdToRoom.delete(prev.chatId);
  }
  roomTelegramAssignments.set(roomCode, assignment);
  broadcastRoomTelegramUpdate(roomCode, assignment);

  res.json({ ok: true, assignment });
});

app.post('/api/rooms/:code/telegram-group/release', async (req: Request, res: Response) => {
  const roomCode = sanitizeRoomCode(req.params.code);
  if (!roomCode) {
    res.status(400).json({ error: 'کد اتاق نامعتبر است.' });
    return;
  }

  const existing = roomTelegramAssignments.get(roomCode);
  if (!existing) {
    res.json({ ok: true, released: false });
    return;
  }

  roomTelegramAssignments.delete(roomCode);
  if (existing.chatId && chatIdToRoom.get(existing.chatId) === roomCode) {
    chatIdToRoom.delete(existing.chatId);
    const tgCfg = getTelegramPoolConfig();
    if (tgCfg.token && existing.inviteLink) {
      callTelegramBot(tgCfg.token, 'revokeChatInviteLink', {
        chat_id: existing.chatId,
        invite_link: existing.inviteLink,
      }).catch(() => undefined);
    }
  }

  broadcastRoomTelegramUpdate(roomCode, null);
  res.json({ ok: true, released: true });
});

// ---------------- WebRTC WebSocket Signaling Server ----------------

interface VoicePeer {
  peerId: string;
  name: string;
  avatar: string;
  muted: boolean;
  speaking: boolean;
  handRaised: boolean;
  ws: WebSocket;
  isAlive: boolean;
}

const voiceRooms = new Map<string, Map<string, VoicePeer>>();

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastToRoom(
  roomCode: string,
  payload: Record<string, unknown>,
  excludePeerId?: string,
): void {
  const peers = voiceRooms.get(roomCode);
  if (!peers) return;
  for (const [id, peer] of peers.entries()) {
    if (excludePeerId && id === excludePeerId) continue;
    sendJson(peer.ws, payload);
  }
}

function broadcastRoomTelegramUpdate(
  roomCode: string,
  assignment: TelegramGroupAssignment | null,
): void {
  broadcastToRoom(roomCode, {
    type: 'telegram:group-updated',
    assignment,
  });
}

function serializePeer(p: VoicePeer) {
  return {
    peerId: p.peerId,
    name: p.name,
    avatar: p.avatar,
    muted: p.muted,
    speaking: p.speaking,
    handRaised: p.handRaised,
  };
}

function removePeerFromRoom(roomCode: string, peerId: string): void {
  const peers = voiceRooms.get(roomCode);
  if (!peers) return;
  if (peers.delete(peerId)) {
    broadcastToRoom(roomCode, { type: 'voice:peer-left', peerId });
  }
  if (peers.size === 0) {
    voiceRooms.delete(roomCode);
  }
}

const server = http.createServer(app);
const wss = new WebSocketServer({
  server,
  path: '/ws/voice',
  maxPayload: MAX_SIGNAL_BYTES,
});

wss.on('connection', (ws: WebSocket) => {
  let activeRoomCode: string | null = null;
  let activePeerId: string | null = null;

  const markAlive = () => {
    if (activeRoomCode && activePeerId) {
      const peer = voiceRooms.get(activeRoomCode)?.get(activePeerId);
      if (peer) peer.isAlive = true;
    }
  };

  ws.on('pong', markAlive);

  ws.on('message', (rawData) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(rawData)) as Record<string, unknown>;
    } catch {
      sendJson(ws, { type: 'voice:error', message: 'فرمت پیام نامعتبر است.' });
      return;
    }

    const type = sanitizeText(msg.type, 40);

    if (type === 'voice:join') {
      const roomCode = sanitizeRoomCode(msg.roomCode);
      const peerId = sanitizeText(msg.peerId, 64);
      const name = sanitizeText(msg.name, 32) || 'مأمور';
      const rawAvatar = typeof msg.avatar === 'string' ? msg.avatar.trim() : '';
      const avatar =
        rawAvatar.startsWith('/src/assets/') || rawAvatar.startsWith('https://')
          ? rawAvatar.slice(0, 260)
          : '';

      if (!roomCode || !peerId) {
        sendJson(ws, { type: 'voice:error', message: 'کد اتاق یا شناسه بازیکن نامعتبر است.' });
        return;
      }

      if (activeRoomCode && activePeerId && (activeRoomCode !== roomCode || activePeerId !== peerId)) {
        removePeerFromRoom(activeRoomCode, activePeerId);
      }

      let peers = voiceRooms.get(roomCode);
      if (!peers) {
        peers = new Map();
        voiceRooms.set(roomCode, peers);
      }

      if (!peers.has(peerId) && peers.size >= MAX_PEERS_PER_ROOM) {
        sendJson(ws, { type: 'voice:error', message: 'ظرفیت اتاق صوتی تکمیل است.' });
        return;
      }

      const existingPeer = peers.get(peerId);
      if (existingPeer && existingPeer.ws !== ws) {
        try {
          existingPeer.ws.close(1000, 'reconnected');
        } catch {
          // ignore
        }
      }

      const peer: VoicePeer = {
        peerId,
        name,
        avatar,
        muted: Boolean(msg.muted),
        speaking: false,
        handRaised: Boolean(msg.handRaised),
        ws,
        isAlive: true,
      };

      peers.set(peerId, peer);
      activeRoomCode = roomCode;
      activePeerId = peerId;

      const existingList = Array.from(peers.values())
        .filter((item) => item.peerId !== peerId)
        .map(serializePeer);

      sendJson(ws, {
        type: 'voice:joined',
        roomCode,
        peerId,
        peers: existingList,
        telegramGroup: roomTelegramAssignments.get(roomCode) ?? null,
      });

      broadcastToRoom(
        roomCode,
        {
          type: 'voice:peer-joined',
          peer: serializePeer(peer),
        },
        peerId,
      );
      return;
    }

    if (!activeRoomCode || !activePeerId) {
      sendJson(ws, { type: 'voice:error', message: 'ابتدا باید وارد اتاق صوتی شوید.' });
      return;
    }

    markAlive();
    const roomPeers = voiceRooms.get(activeRoomCode);
    const selfPeer = roomPeers?.get(activePeerId);
    if (!roomPeers || !selfPeer) return;

    if (type === 'voice:leave') {
      removePeerFromRoom(activeRoomCode, activePeerId);
      activeRoomCode = null;
      activePeerId = null;
      return;
    }

    if (type === 'voice:state') {
      if (typeof msg.muted === 'boolean') selfPeer.muted = msg.muted;
      if (typeof msg.speaking === 'boolean') selfPeer.speaking = selfPeer.muted ? false : msg.speaking;
      if (typeof msg.handRaised === 'boolean') selfPeer.handRaised = msg.handRaised;

      broadcastToRoom(
        activeRoomCode,
        {
          type: 'voice:peer-state',
          peer: serializePeer(selfPeer),
        },
        activePeerId,
      );
      return;
    }

    if (type === 'voice:reaction') {
      const emoji = sanitizeText(msg.emoji, 8);
      if (!emoji) return;
      broadcastToRoom(activeRoomCode, {
        type: 'voice:reaction',
        fromPeerId: activePeerId,
        name: selfPeer.name,
        emoji,
      });
      return;
    }

    if (type === 'voice:offer' || type === 'voice:answer' || type === 'voice:ice-candidate') {
      const toPeerId = sanitizeText(msg.toPeerId, 64);
      const targetPeer = roomPeers.get(toPeerId);
      if (!targetPeer || toPeerId === activePeerId) return;

      // Stamp authoritative fromPeerId server-side so peers cannot spoof signaling origin
      sendJson(targetPeer.ws, {
        type,
        fromPeerId: activePeerId,
        ...(type === 'voice:ice-candidate'
          ? { candidate: msg.candidate }
          : { sdp: msg.sdp }),
      });
    }
  });

  ws.on('close', () => {
    if (activeRoomCode && activePeerId) {
      const current = voiceRooms.get(activeRoomCode)?.get(activePeerId);
      // Only remove if this exact socket is still the active connection (guards reconnect race)
      if (current && current.ws === ws) {
        removePeerFromRoom(activeRoomCode, activePeerId);
      }
    }
  });

  ws.on('error', () => {
    if (activeRoomCode && activePeerId) {
      const current = voiceRooms.get(activeRoomCode)?.get(activePeerId);
      if (current && current.ws === ws) {
        removePeerFromRoom(activeRoomCode, activePeerId);
      }
    }
  });
});

// Keepalive ping to evict dead sockets
const pingTimer = setInterval(() => {
  for (const [roomCode, peers] of voiceRooms.entries()) {
    for (const [peerId, peer] of peers.entries()) {
      if (!peer.isAlive) {
        try {
          peer.ws.terminate();
        } catch {
          // ignore
        }
        removePeerFromRoom(roomCode, peerId);
        continue;
      }
      peer.isAlive = false;
      try {
        peer.ws.ping();
      } catch {
        // ignore
      }
    }
  }
}, 25_000);
pingTimer.unref();

// ---------------- Vite Dev / Static Prod Mounting ----------------

async function start() {
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist/index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`LIMOO SPY server listening on http://localhost:${PORT} (WebRTC WS: /ws/voice)`);
  });
}

start().catch((err) => {
  console.error('Failed to start LIMOO SPY server:', err);
  process.exit(1);
});
