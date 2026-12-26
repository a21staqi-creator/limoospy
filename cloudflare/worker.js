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

const SERVER_WORDS = [
 {id:"locations",label:"مکان‌های مخفی",words:["فرودگاه","کتابخانه","زیردریایی","موزه","مترو","بیمارستان","سفارتخانه","کشتی","رصدخانه","کافه"]},
 {id:"jobs",label:"مشاغل و نقش‌ها",words:["جراح","خلبان","معمار","روزنامه‌نگار","آشپز","کارآگاه","مهندس","عکاس"]},
 {id:"foods",label:"غذاها و نوشیدنی‌ها",words:["ته‌چین","قورمه‌سبزی","سوشی","پیتزا","آش","اسپرسو","فلافل","لیموناد"]},
 {id:"tech",label:"فناوری و امنیت",words:["سرور","رمزنگاری","ماهواره","فایروال","هوش‌مصنوعی","دیتاسنتر","کلید","پروتکل"]},
 {id:"travel",label:"سفر و مقصدها",words:["اصفهان","توکیو","استانبول","کیش","ونیز","دبی","پاریس","شیراز"]}
];
function pickRandom(items){const a=crypto.getRandomValues(new Uint32Array(1));return items[a[0]%items.length];}
function normalizeGuess(v){return String(v||"").normalize("NFKC").replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/\s+/g," ").trim().toLocaleLowerCase("fa");}

function validMode(mode, maxPlayers) {
  return (mode === "duel" && maxPlayers === 2) ||
    (mode === "classic" && maxPlayers >= 4 && maxPlayers <= 10);
}

export class RoomDurableObject extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    const segments = url.pathname.split("/").filter(Boolean);
    const code = (segments[0] || "").toUpperCase();
    if (!code) return json({ error: "Room code is required." }, 400);
    if (request.method === "POST" && url.pathname.endsWith("/create")) {
      const body = await request.json().catch(() => null);
      if (!body?.hostId || !validMode(body.mode, body.maxPlayers) || typeof body.isPrivate !== "boolean" || !["random","locations","jobs","foods","tech","travel"].includes(body.category || "random")) {
        return json({ error: "Invalid room settings." }, 400);
      }
      const existing = await this.env.LIMOO_SPY_DB.prepare("SELECT id FROM rooms WHERE id = ?").bind(code).first();
      if (existing) return json({ error: "Room code already exists." }, 409);
      const now = Math.floor(Date.now() / 1000);
      try {
        await this.env.LIMOO_SPY_DB.batch([
          this.env.LIMOO_SPY_DB.prepare(
            "INSERT INTO rooms (id, host_telegram_id, status, mode, max_players, is_private, created_at, updated_at, expires_at, category) VALUES (?, ?, 'waiting', ?, ?, ?, ?, ?, ?, ?)"
          ).bind(code, body.hostId, body.mode, body.maxPlayers, body.isPrivate ? 1 : 0, now, now, now + 7200, body.category || "random"),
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

    if (request.method === "GET" && url.pathname.endsWith("/messages")) return this.listMessages(code, actorId, url.searchParams.get("after"));
    if (request.method === "POST" && url.pathname.endsWith("/message")) {
      const body = await request.json().catch(() => null);
      return this.sendMessage(code, actorId, body);
    }
    if (request.method === "POST" && url.pathname.endsWith("/start")) return this.startGame(code, actorId);
    if (request.method === "GET" && url.pathname.endsWith("/game")) return this.gameState(code, actorId);
    if (request.method === "GET" && url.pathname.endsWith("/role")) return this.privateRole(code, actorId);
    if (request.method === "POST" && url.pathname.endsWith("/vote")) {
      const body = await request.json().catch(() => null);
      return this.submitVote(code, actorId, body);
    }
    if (request.method === "POST" && url.pathname.endsWith("/guess")) {
      const body = await request.json().catch(() => null);
      return this.submitSpyGuess(code, actorId, body);
    }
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


  async startGame(code, actorId) {
    const room=await this.env.LIMOO_SPY_DB.prepare("SELECT host_telegram_id,status,mode,category FROM rooms WHERE id=?").bind(code).first();
    if(!room||room.status!=="waiting") return json({error:"این اتاق در وضعیت انتظار نیست."},409);
    if(room.host_telegram_id!==actorId) return json({error:"فقط میزبان می‌تواند بازی را شروع کند."},403);
    if(room.mode!=="classic") return json({error:"فعلاً فقط حالت کلاسیک آنلاین فعال است."},400);
    const q=await this.env.LIMOO_SPY_DB.prepare("SELECT telegram_id,is_ready FROM room_players WHERE room_id=? ORDER BY seat").bind(code).all();
    const ps=q.results||[];
    if(ps.length<4) return json({error:"برای شروع حداقل ۴ بازیکن لازم است."},409);
    if(ps.some(p=>p.is_ready!==1)) return json({error:"همه بازیکنان باید آماده باشند."},409);
    const cat=room.category === "random" ? pickRandom(SERVER_WORDS) : (SERVER_WORDS.find(x => x.id === room.category) || pickRandom(SERVER_WORDS));
    const word=pickRandom(cat.words), spy=pickRandom(ps);
    const gameId=crypto.randomUUID(), now=Math.floor(Date.now()/1000);
    const stmts=[
      this.env.LIMOO_SPY_DB.prepare("INSERT INTO games (id,room_id,status,category,secret_word,spy_telegram_id,current_turn,started_at) VALUES (?,?,'discussion',?,?,?,0,?)").bind(gameId,code,cat.id,word,spy.telegram_id,now),
      this.env.LIMOO_SPY_DB.prepare("UPDATE rooms SET status='playing',round_number=round_number+1,updated_at=? WHERE id=? AND status='waiting'").bind(now,code),
      ...ps.map(p=>this.env.LIMOO_SPY_DB.prepare("INSERT INTO game_players (game_id,telegram_id,role) VALUES (?,?,?)").bind(gameId,p.telegram_id,p.telegram_id===spy.telegram_id?"spy":"civilian"))
    ];
    try{await this.env.LIMOO_SPY_DB.batch(stmts);await this.ctx.storage.put("activeGameId",gameId);return json({ok:true,game:{id:gameId,status:"discussion",playerCount:ps.length,startedAt:now}});}
    catch{return json({error:"شروع بازی انجام نشد؛ دوباره تلاش کنید."},503);}
  }
  async currentGame(code){return this.env.LIMOO_SPY_DB.prepare("SELECT id,room_id,status,category,secret_word,spy_telegram_id,started_at,ended_at,result_json,eliminated_telegram_id FROM games WHERE room_id=? ORDER BY started_at DESC LIMIT 1").bind(code).first();}
  async gameState(code,actorId){
    const m=await this.env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok FROM room_players WHERE room_id=? AND telegram_id=?").bind(code,actorId).first();
    if(!m)return json({error:"شما عضو این اتاق نیستید."},403);
    const g=await this.currentGame(code);if(!g)return json({error:"هنوز مسابقه‌ای شروع نشده است."},404);
    const n=await this.env.LIMOO_SPY_DB.prepare("SELECT (SELECT COUNT(*) FROM game_players WHERE game_id=?) AS players,(SELECT COUNT(*) FROM votes WHERE game_id=?) AS votes,(SELECT has_voted FROM game_players WHERE game_id=? AND telegram_id=?) AS has_voted").bind(g.id,g.id,g.id,actorId).first();
    let result=null;if(g.status==="finished"&&g.result_json){try{result=JSON.parse(g.result_json)}catch{}}
    return json({ok:true,game:{id:g.id,status:g.status,category:g.category,playerCount:n?.players||0,voteCount:n?.votes||0,hasVoted:Boolean(n?.has_voted),startedAt:g.started_at,endedAt:g.ended_at,result}});
  }
  async privateRole(code,actorId){
    const g=await this.currentGame(code);if(!g)return json({error:"مسابقه‌ای فعال نیست."},404);
    const p=await this.env.LIMOO_SPY_DB.prepare("SELECT role FROM game_players WHERE game_id=? AND telegram_id=?").bind(g.id,actorId).first();
    if(!p)return json({error:"شما در این مسابقه حضور ندارید."},403);
    if(g.status==="finished"||g.status==="cancelled")return json({error:"این مسابقه پایان یافته است."},409);
    const cat=SERVER_WORDS.find(x=>x.id===g.category);
    return json({ok:true,assignment:{role:p.role,secretWord:p.role==="spy"?null:g.secret_word,category:g.category,categoryLabel:cat?.label||"دسته‌بندی مخفی"}});
  }
  async finishGame(g,team,reason,eliminatedId,guess=null){
    const now=Math.floor(Date.now()/1000);
    const q=await this.env.LIMOO_SPY_DB.prepare("SELECT telegram_id,role FROM game_players WHERE game_id=?").bind(g.id).all();
    const ps=q.results||[], spyIds=ps.filter(p=>p.role==="spy").map(p=>p.telegram_id);
    const result={winningTeam:team,reason,secretWord:g.secret_word,category:g.category,spyIds,eliminatedPlayerId:eliminatedId,guessedWord:guess,completedAt:now};
    const upd=await this.env.LIMOO_SPY_DB.prepare("UPDATE games SET status='finished',ended_at=?,winning_team=?,result_reason=?,eliminated_telegram_id=?,result_json=? WHERE id=? AND status!='finished'").bind(now,team,reason,eliminatedId,JSON.stringify(result),g.id).run();
    if(!upd.meta?.changes)return result;
    const batch=ps.map(p=>{const won=team==="spies"?p.role==="spy":p.role!=="spy";return this.env.LIMOO_SPY_DB.prepare("UPDATE users SET games_played=games_played+1,games_won=games_won+?,xp=xp+?,updated_at=? WHERE telegram_id=?").bind(won?1:0,won?20:5,now,p.telegram_id)});
    batch.push(this.env.LIMOO_SPY_DB.prepare("UPDATE rooms SET status='finished',updated_at=? WHERE id=?").bind(now,g.room_id));
    await this.env.LIMOO_SPY_DB.batch(batch);return result;
  }
  async submitVote(code,actorId,body){
    const g=await this.currentGame(code);if(!g||g.status!=="discussion")return json({error:"مرحله رأی‌گیری فعال نیست."},409);
    const voter=await this.env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok FROM game_players WHERE game_id=? AND telegram_id=?").bind(g.id,actorId).first();
    if(!voter)return json({error:"شما در این مسابقه نیستید."},403);
    const targetId=typeof body?.targetId==="string"?body.targetId:"";
    if(!targetId||targetId===actorId)return json({error:"یک بازیکن دیگر را انتخاب کنید."},400);
    const target=await this.env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok FROM game_players WHERE game_id=? AND telegram_id=?").bind(g.id,targetId).first();
    if(!target)return json({error:"بازیکن انتخاب‌شده معتبر نیست."},400);
    if (g.status === "discussion") await this.env.LIMOO_SPY_DB.prepare("UPDATE games SET status='voting' WHERE id=? AND status='discussion'").bind(g.id).run();
    try{await this.env.LIMOO_SPY_DB.batch([
      this.env.LIMOO_SPY_DB.prepare("INSERT INTO votes (game_id,voter_telegram_id,target_telegram_id,created_at) VALUES (?,?,?,?)").bind(g.id,actorId,targetId,Math.floor(Date.now()/1000)),
      this.env.LIMOO_SPY_DB.prepare("UPDATE game_players SET has_voted=1 WHERE game_id=? AND telegram_id=?").bind(g.id,actorId)
    ])}catch{return json({error:"رأی شما قبلاً ثبت شده یا قابل ثبت نیست."},409)}
    const [tally,total,voted]=await Promise.all([
      this.env.LIMOO_SPY_DB.prepare("SELECT target_telegram_id,COUNT(*) AS votes FROM votes WHERE game_id=? GROUP BY target_telegram_id ORDER BY votes DESC").bind(g.id).all(),
      this.env.LIMOO_SPY_DB.prepare("SELECT COUNT(*) AS n FROM game_players WHERE game_id=?").bind(g.id).first(),
      this.env.LIMOO_SPY_DB.prepare("SELECT COUNT(*) AS n FROM votes WHERE game_id=?").bind(g.id).first()
    ]);
    if((voted?.n||0)<(total?.n||0))return json({ok:true,submitted:true,voteCount:voted?.n||0,totalPlayers:total?.n||0,resolved:false});
    const rows=tally.results||[], top=rows[0]?.votes||0, leaders=rows.filter(x=>x.votes===top);
    if(leaders.length!==1){const result=await this.finishGame(g,"spies","tie",null);return json({ok:true,submitted:true,resolved:true,result})}
    const outId=leaders[0].target_telegram_id;
    const out=await this.env.LIMOO_SPY_DB.prepare("SELECT role FROM game_players WHERE game_id=? AND telegram_id=?").bind(g.id,outId).first();
    if(out?.role==="spy"){
      await this.env.LIMOO_SPY_DB.prepare("UPDATE games SET status='spy_guess',eliminated_telegram_id=? WHERE id=?").bind(outId,g.id).run();
      return json({ok:true,submitted:true,resolved:true,nextPhase:"spy_guess",eliminatedPlayerId:outId});
    }
    const result=await this.finishGame(g,"spies","wrong_accusation",outId);
    return json({ok:true,submitted:true,resolved:true,result});
  }
  async submitSpyGuess(code,actorId,body){
    const g=await this.currentGame(code);if(!g||g.status!=="spy_guess")return json({error:"مرحله حدس جاسوس فعال نیست."},409);
    if(g.spy_telegram_id!==actorId)return json({error:"فقط جاسوس می‌تواند کلمه را حدس بزند."},403);
    const guess=normalizeGuess(body?.guess);if(guess.length<2||guess.length>80)return json({error:"حدس معتبر وارد کنید."},400);
    const ok=guess===normalizeGuess(g.secret_word);
    const result=await this.finishGame(g,ok?"spies":"civilians",ok?"spy_guessed_word":"spy_failed_guess",g.eliminated_telegram_id,guess);
    return json({ok:true,resolved:true,result});
  }


  async listMessages(code,actorId,afterValue) {
    const game=await this.currentGame(code);
    if(!game)return json({error:"مسابقه‌ای فعال نیست."},404);
    const member=await this.env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok FROM game_players WHERE game_id=? AND telegram_id=?").bind(game.id,actorId).first();
    if(!member)return json({error:"شما عضو این مسابقه نیستید."},403);
    const after=Math.max(0,Number(afterValue)||0);
    const rows=await this.env.LIMOO_SPY_DB.prepare(
      "SELECT m.id,m.sender_telegram_id,m.text,m.kind,m.created_at,u.display_name FROM game_messages m JOIN users u ON u.telegram_id=m.sender_telegram_id WHERE m.game_id=? AND m.created_at>=? ORDER BY m.created_at ASC LIMIT 100"
    ).bind(game.id,after).all();
    return json({ok:true,messages:(rows.results||[]).map(m=>({
      id:m.id,senderId:m.sender_telegram_id,senderName:m.display_name,text:m.text,kind:m.kind,timestamp:m.created_at
    }))});
  }
  async sendMessage(code,actorId,body) {
    const game=await this.currentGame(code);
    if(!game||game.status!=="discussion")return json({error:"گفتگو فقط در مرحله بحث فعال است."},409);
    const member=await this.env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok FROM game_players WHERE game_id=? AND telegram_id=?").bind(game.id,actorId).first();
    if(!member)return json({error:"شما عضو این مسابقه نیستید."},403);
    const value=typeof body?.text==="string"?body.text.trim():"";
    const kind=body?.kind==="question"?"question":"chat";
    if(value.length<1||value.length>500)return json({error:"پیام باید بین ۱ تا ۵۰۰ نویسه باشد."},400);
    const id=crypto.randomUUID(),now=Math.floor(Date.now()/1000);
    await this.env.LIMOO_SPY_DB.prepare(
      "INSERT INTO game_messages (id,game_id,sender_telegram_id,text,kind,created_at) VALUES (?,?,?,?,?,?)"
    ).bind(id,game.id,actorId,value,kind,now).run();
    const sender=await this.env.LIMOO_SPY_DB.prepare("SELECT display_name FROM users WHERE telegram_id=?").bind(actorId).first();
    return json({ok:true,message:{id,senderId:actorId,senderName:sender?.display_name||"بازیکن",text:value,kind,timestamp:now}});
  }

  async roomState(code, actorId) {
    const room = await this.env.LIMOO_SPY_DB.prepare(
      "SELECT id, host_telegram_id, status, mode, max_players, is_private, round_number, created_at, expires_at, category FROM rooms WHERE id = ?"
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
        maxPlayers: room.max_players, isPrivate: Boolean(room.is_private), category: room.category || "random",
        isHost: room.host_telegram_id === actorId, expiresAt: room.expires_at,
        players: (players.results || []).map((p) => ({
          id: p.telegram_id, displayName: p.display_name,
          seat: p.seat, isReady: Boolean(p.is_ready), isHost: p.telegram_id === room.host_telegram_id,
        })),
      },
    });
  }
}


async function telegramApi(env, method, payload) {
  if (!env.TELEGRAM_BOT_TOKEN) return null;
  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) {
    console.error("Telegram Bot API request failed", method, response.status);
    return null;
  }
  return result.result;
}

function botHomeKeyboard(miniAppUrl, isAdmin = false) {
  const playUrl = `${miniAppUrl.replace(/\/$/, "")}/?autostart=1`;
  const rows = [
    [{ text: "🎮 ورود به Mini App", web_app: { url: playUrl } }],
    [{ text: "➕ ساخت اتاق از داخل ربات", callback_data: "game:create" }],
    [
      { text: "📜 قوانین بازی", callback_data: "rules" },
      { text: "🕵️ راهنمای بازی", callback_data: "help" },
    ],
    [{ text: "👤 پروفایل من", callback_data: "profile" }],
  ];
  if (isAdmin) rows.push([{ text: "🛡️ پنل مدیریت", callback_data: "admin:home" }]);
  return { inline_keyboard: rows };
}

function isBotOwner(env, userId) {
  return Boolean(env.OWNER_TELEGRAM_ID && String(userId) === String(env.OWNER_TELEGRAM_ID));
}

async function sendBotHome(env, chatId, compact = false, userId = "") {
  const miniAppUrl = env.MINI_APP_URL || "https://limoo-spy-game.pages.dev";
  const owner = isBotOwner(env, userId);
  const text = compact
    ? "<b>LIMOO SPY</b>\nپرونده آماده است. برای ورود به میز عملیات، بازی را باز کن."
    : "<b>🍋 LIMOO SPY</b>\n<code>TRUST NO ONE.</code>\n\nبه اتاق عملیات خوش آمدی.\nاینجا هر بازیکن رازی دارد و یک نفر حقیقت را پنهان می‌کند.\n\n🎭 نقش محرمانه بگیر، سرنخ‌ها را بررسی کن و جاسوس را پیدا کن.\n\n<i>آماده‌ای وارد بازی شوی؟</i>";
  await telegramApi(env, "sendMessage", {
    chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true,
    reply_markup: botHomeKeyboard(miniAppUrl, owner),
  });
  if (owner) {
    await telegramApi(env, "sendMessage", {
      chat_id: chatId,
      text: "🛡️ <b>مالک اصلی شناسایی شد.</b>\nدسترسی مدیریت فقط به شناسه مالک ثبت‌شده محدود است.",
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: [[{ text: "باز کردن پنل مدیریت", callback_data: "admin:home" }]] },
    });
  }
}

async function adminStats(env) {
  const db = env.LIMOO_SPY_DB;
  const [users, rooms, active, games, finished] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS n FROM users").first(),
    db.prepare("SELECT COUNT(*) AS n FROM rooms").first(),
    db.prepare("SELECT COUNT(*) AS n FROM rooms WHERE status IN ('waiting','playing')").first(),
    db.prepare("SELECT COUNT(*) AS n FROM games").first(),
    db.prepare("SELECT COUNT(*) AS n FROM games WHERE status='finished'").first(),
  ]);
  return { users: users?.n || 0, rooms: rooms?.n || 0, active: active?.n || 0, games: games?.n || 0, finished: finished?.n || 0 };
}

async function sendAdminPanel(env, chatId) {
  const stats = await adminStats(env).catch(() => null);
  const body = stats
    ? `<b>🛡️ LIMOO SPY | مرکز فرماندهی</b>\n<code>OWNER ACCESS • VERIFIED</code>\n\n👥 کاربران ثبت‌شده: <b>${stats.users}</b>\n🚪 کل اتاق‌ها: <b>${stats.rooms}</b>\n🟢 اتاق‌های فعال: <b>${stats.active}</b>\n🎮 کل مسابقه‌ها: <b>${stats.games}</b>\n🏁 مسابقه‌های تمام‌شده: <b>${stats.finished}</b>\n\n<i>وضعیت آمار از پایگاه داده زنده خوانده شده است.</i>`
    : "<b>🛡️ مرکز فرماندهی</b>\nدریافت آمار پایگاه داده ناموفق بود. دوباره تلاش کن.";
  return telegramApi(env, "sendMessage", {
    chat_id: chatId, text: body, parse_mode: "HTML",
    reply_markup: { inline_keyboard: [
      [{ text: "👥 آمار کاربران", callback_data: "admin:users" }, { text: "🎮 آمار بازی‌ها", callback_data: "admin:games" }],
      [{ text: "🚪 اتاق‌های فعال", callback_data: "admin:rooms" }, { text: "🔄 بروزرسانی", callback_data: "admin:refresh" }],
      [{ text: "🏠 منوی اصلی", callback_data: "admin:home_menu" }],
    ] },
  });
}


async function botRoomCall(env, code, actorId, action, method = "GET", body = undefined) {
  const normalized = String(code || "").toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(normalized)) return { ok: false, error: "کد اتاق باید ۶ حرف یا عدد باشد." };
  const stub = env.ROOMS.get(env.ROOMS.idFromName(normalized));
  const target = new URL(`https://room.internal/${normalized}/${action}`);
  target.searchParams.set("actorId", String(actorId));
  const response = await stub.fetch(new Request(target, {
    method,
    headers: { "Content-Type": "application/json" },
    body: method === "POST" ? JSON.stringify(body || {}) : undefined,
  }));
  return response.json().catch(() => ({ ok: false, error: "پاسخ سرور قابل خواندن نبود." }));
}

async function botGetAccount(env, userId) {
  return env.LIMOO_SPY_DB.prepare(
    "SELECT telegram_id, display_name, xp, games_played, games_won FROM users WHERE telegram_id = ?"
  ).bind(String(userId)).first();
}

async function sendBotProfile(env, chatId, userId) {
  const account = await botGetAccount(env, userId);
  const stats = account ? await env.LIMOO_SPY_DB.prepare("SELECT games_played,games_won,xp FROM users WHERE telegram_id=?").bind(String(userId)).first() : null;
  const played = Number(stats?.games_played || 0), won = Number(stats?.games_won || 0);
  const body = `<b>👤 پروفایل مأمور</b>\n<code>LIMOO ID • VERIFIED</code>\n\nنام نمایشی: <b>${escapeHtml(account?.display_name || "انتخاب نشده")}</b>\nتجربه: <b>${Number(stats?.xp || 0)} XP</b>\nبازی‌ها: <b>${played}</b>  |  بردها: <b>${won}</b>\n\nاز منوی زیر برای مدیریت حساب استفاده کن.`;
  return botSend(env, chatId, body, { inline_keyboard: [
    [{ text: "✏️ تغییر نام نمایشی", callback_data: "profile:name" }],
    [{ text: "📊 آمار بازی", callback_data: "profile:stats" }],
    [{ text: "🕹 پروفایل کامل و دستاوردها", web_app: { url: `${(env.MINI_APP_URL || "https://limoo-spy-game.pages.dev").replace(/\\/$/, "")}/?autostart=1&screen=profile` } }],
    [{ text: "↩️ منوی اصلی", callback_data: "home" }],
  ] });
}
async function botSend(env, chatId, text, replyMarkup = undefined) {
  return telegramApi(env, "sendMessage", {
    chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

function botRoomKeyboard(code, isHost = false) {
  const rows = [
    [{ text: "✅ آماده‌ام", callback_data: `game:ready:${code}` }, { text: "🔄 وضعیت اتاق", callback_data: `game:status:${code}` }],
    [{ text: "🎭 دریافت نقش محرمانه", callback_data: `game:role:${code}` }],
  ];
  if (isHost) rows.unshift([{ text: "🚀 شروع عملیات", callback_data: `game:begin:${code}` }]);
  return { inline_keyboard: rows };
}

async function botSendRoom(env, chatId, room) {
  const players = room.players || [];
  const lines = players.map((p, i) => `${i + 1}. ${escapeHtml(p.displayName)} ${p.isHost ? "👑" : ""} ${p.isReady ? "🟢" : "⚪"}`);
  const text = `<b>🎮 اتاق LIMOO SPY</b>\nکد ورود: <code>${room.code}</code>\nوضعیت: ${room.status === "waiting" ? "در انتظار" : room.status === "playing" ? "در حال بازی" : room.status}\nبازیکنان: <b>${players.length}/${room.maxPlayers}</b>\n\n${lines.join("\n")}\n\nبرای دعوت دوستان، کد اتاق را برایشان بفرست. آن‌ها باید ابتدا ربات را Start کنند و سپس <code>/join ${room.code}</code> را بزنند.`;
  return botSend(env, chatId, text, botRoomKeyboard(room.code, room.isHost));
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
}

async function botSendPrivateRole(env, code, playerId, displayName) {
  const role = await botRoomCall(env, code, playerId, "role", "GET");
  if (!role.ok || !role.assignment) return false;
  const assignment = role.assignment;
  const text = assignment.role === "spy"
    ? `<b>🕵️ نقش محرمانه شما: جاسوس</b>\nدسته‌بندی: <b>${escapeHtml(assignment.categoryLabel)}</b>\n\nکلمه مخفی را نمی‌دانی. با دقت به گفت‌وگوها گوش کن و تلاش کن هویتت فاش نشود.\n\n<i>این پیام را به هیچ‌کس نشان نده.</i>`
    : `<b>🛡️ نقش محرمانه شما: شهروند</b>\nکلمه مخفی: <tg-spoiler><b>${escapeHtml(assignment.secretWord)}</b></tg-spoiler>\nدسته‌بندی: <b>${escapeHtml(assignment.categoryLabel)}</b>\n\nبا سؤال‌های هوشمندانه جاسوس را پیدا کن؛ کلمه را مستقیم لو نده.\n\n<i>این پیام خصوصی است.</i>`;
  await botSend(env, playerId, text);
  return true;
}

async function botBroadcastResult(env, gameId, result) {
  const q = await env.LIMOO_SPY_DB.prepare("SELECT telegram_id FROM game_players WHERE game_id = ?").bind(gameId).all();
  const ids = (q.results || []).map((p) => p.telegram_id);
  const winner = result.winningTeam === "spies" ? "🕵️ تیم جاسوس‌ها" : "🛡️ شهروندها";
  const reason = result.reason === "spy_guessed_word" ? "جاسوس کلمه را درست حدس زد." :
    result.reason === "wrong_accusation" ? "شهروندها فرد اشتباهی را انتخاب کردند." :
    result.reason === "tie" ? "رأی‌گیری مساوی شد." : "نتیجه عملیات مشخص شد.";
  const text = `<b>🏁 عملیات به پایان رسید</b>\nبرنده: <b>${winner}</b>\nکلمه مخفی: <b>${escapeHtml(result.secretWord)}</b>\n${reason}`;
  await Promise.all(ids.map((id) => botSend(env, id, text)));
}

async function botShowVoteOptions(env, chatId, code, actorId) {
  const state = await botRoomCall(env, code, actorId, "state", "GET");
  if (!state.ok || !state.room) return botSend(env, chatId, state.error || "اتاق پیدا نشد.");
  const players = (state.room.players || []).filter((p) => String(p.id) !== String(actorId));
  if (!players.length) return botSend(env, chatId, "بازیکن دیگری برای رأی دادن وجود ندارد.");
  const keyboard = { inline_keyboard: players.map((p) => [{ text: p.displayName, callback_data: `game:vote:${code}:${p.id}` }]) };
  return botSend(env, chatId, `<b>🗳️ انتخاب مظنون</b>\nبه کدام بازیکن رأی می‌دهی؟\nکد اتاق: <code>${code}</code>`, keyboard);
}

async function handleBotGameAction(env, chatId, userId, action, code, extra = "") {
  const account = await botGetAccount(env, userId);
  if (!account?.display_name) {
    await botSend(env, chatId, "برای ساخت حساب واقعی ابتدا نام نمایشی خودت را ثبت کن:\n<code>/name نام‌دلخواه</code>\n\nشناسه تلگرام تو به حساب متصل می‌شود؛ نام تلگرامت به‌صورت خودکار عمومی نمی‌شود.");
    return;
  }
  if (action === "create") {
    for (let attempt = 0; attempt < 4; attempt++) {
      const roomCode = makeCode();
      const stub = env.ROOMS.get(env.ROOMS.idFromName(roomCode));
      const response = await stub.fetch(`https://room.internal/${roomCode}/create`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: roomCode, hostId: String(userId), mode: "classic", maxPlayers: 10, isPrivate: true, category: "random" }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok && result.room) return botSendRoom(env, chatId, result.room);
      if (response.status !== 409) return botSend(env, chatId, result.error || "ساخت اتاق انجام نشد.");
    }
    return botSend(env, chatId, "ساخت کد یکتا انجام نشد؛ دوباره تلاش کن.");
  }
  if (action === "join") {
    const result = await botRoomCall(env, code, userId, "join", "POST", {});
    return result.room ? botSendRoom(env, chatId, result.room) : botSend(env, chatId, result.error || "ورود به اتاق ناموفق بود.");
  }
  if (action === "status") {
    const result = await botRoomCall(env, code, userId, "state", "GET");
    return result.room ? botSendRoom(env, chatId, result.room) : botSend(env, chatId, result.error || "دریافت وضعیت اتاق ناموفق بود.");
  }
  if (action === "ready") {
    const result = await botRoomCall(env, code, userId, "ready", "POST", { ready: true });
    return result.room ? botSendRoom(env, chatId, result.room) : botSend(env, chatId, result.error || "ثبت آمادگی ناموفق بود.");
  }
  if (action === "begin") {
    const result = await botRoomCall(env, code, userId, "start", "POST", {});
    if (!result.ok) return botSend(env, chatId, result.error || "شروع بازی ناموفق بود.");
    const q = await env.LIMOO_SPY_DB.prepare("SELECT telegram_id, display_name FROM room_players JOIN users USING (telegram_id) WHERE room_id = ?").bind(code).all();
    const players = q.results || [];
    await Promise.all(players.map((p) => botSendPrivateRole(env, code, p.telegram_id, p.display_name)));
    return botSend(env, chatId, `<b>🚨 عملیات آغاز شد!</b>\nنقش محرمانه برای هر بازیکن در گفت‌وگوی خصوصی ربات ارسال شد.\n\nبرای رأی‌گیری: <code>/vote ${code}</code>\nبرای گفت‌وگو: <code>/say ${code} متن پیام</code>\nبرای دیدن وضعیت: <code>/status ${code}</code>`);
  }
  if (action === "role") {
    const sent = await botSendPrivateRole(env, code, userId, account.display_name);
    return botSend(env, chatId, sent ? "🎭 نقش محرمانه در پیام خصوصی ارسال شد." : "نقش هنوز در دسترس نیست یا عضو این مسابقه نیستی.");
  }
  if (action === "vote") return botShowVoteOptions(env, chatId, code, userId);
  if (action === "cast") {
    const result = await botRoomCall(env, code, userId, "vote", "POST", { targetId: extra });
    if (!result.ok) return botSend(env, chatId, result.error || "ثبت رأی ناموفق بود.");
    if (result.result) {
      await botBroadcastResult(env, (await env.LIMOO_SPY_DB.prepare("SELECT id FROM games WHERE room_id=? ORDER BY started_at DESC LIMIT 1").bind(code).first())?.id, result.result);
    }
    if (result.nextPhase === "spy_guess") {
      const g = await env.LIMOO_SPY_DB.prepare("SELECT spy_telegram_id FROM games WHERE room_id=? ORDER BY started_at DESC LIMIT 1").bind(code).first();
      if (g?.spy_telegram_id) await botSend(env, g.spy_telegram_id, `🕵️ <b>شناسایی شدی!</b>\nبرای حدس نهایی بفرست: <code>/guess ${code} کلمه</code>`);
    }
    return botSend(env, chatId, result.resolved ? "رأی‌گیری انجام شد؛ نتیجه برای بازیکنان ارسال شد." : `رأی ثبت شد. ${result.voteCount}/${result.totalPlayers} رأی دریافت شده.`);
  }
  if (action === "guess") {
    const result = await botRoomCall(env, code, userId, "guess", "POST", { guess: extra });
    if (!result.ok) return botSend(env, chatId, result.error || "ثبت حدس ناموفق بود.");
    const game = await env.LIMOO_SPY_DB.prepare("SELECT id FROM games WHERE room_id=? ORDER BY started_at DESC LIMIT 1").bind(code).first();
    if (result.result && game?.id) await botBroadcastResult(env, game.id, result.result);
    return botSend(env, chatId, "حدس ثبت شد. نتیجه نهایی برای بازیکنان ارسال شد.");
  }
  if (action === "say" || action === "ask") {
    const result = await botRoomCall(env, code, userId, "message", "POST", { text: extra, kind: action === "ask" ? "question" : "chat" });
    return botSend(env, chatId, result.ok ? "پیامت در گفت‌وگوی مشترک بازی ثبت شد و در Mini App هم نمایش داده می‌شود." : (result.error || "ارسال پیام ناموفق بود."));
  }
  if (action === "chat") {
    const result = await botRoomCall(env, code, userId, "messages", "GET");
    const messages = result.messages || [];
    const text = messages.length ? messages.slice(-15).map((m) => `<b>${escapeHtml(m.senderName)}:</b> ${escapeHtml(m.text)}`).join("\n") : "هنوز پیامی در گفت‌وگو ثبت نشده است.";
    return botSend(env, chatId, `<b>💬 گفت‌وگوی مشترک</b>\n${text}`);
  }
}

async function handleTelegramBotUpdate(update, env) {
  if (update?.callback_query) {
    const query = update.callback_query;
    const chatId = query.message?.chat?.id;
    const userId = query.from?.id;
    await telegramApi(env, "answerCallbackQuery", { callback_query_id: query.id });
    if (!chatId || query.message?.chat?.type !== "private") return;
    const data = String(query.data || "");
    if (data.startsWith("game:")) {
      const parts = data.split(":");
      const action = parts[1] || "";
      const code = parts[2] || "";
      const extra = parts[3] || "";
      if (action === "create") return handleBotGameAction(env, chatId, userId, "create", "");
      if (action === "vote") return handleBotGameAction(env, chatId, userId, "cast", code, extra);
      if (["ready","status","begin","role","vote"].includes(action)) {
        return handleBotGameAction(env, chatId, userId, action, code);
      }
    }
    if (data === "profile") return sendBotProfile(env, chatId, userId);
    if (data === "profile:name") {
      return botSend(env, chatId, "✍️ نام نمایشی جدید\nنامی بین ۲ تا ۲۴ نویسه بفرست. این نام برای دیگر بازیکنان نمایش داده می‌شود؛ نام واقعی تلگرامت عمومی نمی‌شود.", {
        force_reply: true, selective: true, input_field_placeholder: "نام دلخواهت را بنویس…"
      });
    }
    if (data === "profile:stats") {
      const account = await botGetAccount(env, userId);
      const stats = account ? await env.LIMOO_SPY_DB.prepare("SELECT games_played,games_won,xp FROM users WHERE telegram_id=?").bind(String(userId)).first() : null;
      const played = Number(stats?.games_played || 0), won = Number(stats?.games_won || 0);
      return botSend(env, chatId, `<b>📊 گزارش عملکرد</b>\nنام: <b>${escapeHtml(account?.display_name || "ثبت‌نشده")}</b>\nکل بازی‌ها: <b>${played}</b>\nبرد: <b>${won}</b>\nباخت: <b>${Math.max(0, played-won)}</b>\nتجربه: <b>${Number(stats?.xp || 0)} XP</b>`, { inline_keyboard: [[{ text: "↩️ بازگشت به پروفایل", callback_data: "profile" }]] });
    }
    if (data.startsWith("admin:")) {
      if (!isBotOwner(env, userId)) {
        await telegramApi(env, "answerCallbackQuery", { callback_query_id: query.id, text: "⛔ دسترسی غیرمجاز", show_alert: true });
        return;
      }
      if (data === "admin:home" || data === "admin:refresh") return sendAdminPanel(env, chatId);
      if (data === "admin:home_menu") return sendBotHome(env, chatId, false, userId);
      const stats = await adminStats(env).catch(() => null);
      let text = "<b>🛡️ گزارش مدیریتی</b>\nاطلاعات در دسترس نیست.";
      if (stats && data === "admin:users") text = `<b>👥 گزارش کاربران</b>\nکاربران ثبت‌شده: <b>${stats.users}</b>`;
      if (stats && data === "admin:games") text = `<b>🎮 گزارش مسابقه‌ها</b>\nکل مسابقه‌ها: <b>${stats.games}</b>\nتمام‌شده: <b>${stats.finished}</b>`;
      if (stats && data === "admin:rooms") text = `<b>🚪 گزارش اتاق‌ها</b>\nکل اتاق‌ها: <b>${stats.rooms}</b>\nفعال: <b>${stats.active}</b>`;
      return telegramApi(env, "sendMessage", { chat_id: chatId, text, parse_mode: "HTML",
        reply_markup: { inline_keyboard: [[{ text: "↩️ بازگشت به پنل", callback_data: "admin:home" }]] } });
    }
    const pages = {
      rules: "<b>📜 قوانین LIMOO SPY</b>\n۱. هر بازیکن نقش محرمانه خودش را دریافت می‌کند.\n۲. شهروندها یک کلمه مشترک می‌بینند؛ جاسوس باید آن را کشف کند.\n۳. با پرسش و گفت‌وگو، به همدیگر شک کنید.\n۴. در رأی‌گیری، فرد مشکوک را انتخاب کنید.\n۵. اگر جاسوس شناسایی شد، فرصت حدس کلمه را دارد.",
      help: "<b>🕵️ راهنمای عملیات</b>\nمی‌توانی کاملاً داخل همین ربات بازی کنی یا Mini App را باز کنی؛ هر دو از یک حساب و یک اتاق استفاده می‌کنند.\n\n<code>/name نام</code> ثبت نام | <code>/create</code> ساخت اتاق | <code>/join CODE</code> ورود به اتاق | <code>/ready CODE</code> آمادگی | <code>/startgame CODE</code> شروع میزبان | <code>/role CODE</code> نقش محرمانه | <code>/vote CODE</code> رأی‌گیری | <code>/say CODE متن</code> گفت‌وگو | <code>/ask CODE متن</code> سؤال | <code>/guess CODE کلمه</code> حدس جاسوس.\n\nحداقل ۴ بازیکن واقعی لازم است.",
      profile: "<b>👤 پروفایل مأمور</b>\nحساب بر اساس شناسه عددی تلگرام است و نام نمایشی را خودت انتخاب می‌کنی. آمار بازی در پایگاه داده مشترک ذخیره می‌شود و از ربات و Mini App قابل مشاهده است.",
    };
    if (data === "rules" || data === "help" || data === "profile") {
      await telegramApi(env, "sendMessage", {
        chat_id: chatId, text: pages[data], parse_mode: "HTML",
        reply_markup: { inline_keyboard: [
          [{ text: "🎮 ورود به بازی", web_app: { url: `${(env.MINI_APP_URL || "https://limoo-spy-game.pages.dev").replace(/\/$/, "")}/?autostart=1` } }],
          [{ text: "↩️ منوی اصلی", callback_data: "home" }],
        ] },
      });
    } else if (data === "home") {
      await sendBotHome(env, chatId, false, userId);
    }
    return;
  }

  const message = update?.message;
  if (!message || message.chat?.type !== "private" || message.from?.is_bot) return;
  const text = typeof message.text === "string" ? message.text.trim() : "";
  if (message.reply_to_message?.text?.startsWith("✍️ نام نمایشی جدید")) {
    const displayName = text.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 24);
    if (displayName.length < 2) return botSend(env, message.chat.id, "نام باید حداقل ۲ نویسه باشد. دوباره از دکمه تغییر نام استفاده کن.");
    const now = Math.floor(Date.now() / 1000);
    await env.LIMOO_SPY_DB.prepare("INSERT INTO users (telegram_id,username,first_name,display_name,created_at,updated_at) VALUES (?, ?, NULL, ?, ?, ?) ON CONFLICT(telegram_id) DO UPDATE SET username=excluded.username,display_name=excluded.display_name,updated_at=excluded.updated_at").bind(String(userId), message.from.username || null, displayName, now, now).run();
    await botSend(env, message.chat.id, `<b>✅ نام نمایشی به‌روزرسانی شد</b>\nنام جدید: <b>${escapeHtml(displayName)}</b>`);
    return sendBotProfile(env, message.chat.id, userId);
  }
  const command = text.split(/\s+/, 1)[0].split("@")[0].toLowerCase();
  const userId = message.from.id;
  const args = text.split(/\s+/);
  const arg1 = args[1] || "";
  const rest = args.slice(2).join(" ").trim();
  if (command === "/name") {
    const displayName = args.slice(1).join(" ").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 24);
    if (displayName.length < 2) return botSend(env, message.chat.id, "نام نمایشی باید بین ۲ تا ۲۴ نویسه باشد.\nنمونه: <code>/name مأمور لیمو</code>");
    const now = Math.floor(Date.now() / 1000);
    await env.LIMOO_SPY_DB.prepare(
      "INSERT INTO users (telegram_id, username, first_name, display_name, created_at, updated_at) VALUES (?, ?, NULL, ?, ?, ?) ON CONFLICT(telegram_id) DO UPDATE SET username=excluded.username, display_name=excluded.display_name, updated_at=excluded.updated_at"
    ).bind(String(userId), message.from.username || null, displayName, now, now).run();
    return botSend(env, message.chat.id, `<b>✅ حساب واقعی فعال شد</b>\nنام مأمور: <b>${escapeHtml(displayName)}</b>\nشناسه تلگرام به حساب بازی متصل شد. حالا می‌توانی از <code>/create</code> یا <code>/join CODE</code> استفاده کنی.`);
  }
  if (["/start", "/play", "/menu"].includes(command)) {
    const account = await botGetAccount(env, userId);
    if (!account?.display_name) {
      await botSend(env, message.chat.id, "🍋 <b>به LIMOO SPY خوش آمدی</b>\nبرای ساخت حساب، از دکمه «پروفایل من» در منوی پایین استفاده کن و گزینه «تغییر نام نمایشی» را بزن.\n\nبعد از آن می‌توانی هم از همین ربات و هم از Mini App با یک حساب و یک اتاق بازی کنی.");
    }
    await sendBotHome(env, message.chat.id, command === "/play", userId);
  } else if (command === "/admin") {
    if (!isBotOwner(env, userId)) {
      await telegramApi(env, "sendMessage", { chat_id: message.chat.id, text: "⛔ این بخش فقط برای مدیر اصلی فعال است." });
      return;
    }
    await sendAdminPanel(env, message.chat.id);
  } else if (command === "/create") {
    await handleBotGameAction(env, message.chat.id, userId, "create", "");
  } else if (command === "/join") {
    await handleBotGameAction(env, message.chat.id, userId, "join", arg1);
  } else if (command === "/ready") {
    await handleBotGameAction(env, message.chat.id, userId, "ready", arg1);
  } else if (command === "/startgame") {
    await handleBotGameAction(env, message.chat.id, userId, "begin", arg1);
  } else if (command === "/status") {
    await handleBotGameAction(env, message.chat.id, userId, "status", arg1);
  } else if (command === "/role") {
    await handleBotGameAction(env, message.chat.id, userId, "role", arg1);
  } else if (command === "/vote") {
    await handleBotGameAction(env, message.chat.id, userId, "vote", arg1);
  } else if (command === "/guess") {
    await handleBotGameAction(env, message.chat.id, userId, "guess", arg1, rest);
  } else if (command === "/say") {
    await handleBotGameAction(env, message.chat.id, userId, "say", arg1, rest);
  } else if (command === "/ask") {
    await handleBotGameAction(env, message.chat.id, userId, "ask", arg1, rest);
  } else if (command === "/chat") {
    await handleBotGameAction(env, message.chat.id, userId, "chat", arg1);
  } else if (command === "/help") {
    await telegramApi(env, "sendMessage", {
      chat_id: message.chat.id,
      text: "<b>🕵️ راهنمای LIMOO SPY</b>\nبازی هم از داخل همین ربات و هم از Mini App قابل انجام است. برای ساخت اتاق <code>/create</code>، ورود با کد <code>/join CODE</code> و دیدن همه فرمان‌ها <code>/help</code> را بزن.",
      parse_mode: "HTML",
      reply_markup: botHomeKeyboard(env.MINI_APP_URL || "https://limoo-spy-game.pages.dev", isBotOwner(env, userId)),
    });
  } else if (command === "/rules") {
    await telegramApi(env, "sendMessage", {
      chat_id: message.chat.id,
      text: "<b>📜 قوانین کوتاه</b>\nحداقل ۴ نفر وارد اتاق می‌شوند. سرور نقش‌ها را مخفیانه تقسیم می‌کند. با گفت‌وگو و رأی‌گیری، جاسوس را پیدا کنید؛ اما اگر شناسایی شد، هنوز می‌تواند با حدس کلمه برنده شود.",
      parse_mode: "HTML",
      reply_markup: botHomeKeyboard(env.MINI_APP_URL || "https://limoo-spy-game.pages.dev", isBotOwner(env, userId)),
    });
  } else if (command === "/profile") {
    return sendBotProfile(env, message.chat.id, userId);
  } else {
    await telegramApi(env, "sendMessage", {
      chat_id: message.chat.id,
      text: "پیامت دریافت شد. برای ادامه عملیات از منوی LIMOO SPY استفاده کن.",
      reply_markup: botHomeKeyboard(env.MINI_APP_URL || "https://limoo-spy-game.pages.dev", isBotOwner(env, userId)),
    });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (url.pathname === "/telegram/webhook" && request.method === "POST") {
      const expected = env.TELEGRAM_WEBHOOK_SECRET;
      const supplied = request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
      if (!expected || !safeEqual(expected, supplied)) return json({ ok: false }, 401);
      const update = await request.json().catch(() => null);
      if (!update) return json({ ok: false }, 400);
      await handleTelegramBotUpdate(update, env);
      return json({ ok: true });
    }

    if (url.pathname === "/" || url.pathname === "/api") {
      return json({ name: "LIMOO SPY API", status: "online", version: "0.4.0", stage: "gameplay-beta" });
    }
    if (url.pathname === "/api/health") {
      try {
        const result = await env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok").first();
        return json({
          ok: result?.ok === 1, service: "limoo-spy-api",
          database: result?.ok === 1 ? "connected" : "unavailable",
          telegramAuthConfigured: Boolean(env.TELEGRAM_BOT_TOKEN),
          roomEngine: "gameplay-beta",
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

    const match = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})(?:\/(join|ready|leave|state|start|game|role|vote|guess|messages|message))?$/i);
    if (url.pathname === "/api/rooms" && request.method === "POST") {
      const auth = await authenticate(request, env);
      if (auth.error) return auth.error;
      const body = await request.json().catch(() => null);
      if (!body) return json({ error: "Invalid JSON body." }, 400);
      const mode = body.mode === "duel" ? "duel" : "classic";
      const maxPlayers = Number(body.maxPlayers);
      const isPrivate = body.isPrivate !== false;
      if (!validMode(mode, maxPlayers)) return json({ error: "Classic online rooms need 4–10 seats." }, 400);
      for (let attempt = 0; attempt < 4; attempt++) {
        const code = makeCode();
        const id = env.ROOMS.idFromName(code);
        const stub = env.ROOMS.get(id);
        const response = await stub.fetch(`https://room.internal/${code}/create`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, hostId: auth.identity.id, mode, maxPlayers, isPrivate, category: body.category || "random" }),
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
      const method = (action === "state" || action === "game" || action === "role" || action === "messages") ? "GET" : "POST";
      const internal = new URL(`https://room.internal/${code}/${target}`);
      internal.searchParams.set("actorId", auth.identity.id);
      const response = await stub.fetch(new Request(internal, {
        method, headers: request.headers,
        body: method === "POST" ? await request.text() : undefined,
      }));
      // Keep bot DMs synchronized when an action is initiated from the Mini App.
      if (response.ok && ["start", "vote", "guess"].includes(action)) {
        const payload = await response.clone().json().catch(() => null);
        if (action === "start" && payload?.ok) {
          const players = await env.LIMOO_SPY_DB.prepare(
            "SELECT telegram_id, display_name FROM room_players JOIN users USING (telegram_id) WHERE room_id = ?"
          ).bind(code).all();
          await Promise.all((players.results || []).map((p) => botSendPrivateRole(env, code, p.telegram_id, p.display_name)));
        }
        if (action === "vote" && payload?.nextPhase === "spy_guess") {
          const game = await env.LIMOO_SPY_DB.prepare("SELECT spy_telegram_id FROM games WHERE room_id = ? ORDER BY started_at DESC LIMIT 1").bind(code).first();
          if (game?.spy_telegram_id) await botSend(env, game.spy_telegram_id, `🕵️ <b>شناسایی شدی!</b>\nبرای حدس نهایی بفرست: <code>/guess ${code} کلمه</code>`);
        }
        if ((action === "vote" || action === "guess") && payload?.result) {
          const game = await env.LIMOO_SPY_DB.prepare("SELECT id FROM games WHERE room_id = ? ORDER BY started_at DESC LIMIT 1").bind(code).first();
          if (game?.id) await botBroadcastResult(env, game.id, payload.result);
        }
      }
      return response;
    }
    return json({ error: "Not found" }, 404);
  },
};
