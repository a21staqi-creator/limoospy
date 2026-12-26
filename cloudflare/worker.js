import { DurableObject } from "cloudflare:workers";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Telegram-Init-Data",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: cors });
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function verifyTelegramInitData(initData, botToken) {
  if (!initData || !botToken || initData.length > 8192) return null;
  const params = new URLSearchParams(initData);
  const suppliedHash = params.get("hash") || "";
  const authDate = Number(params.get("auth_date") || 0);
  const userRaw = params.get("user");
  if (!/^[a-f0-9]{64}$/i.test(suppliedHash) || !Number.isInteger(authDate) || !userRaw) return null;
  const now = Math.floor(Date.now() / 1000);
  if (authDate > now + 30 || now - authDate > 86400) return null;
  params.delete("hash");
  const checkString = [...params.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`).join("\n");
  const secretKey = await hmac(new TextEncoder().encode("WebAppData"), botToken);
  const calculatedHash = hex(await hmac(secretKey, checkString));
  if (!safeEqual(calculatedHash.toLowerCase(), suppliedHash.toLowerCase())) return null;
  try {
    const user = JSON.parse(userRaw);
    if (!Number.isSafeInteger(user.id) || user.id <= 0) return null;
    return { id: String(user.id), username: typeof user.username === "string" ? user.username.slice(0, 64) : null };
  } catch { return null; }
}
async function authenticate(request, env) {
  if (!env.TELEGRAM_BOT_TOKEN) return { error: json({ error: "Telegram bot secret is not configured." }, 503) };
  const initData = request.headers.get("X-Telegram-Init-Data") || "";
  const identity = await verifyTelegramInitData(initData, env.TELEGRAM_BOT_TOKEN);
  if (!identity) return { error: json({ error: "Telegram authentication failed or expired." }, 401) };
  return { identity };
}
function makeCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}
function validMode(mode, maxPlayers) {
  return (mode === "duel" && maxPlayers === 2) ||
    (mode === "classic" && maxPlayers >= 3 && maxPlayers <= 10);
}

export class RoomDurableObject extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    const segments = url.pathname.split("/").filter(Boolean);
    const code = (segments[0] || "").toUpperCase();
    if (!code) return json({ error: "Room code is required." }, 400);
    if (request.method === "POST" && url.pathname.endsWith("/create")) {
      const body = await request.json().catch(() => null);
      if (!body?.hostId || !validMode(body.mode, body.maxPlayers) || typeof body.isPrivate !== "boolean") {
        return json({ error: "Invalid room settings." }, 400);
      }
      const existing = await this.env.LIMOO_SPY_DB.prepare("SELECT id FROM rooms WHERE id = ?").bind(code).first();
      if (existing) return json({ error: "Room code already exists." }, 409);
      const now = Math.floor(Date.now() / 1000);
      try {
        await this.env.LIMOO_SPY_DB.batch([
          this.env.LIMOO_SPY_DB.prepare(
            "INSERT INTO rooms (id, host_telegram_id, status, mode, max_players, is_private, created_at, updated_at, expires_at) VALUES (?, ?, 'waiting', ?, ?, ?, ?, ?, ?)"
          ).bind(code, body.hostId, body.mode, body.maxPlayers, body.isPrivate ? 1 : 0, now, now, now + 7200),
          this.env.LIMOO_SPY_DB.prepare(
            "INSERT INTO room_players (room_id, telegram_id, seat, is_ready, joined_at) VALUES (?, ?, 0, 1, ?)"
          ).bind(code, body.hostId, now),
        ]);
        await this.ctx.storage.put("roomCode", code);
        return this.roomState(code, body.hostId);
      } catch {
        return json({ error: "Could not create room. Confirm your game profile is registered." }, 409);
      }
    }

    const actorId = url.searchParams.get("actorId") || "";
    if (!actorId) return json({ error: "Authenticated player is required." }, 401);

    if (request.method === "GET" && url.pathname.endsWith("/state")) {
      return this.roomState(code, actorId);
    }
    if (request.method === "POST" && url.pathname.endsWith("/join")) {
      const room = await this.env.LIMOO_SPY_DB.prepare("SELECT status, max_players FROM rooms WHERE id = ?").bind(code).first();
      if (!room || room.status !== "waiting") return json({ error: "Room is unavailable." }, 404);
      const member = await this.env.LIMOO_SPY_DB.prepare(
        "SELECT telegram_id FROM room_players WHERE room_id = ? AND telegram_id = ?"
      ).bind(code, actorId).first();
      if (member) return this.roomState(code, actorId);
      const count = await this.env.LIMOO_SPY_DB.prepare(
        "SELECT COUNT(*) AS count, COALESCE(MAX(seat), -1) + 1 AS next_seat FROM room_players WHERE room_id = ?"
      ).bind(code).first();
      if ((count?.count ?? 0) >= room.max_players) return json({ error: "Room is full." }, 409);
      const now = Math.floor(Date.now() / 1000);
      try {
        await this.env.LIMOO_SPY_DB.prepare(
          "INSERT INTO room_players (room_id, telegram_id, seat, is_ready, joined_at) VALUES (?, ?, ?, 0, ?)"
        ).bind(code, actorId, count.next_seat, now).run();
        await this.env.LIMOO_SPY_DB.prepare("UPDATE rooms SET updated_at = ? WHERE id = ?").bind(now, code).run();
        return this.roomState(code, actorId);
      } catch {
        return json({ error: "Could not join this room." }, 409);
      }
    }
    if (request.method === "POST" && url.pathname.endsWith("/ready")) {
      const body = await request.json().catch(() => ({}));
      const ready = body?.ready === true ? 1 : 0;
      const result = await this.env.LIMOO_SPY_DB.prepare(
        "UPDATE room_players SET is_ready = ? WHERE room_id = ? AND telegram_id = ? AND EXISTS (SELECT 1 FROM rooms WHERE id = ? AND status = 'waiting')"
      ).bind(ready, code, actorId, code).run();
      if (!result.meta?.changes) return json({ error: "Player is not in this waiting room." }, 404);
      return this.roomState(code, actorId);
    }
    if (request.method === "POST" && url.pathname.endsWith("/leave")) {
      const room = await this.env.LIMOO_SPY_DB.prepare("SELECT host_telegram_id, status FROM rooms WHERE id = ?").bind(code).first();
      if (!room) return json({ error: "Room not found." }, 404);
      const now = Math.floor(Date.now() / 1000);
      if (room.host_telegram_id === actorId && room.status === "waiting") {
        await this.env.LIMOO_SPY_DB.prepare("UPDATE rooms SET status = 'cancelled', updated_at = ? WHERE id = ?").bind(now, code).run();
      }
      await this.env.LIMOO_SPY_DB.prepare("DELETE FROM room_players WHERE room_id = ? AND telegram_id = ?").bind(code, actorId).run();
      return json({ ok: true, left: true });
    }
    return json({ error: "Room action not found." }, 404);
  }

  async roomState(code, actorId) {
    const room = await this.env.LIMOO_SPY_DB.prepare(
      "SELECT id, host_telegram_id, status, mode, max_players, is_private, round_number, created_at, expires_at FROM rooms WHERE id = ?"
    ).bind(code).first();
    if (!room) return json({ error: "Room not found." }, 404);
    const membership = await this.env.LIMOO_SPY_DB.prepare(
      "SELECT telegram_id FROM room_players WHERE room_id = ? AND telegram_id = ?"
    ).bind(code, actorId).first();
    if (!membership) return json({ error: "You are not a member of this room." }, 403);
    const players = await this.env.LIMOO_SPY_DB.prepare(
      "SELECT rp.telegram_id, rp.seat, rp.is_ready, u.display_name FROM room_players rp JOIN users u ON u.telegram_id = rp.telegram_id WHERE rp.room_id = ? ORDER BY rp.seat"
    ).bind(code).all();
    return json({
      ok: true,
      room: {
        code: room.id, status: room.status, mode: room.mode,
        maxPlayers: room.max_players, isPrivate: Boolean(room.is_private),
        isHost: room.host_telegram_id === actorId, expiresAt: room.expires_at,
        players: (players.results || []).map((p) => ({
          id: p.telegram_id, displayName: p.display_name,
          seat: p.seat, isReady: Boolean(p.is_ready), isHost: p.telegram_id === room.host_telegram_id,
        })),
      },
    });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (url.pathname === "/" || url.pathname === "/api") {
      return json({ name: "LIMOO SPY API", status: "online", version: "0.3.0", stage: "rooms-beta" });
    }
    if (url.pathname === "/api/health") {
      try {
        const result = await env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok").first();
        return json({
          ok: result?.ok === 1, service: "limoo-spy-api",
          database: result?.ok === 1 ? "connected" : "unavailable",
          telegramAuthConfigured: Boolean(env.TELEGRAM_BOT_TOKEN),
          roomEngine: "rooms-beta",
        });
      } catch { return json({ ok: false, service: "limoo-spy-api", database: "error" }, 503); }
    }
    if (url.pathname === "/api/auth/telegram" && request.method === "POST") {
      if (!env.TELEGRAM_BOT_TOKEN) return json({ error: "Telegram bot secret is not configured on the API." }, 503);
      const body = await request.json().catch(() => null);
      if (!body) return json({ error: "Invalid JSON body." }, 400);
      const initData = request.headers.get("X-Telegram-Init-Data") || body.initData || "";
      const identity = await verifyTelegramInitData(initData, env.TELEGRAM_BOT_TOKEN);
      if (!identity) return json({ error: "Telegram authentication failed or expired." }, 401);
      const displayName = typeof body.displayName === "string"
        ? body.displayName.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 24) : "";
      if (displayName.length < 2) return json({ error: "Choose a display name between 2 and 24 characters." }, 400);
      const now = Math.floor(Date.now() / 1000);
      try {
        await env.LIMOO_SPY_DB.prepare(
          "INSERT INTO users (telegram_id, username, first_name, display_name, created_at, updated_at) VALUES (?, ?, NULL, ?, ?, ?) ON CONFLICT(telegram_id) DO UPDATE SET username=excluded.username, display_name=excluded.display_name, updated_at=excluded.updated_at"
        ).bind(identity.id, identity.username, displayName, now, now).run();
        const account = await env.LIMOO_SPY_DB.prepare(
          "SELECT telegram_id, display_name, xp, games_played, games_won FROM users WHERE telegram_id = ?"
        ).bind(identity.id).first();
        return json({ ok: true, account, loginMode: "silent", notificationsSent: false });
      } catch { return json({ error: "Could not save the game account." }, 503); }
    }

    const match = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})(?:\/(join|ready|leave|state))?$/i);
    if (url.pathname === "/api/rooms" && request.method === "POST") {
      const auth = await authenticate(request, env);
      if (auth.error) return auth.error;
      const body = await request.json().catch(() => null);
      if (!body) return json({ error: "Invalid JSON body." }, 400);
      const mode = body.mode === "duel" ? "duel" : "classic";
      const maxPlayers = Number(body.maxPlayers);
      const isPrivate = body.isPrivate !== false;
      if (!validMode(mode, maxPlayers)) return json({ error: "Classic rooms need 3–10 seats; Duel rooms need exactly 2." }, 400);
      for (let attempt = 0; attempt < 4; attempt++) {
        const code = makeCode();
        const id = env.ROOMS.idFromName(code);
        const stub = env.ROOMS.get(id);
        const response = await stub.fetch(`https://room.internal/${code}/create`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, hostId: auth.identity.id, mode, maxPlayers, isPrivate }),
        });
        if (response.status !== 409) return response;
      }
      return json({ error: "Could not allocate a unique room code. Try again." }, 503);
    }
    if (match) {
      const auth = await authenticate(request, env);
      if (auth.error) return auth.error;
      const code = match[1].toUpperCase();
      const action = match[2] || "state";
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      const target = action === "state" ? "state" : action;
      const method = action === "state" ? "GET" : "POST";
      const internal = new URL(`https://room.internal/${code}/${target}`);
      internal.searchParams.set("actorId", auth.identity.id);
      return stub.fetch(new Request(internal, {
        method, headers: request.headers,
        body: method === "POST" ? await request.text() : undefined,
      }));
    }
    return json({ error: "Not found" }, 404);
  },
};
