import { DurableObject } from "cloudflare:workers";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Telegram-Init-Data",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: cors });

function hex(bytes) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    "raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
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
  const checkString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = await hmac(new TextEncoder().encode("WebAppData"), botToken);
  const calculatedHash = hex(await hmac(secretKey, checkString));
  if (!safeEqual(calculatedHash.toLowerCase(), suppliedHash.toLowerCase())) return null;

  try {
    const user = JSON.parse(userRaw);
    if (!Number.isSafeInteger(user.id) || user.id <= 0) return null;
    return { id: String(user.id), username: typeof user.username === "string" ? user.username.slice(0, 64) : null };
  } catch {
    return null;
  }
}

export class RoomDurableObject extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return Response.json({ ok: true, service: "limoo-spy-room" });
    }
    return Response.json({ error: "Room engine is not enabled yet." }, { status: 503 });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    if (url.pathname === "/" || url.pathname === "/api") {
      return json({ name: "LIMOO SPY API", status: "online", version: "0.2.0", stage: "telegram-auth" });
    }

    if (url.pathname === "/api/health") {
      try {
        const result = await env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok").first();
        return json({
          ok: result?.ok === 1,
          service: "limoo-spy-api",
          database: result?.ok === 1 ? "connected" : "unavailable",
          telegramAuthConfigured: Boolean(env.TELEGRAM_BOT_TOKEN),
        });
      } catch {
        return json({ ok: false, service: "limoo-spy-api", database: "error" }, 503);
      }
    }

    if (url.pathname === "/api/auth/telegram" && request.method === "POST") {
      if (!env.TELEGRAM_BOT_TOKEN) {
        return json({ error: "Telegram bot secret is not configured on the API." }, 503);
      }
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON body." }, 400);
      }
      const initData = request.headers.get("X-Telegram-Init-Data") || body?.initData || "";
      const identity = await verifyTelegramInitData(initData, env.TELEGRAM_BOT_TOKEN);
      if (!identity) return json({ error: "Telegram authentication failed or expired." }, 401);

      const displayName = typeof body?.displayName === "string"
        ? body.displayName.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 24)
        : "";
      if (displayName.length < 2) {
        return json({ error: "Choose a display name between 2 and 24 characters." }, 400);
      }

      const now = Math.floor(Date.now() / 1000);
      try {
        await env.LIMOO_SPY_DB.prepare(
          "INSERT INTO users (telegram_id, username, first_name, display_name, created_at, updated_at) VALUES (?, ?, NULL, ?, ?, ?) ON CONFLICT(telegram_id) DO UPDATE SET username=excluded.username, display_name=excluded.display_name, updated_at=excluded.updated_at"
        ).bind(identity.id, identity.username, displayName, now, now).run();
        const user = await env.LIMOO_SPY_DB.prepare(
          "SELECT telegram_id, display_name, xp, games_played, games_won FROM users WHERE telegram_id = ?"
        ).bind(identity.id).first();
        return json({ ok: true, account: user, loginMode: "silent", notificationsSent: false });
      } catch {
        return json({ error: "Could not save the game account." }, 503);
      }
    }

    return json({ error: "Not found" }, 404);
  },
};
