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

function botHomeKeyboard(isAdmin = false) {
  const rows = [
    [{ text: "🍋 ورود به دنیای گفتگو", callback_data: "social:discover", style: "success" }],
    [{ text: "⚡ ورود سریع به جمع", callback_data: "social:quick", style: "primary" }],
    [
      { text: "🪪 کارت من", callback_data: "profile" },
      { text: "🧭 فضای لیمو", callback_data: "social:menu:community" },
    ],
    [
      { text: "🛡️ امنیت و حریم خصوصی", callback_data: "social:menu:safety" },
      { text: "🎮 بازی‌ها", callback_data: "social:games" },
    ],
    [{ text: "💬 راهنما و ارتباط با ما", callback_data: "social:help" }],
  ];
  if (isAdmin) rows.push([{ text: "🛠️ اتاق کنترل مدیر", callback_data: "admin:home", style: "danger" }]);
  return { inline_keyboard: rows };
}

function isBotOwner(env, userId) {
  return Boolean(env.OWNER_TELEGRAM_ID && String(userId) === String(env.OWNER_TELEGRAM_ID));
}

async function sendBotHome(env, chatId, compact = false, userId = "") {
  const owner = isBotOwner(env, userId);
  const account = userId ? await botGetAccount(env, userId).catch(() => null) : null;
  const active = userId ? await socialCurrentRoom(env, userId).catch(() => null) : null;
  const title = account?.display_name ? "سلام " + escapeHtml(account.display_name) + " 👋" : "به جمع لیمو خوش اومدی!";
  const text = "<b>🍋 LIMOO SPY</b>  <code>COMMUNITY HUB</code>\n" +
    "<code>━━━━━━━━━━━━━━━━━━</code>\n" +
    "<b>" + title + "</b>\n\n" +
    "اینجا می‌تونی وارد جمع‌های موضوعی بشی، با نام مستعار گفتگو کنی و بازی‌های لیمو رو تجربه کنی.\n\n" +
    (active
      ? "🟢 <b>وضعیت گفتگو:</b> عضو اتاق «" + escapeHtml(active.title) + "» هستی.\n"
      : "⚪ <b>وضعیت گفتگو:</b> هنوز وارد اتاقی نشدی.\n") +
    "\n<code>CHOOSE YOUR NEXT MOVE</code>\n" +
    "<i>گفتگوی عمومی، احترام متقابل و حفظ حریم خصوصی.</i>";
  return botSend(env, chatId, text, botHomeKeyboard(owner));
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
  return env.LIMOO_SPY_DB.prepare("SELECT telegram_id, display_name, xp, games_played, games_won, avatar_key, bio, interests, city_private, age_range_private FROM users WHERE telegram_id = ?").bind(String(userId)).first();
}
const PROFILE_AVATARS = { lemon:"🍋", fox:"🦊", cat:"🐱", bear:"🐻", panda:"🐼", robot:"🤖", star:"🌟", moon:"🌙", game:"🎮", ghost:"👻" };
function avatarEmoji(key) { return PROFILE_AVATARS[key] || PROFILE_AVATARS.lemon; }
async function sendBotProfile(env, chatId, userId) {
  const a = await botGetAccount(env, userId);
  const social = await env.LIMOO_SPY_DB.prepare("SELECT COUNT(*) AS n FROM social_memberships WHERE telegram_id=? AND status='active'").bind(String(userId)).first().catch(() => ({ n: 0 }));
  const body = "<b>🪪 کارت عضویت من</b>\n<code>YOUR LIMOO IDENTITY</code>\n\n" +
    "<b>" + avatarEmoji(a?.avatar_key) + " " + escapeHtml(a?.display_name || "لیمو") + "</b>\n" +
    (a?.bio ? "📝 " + escapeHtml(a.bio) + "\n" : "📝 هنوز بیویی ثبت نکردی.\n") +
    (a?.interests ? "✨ " + escapeHtml(a.interests) + "\n" : "") +
    "\n<code>COMMUNITY ACTIVITY</code>\n" +
    "👥 اتاق فعال: <b>" + Number(social?.n || 0) + "</b>\n" +
    "⭐ امتیاز تجربه: <b>" + Number(a?.xp || 0) + " XP</b>\n" +
    "🎮 بازی‌ها: <b>" + Number(a?.games_played || 0) + "</b> · 🏆 بردها: <b>" + Number(a?.games_won || 0) + "</b>\n\n" +
    "<i>اطلاعات خصوصی مثل شماره، شناسه تلگرام، شهر و سن در کارت عمومی نمایش داده نمی‌شوند.</i>";
  return botSend(env, chatId, body, { inline_keyboard: [
    [{ text: "✏️ شخصی‌سازی کارت", callback_data: "social:edit", style: "primary" }],
    [{ text: "👁️ پیش‌نمایش عمومی", callback_data: "social:preview" }],
    [{ text: "🪩 پیدا کردن جمع", callback_data: "social:discover" }],
    [{ text: "🔐 تنظیمات حریم خصوصی", callback_data: "social:privacy" }],
    [{ text: "🏠 بازگشت به خانه", callback_data: "home" }],
  ] });
}

async function sendProfileEditor(env, chatId, userId) {
  const a = await botGetAccount(env, userId);
  const fields = [
    ["🎭 آواتار", avatarEmoji(a?.avatar_key)],
    ["🪪 نام مستعار", a?.display_name || "لیمو"],
    ["📝 بیوگرافی", a?.bio ? "تکمیل شده" : "تکمیل نشده"],
    ["✨ علایق", a?.interests ? "ثبت شده" : "ثبت نشده"],
    ["📍 شهر خصوصی", a?.city_private ? "ثبت شده" : "ثبت نشده"],
    ["🎂 بازه سنی خصوصی", a?.age_range_private ? "ثبت شده" : "ثبت نشده"],
  ].map(([k,v]) => k + " · <b>" + escapeHtml(v) + "</b>").join("\n");
  return botSend(env, chatId,
    "<b>🧩 استودیوی پروفایل</b>\n<code>MAKE IT YOURS</code>\n\n" + fields +
    "\n\n<i>فقط نام مستعار، آواتار، بیو و علایق در کارت عمومی اتاق نمایش داده می‌شوند. شهر و بازه سنی خصوصی می‌مانند.</i>",
    { inline_keyboard: [
      [{ text: "🎭 انتخاب آواتار", callback_data: "social:avatar" }, { text: "🪪 تغییر نام", callback_data: "social:name" }],
      [{ text: "📝 ویرایش بیو", callback_data: "social:bio" }],
      [{ text: "✨ ویرایش علایق", callback_data: "social:interests" }],
      [{ text: "📍 شهر خصوصی", callback_data: "social:city" }, { text: "🎂 بازه سنی خصوصی", callback_data: "social:age" }],
      [{ text: "🧹 پاک‌سازی بیو", callback_data: "social:clearfield:bio" }, { text: "🧹 پاک‌سازی علایق", callback_data: "social:clearfield:interests" }],
      [{ text: "↩️ بازگشت به کارت من", callback_data: "profile" }],
    ] });
}

async function sendPublicProfile(env,chatId,viewerId,messageId) {
  const msg=await env.LIMOO_SPY_DB.prepare("SELECT room_id,sender_telegram_id FROM social_messages WHERE id=? AND status='visible'").bind(messageId).first();
  if(!msg || String(msg.sender_telegram_id)===String(viewerId)) return botSend(env,chatId,"این پروفایل در دسترس نیست.");
  const viewer=await env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok FROM social_memberships WHERE room_id=? AND telegram_id=? AND status='active'").bind(msg.room_id,String(viewerId)).first();
  const target=await env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok FROM social_memberships WHERE room_id=? AND telegram_id=? AND status='active'").bind(msg.room_id,String(msg.sender_telegram_id)).first();
  const blocked=await env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok FROM social_blocks WHERE (blocker_telegram_id=? AND blocked_telegram_id=?) OR (blocker_telegram_id=? AND blocked_telegram_id=?)").bind(String(viewerId),String(msg.sender_telegram_id),String(msg.sender_telegram_id),String(viewerId)).first();
  if(!viewer || !target || blocked) return botSend(env,chatId,"این پروفایل در دسترس نیست.");
  const a=await botGetAccount(env,msg.sender_telegram_id); if(!a) return botSend(env,chatId,"پروفایل پیدا نشد.");
  const body="<b>"+avatarEmoji(a.avatar_key)+" "+escapeHtml(a.display_name||"عضو لیمو")+"</b>\n<code>LIMOO PUBLIC PROFILE</code>\n\n"+(a.bio?"📝 "+escapeHtml(a.bio)+"\n":"")+(a.interests?"✨ علایق: "+escapeHtml(a.interests)+"\n":"")+"🏆 تجربه: "+Number(a.xp||0)+" XP\n\n<i>شناسه تلگرام، شماره تماس، شهر و سن این عضو نمایش داده نمی‌شود.</i>";
  return botSend(env,chatId,body,{inline_keyboard:[[{text:"🚩 گزارش این عضو",callback_data:"social:reportmember:"+messageId}],[{text:"⛔ مسدودکردن",callback_data:"social:block:"+msg.sender_telegram_id,style:"danger"}],[{text:"↩️ اتاق‌ها",callback_data:"social:discover"}]]});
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


function socialAlias() {
  const bytes = crypto.getRandomValues(new Uint8Array(2));
  return "لیمو-" + [...bytes].map(x => (x % 36).toString(36)).join("").toUpperCase();
}
async function ensureBotUser(env, from) {
  const id = String(from.id), now = Math.floor(Date.now()/1000);
  let account = await botGetAccount(env, id);
  if (!account) {
    const alias = socialAlias();
    await env.LIMOO_SPY_DB.prepare("INSERT OR IGNORE INTO users (telegram_id,username,first_name,display_name,created_at,updated_at) VALUES (?, ?, NULL, ?, ?, ?)")
      .bind(id, from.username || null, alias, now, now).run();
    account = await botGetAccount(env, id);
  } else if (from.username && from.username !== account.username) {
    await env.LIMOO_SPY_DB.prepare("UPDATE users SET username=?,updated_at=? WHERE telegram_id=?").bind(from.username,now,id).run();
  }
  return account;
}
async function socialQuickJoin(env, chatId, userId) {
  await ensureBotUser(env, { id: userId });
  const result = await env.LIMOO_SPY_DB.prepare(
    "SELECT r.id FROM social_rooms r WHERE r.is_active=1 AND (SELECT COUNT(*) FROM social_memberships m WHERE m.room_id=r.id AND m.status='active') < r.max_members AND NOT EXISTS (SELECT 1 FROM social_memberships b WHERE b.room_id=r.id AND b.telegram_id=? AND b.status='banned') ORDER BY (SELECT COUNT(*) FROM social_memberships m WHERE m.room_id=r.id AND m.status='active') ASC, r.id ASC LIMIT 1"
  ).bind(String(userId)).all();
  const room = result.results?.[0];
  if (!room) return botSend(env, chatId,
    "فعلاً اتاق موضوعیِ دارای ظرفیت پیدا نشد. کمی بعد دوباره امتحان کن.",
    { inline_keyboard: [[{ text: "👥 مشاهده اتاق‌ها", callback_data: "social:discover" }], [{ text: "🏠 منوی اصلی", callback_data: "home" }]] });
  return socialJoinRoom(env, chatId, userId, Number(room.id));
}

async function sendSocialRooms(env, chatId, userId) {
  await ensureBotUser(env, { id: userId });
  const result = await env.LIMOO_SPY_DB.prepare(
    "SELECT r.id,r.title,r.description,r.max_members,COUNT(CASE WHEN m.status='active' THEN 1 END) AS members FROM social_rooms r LEFT JOIN social_memberships m ON m.room_id=r.id WHERE r.is_active=1 GROUP BY r.id ORDER BY members ASC,r.id ASC"
  ).all();
  const rooms = result.results || [];
  const rows = rooms.map((room) => [{
    text: "💬 " + room.title + " · " + Number(room.members || 0) + "/" + Number(room.max_members),
    callback_data: "social:join:" + room.id,
    style: "success",
  }]);
  rows.push([{ text: "📜 قوانین و امنیت", callback_data: "social:rules" }]);
  rows.push([{ text: "🏠 منوی اصلی", callback_data: "home" }]);
  const details = rooms.map((room) =>
    "• <b>" + escapeHtml(room.title) + "</b>\n" +
    escapeHtml(room.description || "گفت‌وگوی آزاد درباره این موضوع") +
    " · " + Number(room.members || 0) + " عضو"
  ).join("\n\n");
  return botSend(env, chatId,
    "<b>🍋 LIMOO · اتاق‌های گفتگو</b>\n<code>PUBLIC TOPIC ROOMS</code>\n\n" +
    "موضوعت رو انتخاب کن و وارد گفت‌وگوی عمومی همون جمع شو.\n\n" +
    (details || "فعلاً اتاق فعالی وجود نداره.") +
    "\n\n<i>پیام‌ها برای اعضای همان اتاق ارسال می‌شن. نام مستعار نمایش داده می‌شه؛ اطلاعات تماس و شناسه تلگرام منتشر نمی‌شن.</i>",
    { inline_keyboard: rows });
}

async function socialCurrentRoom(env, userId) {
  return env.LIMOO_SPY_DB.prepare(
    "SELECT m.room_id,m.last_message_at,m.muted_until,r.title,r.description FROM social_memberships m JOIN social_rooms r ON r.id=m.room_id WHERE m.telegram_id=? AND m.status='active' AND r.is_active=1 ORDER BY m.joined_at DESC LIMIT 1"
  ).bind(String(userId)).first();
}

async function sendSocialHistory(env, chatId, userId, roomId = null) {
  const active = roomId
    ? await env.LIMOO_SPY_DB.prepare("SELECT room_id FROM social_memberships WHERE room_id=? AND telegram_id=? AND status='active'").bind(Number(roomId), String(userId)).first()
    : await socialCurrentRoom(env, userId);
  if (!active) return botSend(env, chatId, "برای دیدن تاریخچه، اول وارد یک اتاق شو.", {
    inline_keyboard: [[{ text: "💬 انتخاب اتاق", callback_data: "social:discover" }]],
  });
  const room = await env.LIMOO_SPY_DB.prepare("SELECT title FROM social_rooms WHERE id=? AND is_active=1").bind(active.room_id).first();
  const result = await env.LIMOO_SPY_DB.prepare(
    "SELECT display_name,body,created_at FROM social_messages WHERE room_id=? AND status='visible' ORDER BY created_at DESC LIMIT 15"
  ).bind(active.room_id).all();
  const messages = (result.results || []).reverse();
  const body = messages.map((m) =>
    "<b>" + escapeHtml(m.display_name) + "</b>\n" + escapeHtml(m.body)
  ).join("\n\n");
  return botSend(env, chatId,
    "<b>🕘 تاریخچه · " + escapeHtml(room?.title || "اتاق گفتگو") + "</b>\n\n" +
    (body || "هنوز پیامی در این اتاق ثبت نشده.") +
    "\n\n<i>۱۵ پیام آخر نمایش داده شده‌اند.</i>",
    { inline_keyboard: [[{ text: "↩️ بازگشت به اتاق", callback_data: "social:current" }], [{ text: "🪩 اتاق‌های دیگر", callback_data: "social:discover" }]] });
}

async function socialJoinRoom(env, chatId, userId, roomId) {
  const room = await env.LIMOO_SPY_DB.prepare(
    "SELECT id,title,description,max_members FROM social_rooms WHERE id=? AND is_active=1"
  ).bind(Number(roomId)).first();
  if (!room) return botSend(env, chatId, "این اتاق دیگه در دسترس نیست.", {
    inline_keyboard: [[{ text: "🪩 دیدن جمع‌های فعال", callback_data: "social:discover" }], [{ text: "🏠 خانه", callback_data: "home" }]],
  });
  await ensureBotUser(env, { id: userId });
  const current = await env.LIMOO_SPY_DB.prepare(
    "SELECT status,muted_until FROM social_memberships WHERE room_id=? AND telegram_id=?"
  ).bind(room.id, String(userId)).first();
  if (current?.status === "banned") return botSend(env, chatId,
    "<b>⛔ دسترسی محدود شده</b>\nامکان ورود به این اتاق برای حساب تو غیرفعاله.",
    { inline_keyboard: [[{ text: "🪩 انتخاب اتاق دیگر", callback_data: "social:discover" }], [{ text: "🆘 پشتیبانی", callback_data: "social:help" }]] });
  if (current?.status !== "active") {
    const count = await env.LIMOO_SPY_DB.prepare(
      "SELECT COUNT(*) AS n FROM social_memberships WHERE room_id=? AND status='active'"
    ).bind(room.id).first();
    if (Number(count?.n || 0) >= Number(room.max_members)) return botSend(env, chatId,
      "<b>🚦 ظرفیت این جمع تکمیله</b>\nیک اتاق دیگه رو انتخاب کن یا بعداً برگرد.",
      { inline_keyboard: [[{ text: "🪩 دیدن اتاق‌های دیگر", callback_data: "social:discover" }]] });
    const now = Math.floor(Date.now() / 1000);
    await env.LIMOO_SPY_DB.prepare(
      "UPDATE social_memberships SET status='left' WHERE telegram_id=? AND status='active'"
    ).bind(String(userId)).run();
    await env.LIMOO_SPY_DB.prepare(
      "INSERT INTO social_memberships(room_id,telegram_id,status,joined_at,last_message_at,muted_until) VALUES (?,?,'active',?,0,0) ON CONFLICT(room_id,telegram_id) DO UPDATE SET status='active',joined_at=excluded.joined_at,last_message_at=0,muted_until=0"
    ).bind(room.id, String(userId), now).run();
  }
  const account = await botGetAccount(env, userId);
  const history = await env.LIMOO_SPY_DB.prepare(
    "SELECT display_name,body FROM social_messages WHERE room_id=? AND status='visible' ORDER BY created_at DESC LIMIT 6"
  ).bind(room.id).all();
  const transcript = (history.results || []).reverse().map((m) =>
    "<b>" + escapeHtml(m.display_name) + "</b>: " + escapeHtml(m.body)
  ).join("\n");
  const count = await env.LIMOO_SPY_DB.prepare(
    "SELECT COUNT(*) AS n FROM social_memberships WHERE room_id=? AND status='active'"
  ).bind(room.id).first();
  const muted = Number(current?.muted_until || 0) > Math.floor(Date.now()/1000);
  return botSend(env, chatId,
    "<b>🍋 به جمع «" + escapeHtml(room.title) + "» خوش اومدی!</b>\n" +
    "<code>LIVE TOPIC ROOM · " + Number(count?.n || 0) + "/" + Number(room.max_members) + "</code>\n\n" +
    "🪪 نام نمایشی: <b>" + escapeHtml(account?.display_name || "لیمو") + "</b>\n" +
    "📝 موضوع: " + escapeHtml(room.description || "گفتگوی آزاد") + "\n\n" +
    "<code>━━ آخرین گفتگو ━━</code>\n" +
    (transcript || "هنوز پیامی نیست؛ شروع گفتگو با توئه ✨") +
    "\n\n<i>پیام متنی‌ات رو همین‌جا بفرست تا برای اعضای فعال همین اتاق نمایش داده بشه.</i>",
    { inline_keyboard: [
      [{ text: "👥 اعضای جمع", callback_data: "social:members" }, { text: "🕘 تاریخچه", callback_data: "social:history" }],
      [{ text: muted ? "🔔 فعال‌کردن اعلان‌ها" : "🔕 بی‌صداکردن اعلان‌ها", callback_data: "social:mute" }],
      [{ text: "🛡️ امنیت و گزارش", callback_data: "social:privacy" }, { text: "📜 قوانین", callback_data: "social:rules" }],
      [{ text: "🚪 خروج از جمع", callback_data: "social:leave", style: "danger" }],
      [{ text: "🪩 انتخاب جمع دیگر", callback_data: "social:discover" }, { text: "🏠 خانه", callback_data: "home" }],
    ] });
}


async function sendSocialMembers(env, chatId, userId) {
  const active = await socialCurrentRoom(env, userId);
  if (!active) return botSend(env, chatId, "برای دیدن اعضا اول وارد یک اتاق شو.", {
    inline_keyboard: [[{ text: "🪩 انتخاب اتاق", callback_data: "social:discover" }]],
  });
  const result = await env.LIMOO_SPY_DB.prepare(
    "SELECT u.telegram_id,u.display_name,u.avatar_key,u.bio,u.interests FROM social_memberships m JOIN users u ON u.telegram_id=m.telegram_id WHERE m.room_id=? AND m.status='active' ORDER BY m.joined_at ASC LIMIT 25"
  ).bind(active.room_id).all();
  const members = result.results || [];
  const visible = [];
  for (const member of members) {
    if (String(member.telegram_id) === String(userId)) continue;
    const blocked = await env.LIMOO_SPY_DB.prepare(
      "SELECT 1 AS ok FROM social_blocks WHERE (blocker_telegram_id=? AND blocked_telegram_id=?) OR (blocker_telegram_id=? AND blocked_telegram_id=?)"
    ).bind(String(userId), String(member.telegram_id), String(member.telegram_id), String(userId)).first();
    if (!blocked) visible.push(member);
  }
  const rows = visible.map((member) => [{
    text: avatarEmoji(member.avatar_key) + " " + String(member.display_name || "عضو لیمو").slice(0, 24),
    callback_data: "social:memberid:" + String(member.telegram_id),
  }]);
  rows.push([{ text: "↩️ بازگشت به گفتگو", callback_data: "social:current" }]);
  return botSend(env, chatId,
    "<b>👥 اعضای اتاق · " + escapeHtml(active.title) + "</b>\n" +
    "<code>COMMUNITY MEMBERS</code>\n\n" +
    "اعضای قابل‌نمایش این جمع: <b>" + visible.length + "</b>\n" +
    "برای دیدن کارت عمومی، نام مستعار یک عضو رو انتخاب کن.\n\n" +
    "<i>شناسه تلگرام، شماره تماس، شهر و سن نمایش داده نمی‌شن؛ امکان پیام خصوصی از این فهرست وجود نداره.</i>",
    { inline_keyboard: rows });
}

async function sendRoomMemberProfile(env, chatId, viewerId, targetId) {
  if (!/^\d{1,20}$/.test(String(targetId)) || String(targetId) === String(viewerId))
    return botSend(env, chatId, "این پروفایل در دسترس نیست.");
  const viewerRoom = await socialCurrentRoom(env, viewerId);
  if (!viewerRoom) return botSend(env, chatId, "برای دیدن پروفایل اعضا باید عضو همان اتاق باشی.");
  const target = await env.LIMOO_SPY_DB.prepare(
    "SELECT u.display_name,u.avatar_key,u.bio,u.interests FROM social_memberships m JOIN users u ON u.telegram_id=m.telegram_id WHERE m.room_id=? AND m.telegram_id=? AND m.status='active'"
  ).bind(viewerRoom.room_id, String(targetId)).first();
  if (!target) return botSend(env, chatId, "این عضو دیگر در اتاق حضور نداره.");
  const blocked = await env.LIMOO_SPY_DB.prepare(
    "SELECT 1 AS ok FROM social_blocks WHERE (blocker_telegram_id=? AND blocked_telegram_id=?) OR (blocker_telegram_id=? AND blocked_telegram_id=?)"
  ).bind(String(viewerId), String(targetId), String(targetId), String(viewerId)).first();
  if (blocked) return botSend(env, chatId, "این پروفایل در دسترس نیست.");
  return botSend(env, chatId,
    "<b>" + avatarEmoji(target.avatar_key) + " " + escapeHtml(target.display_name || "عضو لیمو") + "</b>\n" +
    "<code>LIMOO COMMUNITY PROFILE</code>\n\n" +
    (target.bio ? "📝 " + escapeHtml(target.bio) + "\n" : "") +
    (target.interests ? "✨ " + escapeHtml(target.interests) + "\n" : "") +
    "\n<i>این کارت فقط در اتاق مشترک قابل مشاهده است. اطلاعات تماس، شناسه، شهر و سن نمایش داده نمی‌شوند.</i>",
    { inline_keyboard: [
      [{ text: "🚩 گزارش عضو", callback_data: "social:reportmemberid:" + String(targetId), style: "danger" }],
      [{ text: "⛔ مسدودکردن", callback_data: "social:block:" + String(targetId), style: "danger" }],
      [{ text: "👥 بازگشت به اعضا", callback_data: "social:members" }],
    ] });
}

async function socialLeaveRoom(env, chatId, userId) {
  const active = await socialCurrentRoom(env, userId);
  if (!active) return botSend(env, chatId, "در حال حاضر عضو اتاق فعالی نیستی.", {
    inline_keyboard: [[{ text: "🪩 دیدن اتاق‌ها", callback_data: "social:discover" }]],
  });
  const result = await env.LIMOO_SPY_DB.prepare(
    "UPDATE social_memberships SET status='left' WHERE room_id=? AND telegram_id=? AND status='active'"
  ).bind(active.room_id, String(userId)).run();
  return botSend(env, result.meta?.changes
    ? "از اتاق «" + escapeHtml(active.title) + "» خارج شدی. هر زمان بخوای می‌تونی دوباره وارد جمع بشی."
    : "خروج از اتاق انجام نشد؛ دوباره تلاش کن.",
    { inline_keyboard: [[{ text: "🪩 دیدن اتاق‌ها", callback_data: "social:discover" }], [{ text: "🏠 منوی اصلی", callback_data: "home" }]] });
}

function socialUnsafeText(text) {
  if (!text || text.length > 400) return "پیام باید بین ۱ تا ۴۰۰ نویسه باشه.";
  if (/https?:\/\/|www\.|t\.me\/|telegram\.me|@[A-Za-z0-9_]{4,}|(?:\+?\d[\d\s().-]{7,}\d)/i.test(text))
    return "برای حفظ حریم خصوصی، ارسال لینک، آیدی و شماره تماس در اتاق‌ها مجاز نیست.";
  if (/(شماره|آیدی|ایدی|اینستا|تلگرام|واتساپ|اسنپ).{0,30}(بده|بدم|پیام بده|دایرکت|تماس|آیدی|شماره)/i.test(text))
    return "در اتاق عمومی درخواست اطلاعات تماس یا انتقال گفتگو به بیرون مجاز نیست.";
  if (/(.)\1{13,}/u.test(text)) return "پیام تکراری یا اسپم‌مانند قابل ارسال نیست.";
  return "";
}

async function handleSocialText(env, message, userId, text) {
  const active = await socialCurrentRoom(env, userId);
  if (!active) return botSend(env, message.chat.id,
    "برای ارسال پیام، اول وارد یکی از اتاق‌های موضوعی شو.",
    { inline_keyboard: [[{ text: "💬 انتخاب اتاق", callback_data: "social:discover" }]] });
  const clean = String(text || "").replace(/[\u0000-\u001F\u007F]/g, "").trim();
  const unsafe = socialUnsafeText(clean);
  if (unsafe) return botSend(env, message.chat.id, "⚠️ " + unsafe);
  const now = Math.floor(Date.now() / 1000);
  if (now - Number(active.last_message_at || 0) < 2)
    return botSend(env, message.chat.id, "برای جلوگیری از اسپم، بین پیام‌ها کمی فاصله بذار.");
  const rate = await env.LIMOO_SPY_DB.prepare(
    "SELECT COUNT(*) AS n FROM social_messages WHERE sender_telegram_id=? AND created_at>?"
  ).bind(String(userId), now - 60).first();
  if (Number(rate?.n || 0) >= 12)
    return botSend(env, message.chat.id, "برای حفظ کیفیت گفتگو، فعلاً به سقف پیام‌های این دقیقه رسیدی. کمی بعد دوباره بفرست.");
  const duplicate = await env.LIMOO_SPY_DB.prepare(
    "SELECT 1 AS found FROM social_messages WHERE room_id=? AND sender_telegram_id=? AND body=? AND created_at>? LIMIT 1"
  ).bind(active.room_id, String(userId), clean, now - 20).first();
  if (duplicate) return botSend(env, message.chat.id, "این پیام رو همین چند لحظه پیش فرستادی؛ از ارسال تکراری جلوگیری شد.");
  const account = await botGetAccount(env, userId);
  if (!account?.display_name) return botSend(env, message.chat.id, "حساب کاربری آماده نیست؛ دوباره /start رو بزن.");
  const id = crypto.randomUUID();
  await env.LIMOO_SPY_DB.prepare(
    "INSERT INTO social_messages(id,room_id,sender_telegram_id,display_name,body,status,created_at) VALUES (?,?,?,?,?,'visible',?)"
  ).bind(id, active.room_id, String(userId), account.display_name, clean, now).run();
  await env.LIMOO_SPY_DB.prepare(
    "UPDATE social_memberships SET last_message_at=? WHERE room_id=? AND telegram_id=? AND status='active'"
  ).bind(now, active.room_id, String(userId)).run();
  const result = await env.LIMOO_SPY_DB.prepare(
    "SELECT m.telegram_id FROM social_memberships m WHERE m.room_id=? AND m.status='active' AND m.telegram_id<>? AND m.muted_until<? AND NOT EXISTS (SELECT 1 FROM social_blocks b WHERE b.blocker_telegram_id=m.telegram_id AND b.blocked_telegram_id=?) AND NOT EXISTS (SELECT 1 FROM social_blocks b WHERE b.blocker_telegram_id=? AND b.blocked_telegram_id=m.telegram_id)"
  ).bind(active.room_id, String(userId), now, String(userId), String(userId)).all();
  const recipients = (result.results || []).map((r) => r.telegram_id);
  const markup = { inline_keyboard: [
    [{ text: "👤 مشاهده پروفایل عمومی", callback_data: "social:member:" + id }],
    [{ text: "🚩 گزارش پیام", callback_data: "social:report:" + id, style: "danger" }, { text: "⛔ مسدودکردن فرستنده", callback_data: "social:block:" + String(userId), style: "danger" }],
  ] };
  let delivered = 0;
  for (let i = 0; i < recipients.length; i += 15) {
    const batch = recipients.slice(i, i + 15);
    const results = await Promise.all(batch.map((recipient) =>
      botSend(env, recipient,
        "<b>" + escapeHtml(account.display_name) + "</b> · <i>" + escapeHtml(active.title) + "</i>\n" + escapeHtml(clean),
        markup)
    ));
    delivered += results.filter(Boolean).length;
  }
  return botSend(env, message.chat.id,
    "✅ پیام در اتاق «" + escapeHtml(active.title) + "» ثبت شد.\n" +
    "به " + delivered + " عضو از " + recipients.length + " عضوِ قابل‌دسترسی ارسال شد.",
    { inline_keyboard: [
      [{ text: "🕘 تاریخچه", callback_data: "social:history" }, { text: "🔕 اعلان‌ها", callback_data: "social:mute" }],
      [{ text: "🚪 خروج از اتاق", callback_data: "social:leave", style: "danger" }],
      [{ text: "🪩 اتاق‌ها", callback_data: "social:discover" }],
    ] });
}

async function handleSocialCallback(env,chatId,userId,data) {
  const parts=data.split(":");
  const action=parts[1]||"";
  if(action==="menu") {
    const section=parts[2]||"";
    const pages={
      community:["<b>🧭 فضای لیمو</b>\n<code>DISCOVER • JOIN • TALK</code>\n\nجمع‌های موضوعی رو ببین، وارد گفتگوی عمومی شو و اعضای همون جمع رو بشناس.",[
        [{text:"🪩 کشف اتاق‌ها",callback_data:"social:discover",style:"success"}],
        [{text:"⚡ ورود سریع",callback_data:"social:quick",style:"primary"}],
        [{text:"👥 اعضای اتاق من",callback_data:"social:members"}],
        [{text:"🕘 تاریخچه گفتگو",callback_data:"social:history"}],
        [{text:"🏠 خانه",callback_data:"home"}]]],
      safety:["<b>🛡️ مرکز امنیت و حریم خصوصی</b>\n<code>YOUR SAFETY MATTERS</code>\n\nکنترل‌های امنیتی و حریم خصوصی همیشه در دسترس‌اند. اطلاعات تماس یا شناسه شخصی رو در جمع منتشر نکن.",[
        [{text:"🔒 تنظیمات حریم خصوصی",callback_data:"social:privacy"}],
        [{text:"🚫 فهرست مسدودشده‌ها",callback_data:"social:blocked"}],
        [{text:"📜 قوانین گفتگو",callback_data:"social:rules"}],
        [{text:"🆘 راهنمای امنیت",callback_data:"social:help"}],
        [{text:"🏠 خانه",callback_data:"home"}]]]
    };
    const page=pages[section];
    if(!page) return sendBotHome(env,chatId,false,userId);
    return botSend(env,chatId,page[0],{inline_keyboard:page[1]});
  }
  if(action==="games") {
    const appUrl=`${(env.MINI_APP_URL||"https://limoo-spy-game.pages.dev").replace(/\/$/,"")}/?autostart=1`;
    return botSend(env,chatId,
      "<b>🎮 لیمو گیم‌سنتر</b>\n<code>PLAY • CREATE • COMPETE</code>\n\n" +
      "بازی‌ها بخش جداگانه لیمو هستند؛ گفت‌وگوهای عمومی همچنان داخل خود ربات انجام می‌شن.\n\n" +
      "🕵️ <b>جاسوس</b> — نقش مخفی، گفت‌وگو و رأی‌گیری\n" +
      "🎲 <b>میز بازی</b> — ساخت اتاق و دعوت از دوستان\n\n" +
      "<i>برای شروع بازی چندنفره، دوستانت رو دعوت کن؛ این بخش جایگزین چت عمومی نیست.</i>",
      {inline_keyboard:[
        [{text:"🚀 ورود به گیم‌سنتر",web_app:{url:appUrl},style:"success"}],
        [{text:"➕ ساخت بازی داخل ربات",callback_data:"game:create",style:"primary"}],
        [{text:"📖 راهنمای بازی جاسوس",callback_data:"help"}],
        [{text:"💬 بازگشت به گفتگو",callback_data:"social:menu:community"}],
        [{text:"🏠 منوی اصلی",callback_data:"home"}]
      ]});
  }
  if(action==="quick") return socialQuickJoin(env,chatId,userId);
  if(action==="discover") return sendSocialRooms(env,chatId,userId);
  if(action==="join") return socialJoinRoom(env,chatId,userId,Number(parts[2]));
  if(action==="leave") return socialLeaveRoom(env,chatId,userId);
  if(action==="history") return sendSocialHistory(env,chatId,userId);
  if(action==="current") { const active=await socialCurrentRoom(env,userId); return active ? socialJoinRoom(env,chatId,userId,active.room_id) : sendSocialRooms(env,chatId,userId); }
  if(action==="rules") return botSend(env,chatId,"<b>🔒 قوانین گفت‌وگوی LIMOO</b>\n۱. هویت واقعی، شماره، آیدی و لینک شخصی را منتشر نکن.\n۲. ارسال لینک، فایل، تصویر، صدا و اطلاعات تماس در اتاق‌ها غیرفعال است.\n۳. احترام و گفت‌وگوی سالم الزامی است.\n۴. پیام نامناسب را گزارش یا فرستنده را مسدود کن.\n۵. مدیران می‌توانند محتوای گزارش‌شده را بررسی و حذف کنند.\n\nنام مستعار به معنی تضمین امنیت کامل نیست؛ اطلاعات شخصی‌ات را به اشتراک نگذار.",{inline_keyboard:[[{text:"🪩 انتخاب اتاق",callback_data:"social:discover"}],[{text:"🏠 خانه",callback_data:"home"}]]});
  if(action==="help") return botSend(env,chatId,"<b>🆘 راهنمای LIMOO</b>\nبرای گفتگو، اتاق موضوعی انتخاب کن و پیام متنی‌ات را همین‌جا بفرست. کنترل خروج، بی‌صداکردن و گزارش همیشه در دسترس است.",{inline_keyboard:[[{text:"انتخاب اتاق",callback_data:"social:discover"}],[{text:"پروفایل",callback_data:"profile"}]]});
  if(action==="profile") return sendBotProfile(env,chatId,userId);
  if(action==="edit") return sendProfileEditor(env,chatId,userId);
  if(action==="preview") { const a=await botGetAccount(env,userId); return botSend(env,chatId,"<b>"+avatarEmoji(a?.avatar_key)+" "+escapeHtml(a?.display_name||"لیمو")+"</b>\n"+(a?.bio?escapeHtml(a.bio)+"\n":"")+(a?.interests?"✨ "+escapeHtml(a.interests)+"\n":"")+"<i>این اطلاعات برای اعضای اتاق قابل مشاهده است؛ شهر و بازه سنی خصوصی هستند.</i>",{inline_keyboard:[[{text:"✏️ ویرایش",callback_data:"social:edit"}],[{text:"↩️ پروفایل من",callback_data:"profile"}]]}); }
  if(action==="member") return sendPublicProfile(env,chatId,userId,parts[2]||"");
  if(action==="members") return sendSocialMembers(env,chatId,userId);
  if(action==="memberid") return sendRoomMemberProfile(env,chatId,userId,parts[2]||"");
  if(action==="reportmemberid") {
    const room=await socialCurrentRoom(env,userId), target=String(parts[2]||"");
    if(!room || !/^\d{1,20}$/.test(target) || target===String(userId)) return botSend(env,chatId,"این عضو قابل گزارش نیست.");
    const msg=await env.LIMOO_SPY_DB.prepare("SELECT id FROM social_messages WHERE room_id=? AND sender_telegram_id=? AND status='visible' ORDER BY created_at DESC LIMIT 1").bind(room.room_id,target).first();
    if(!msg) return botSend(env,chatId,"پیام قابل گزارشی از این عضو در اتاق پیدا نشد.");
    await env.LIMOO_SPY_DB.prepare("INSERT INTO social_reports(id,reporter_telegram_id,reported_telegram_id,message_id,reason,status,created_at) VALUES (?,?,?,?,?,'pending',?)").bind(crypto.randomUUID(),String(userId),target,msg.id,"profile_report",Math.floor(Date.now()/1000)).run();
    return botSend(env,chatId,"گزارش عضو برای بررسی مدیران ثبت شد.");
  }
  if(action==="avatar") return botSend(env,chatId,"<b>🎭 آواتار خودت رو انتخاب کن</b>",{inline_keyboard:[[{text:"🍋 لیمو",callback_data:"social:setavatar:lemon"},{text:"🦊 روباه",callback_data:"social:setavatar:fox"},{text:"🐱 گربه",callback_data:"social:setavatar:cat"}],[{text:"🐻 خرس",callback_data:"social:setavatar:bear"},{text:"🐼 پاندا",callback_data:"social:setavatar:panda"},{text:"🤖 ربات",callback_data:"social:setavatar:robot"}],[{text:"🌟 ستاره",callback_data:"social:setavatar:star"},{text:"🌙 ماه",callback_data:"social:setavatar:moon"},{text:"🎮 گیمر",callback_data:"social:setavatar:game"}],[{text:"👻 روح",callback_data:"social:setavatar:ghost"}],[{text:"↩️ بازگشت",callback_data:"social:edit"}]]});
  if(action==="setavatar") { const key=parts[2]||"lemon"; if(!Object.prototype.hasOwnProperty.call(PROFILE_AVATARS,key)) return botSend(env,chatId,"این آواتار معتبر نیست."); await env.LIMOO_SPY_DB.prepare("UPDATE users SET avatar_key=?,updated_at=? WHERE telegram_id=?").bind(key,Math.floor(Date.now()/1000),String(userId)).run(); return sendProfileEditor(env,chatId,userId); }
  if(action==="bio" || action==="interests") { const p={bio:"✍️ بیوگرافی LIMOO\nیک معرفی کوتاه تا ۱۶۰ نویسه بفرست؛ لینک و اطلاعات تماس مجاز نیست.",interests:"✍️ علایق LIMOO\nعلایقت رو با ویرگول جدا کن؛ حداکثر ۵ مورد."}; return botSend(env,chatId,p[action],{force_reply:true,selective:true,input_field_placeholder:"پاسخت رو بنویس…"}); }
  if(action==="city") return botSend(env,chatId,"<b>📍 شهر محل زندگی</b>\nیک شهر رو انتخاب کن. این اطلاعات فقط در حساب خصوصی خودت ذخیره می‌شه و هرگز به اعضای اتاق نمایش داده نمی‌شه.",{inline_keyboard:[[{text:"تهران",callback_data:"social:setcity:tehran"},{text:"مشهد",callback_data:"social:setcity:mashhad"},{text:"اصفهان",callback_data:"social:setcity:isfahan"}],[{text:"شیراز",callback_data:"social:setcity:shiraz"},{text:"تبریز",callback_data:"social:setcity:tabriz"},{text:"کرج",callback_data:"social:setcity:karaj"}],[{text:"قم",callback_data:"social:setcity:qom"},{text:"اهواز",callback_data:"social:setcity:ahvaz"},{text:"رشت",callback_data:"social:setcity:rasht"}],[{text:"کرمان",callback_data:"social:setcity:kerman"},{text:"یزد",callback_data:"social:setcity:yazd"},{text:"ارومیه",callback_data:"social:setcity:urmia"}],[{text:"ساری",callback_data:"social:setcity:sari"},{text:"همدان",callback_data:"social:setcity:hamedan"},{text:"کرمانشاه",callback_data:"social:setcity:kermanshah"}],[{text:"شهر دیگر",callback_data:"social:citycustom"},{text:"🧹 حذف شهر",callback_data:"social:clearcity"}],[{text:"↩️ بازگشت",callback_data:"social:edit"}]]});
  if(action==="citycustom") return botSend(env,chatId,"✍️ نام شهر رو بنویس. فقط نام شهر؛ نشانی دقیق وارد نکن. این مورد خصوصی می‌مونه.",{force_reply:true,selective:true,input_field_placeholder:"نام شهر…"});
  if(action==="setcity") { const cities={tehran:"تهران",mashhad:"مشهد",isfahan:"اصفهان",shiraz:"شیراز",tabriz:"تبریز",karaj:"کرج",qom:"قم",ahvaz:"اهواز",rasht:"رشت",kerman:"کرمان",yazd:"یزد",urmia:"ارومیه",sari:"ساری",hamedan:"همدان",kermanshah:"کرمانشاه"}; const v=cities[parts[2]||""]; if(!v) return botSend(env,chatId,"این شهر معتبر نیست."); await env.LIMOO_SPY_DB.prepare("UPDATE users SET city_private=?,updated_at=? WHERE telegram_id=?").bind(v,Math.floor(Date.now()/1000),String(userId)).run(); return sendProfileEditor(env,chatId,userId); }
  if(action==="clearcity") { await env.LIMOO_SPY_DB.prepare("UPDATE users SET city_private='',updated_at=? WHERE telegram_id=?").bind(Math.floor(Date.now()/1000),String(userId)).run(); return sendProfileEditor(env,chatId,userId); }
  if(action==="clearfield") { const field=parts[2]; const cols={bio:"bio",interests:"interests"}; if(!cols[field]) return botSend(env,chatId,"این گزینه معتبر نیست."); await env.LIMOO_SPY_DB.prepare("UPDATE users SET "+cols[field]+"='',updated_at=? WHERE telegram_id=?").bind(Math.floor(Date.now()/1000),String(userId)).run(); return sendProfileEditor(env,chatId,userId); }
  if(action==="age") return botSend(env,chatId,"<b>🎂 بازه سنی (خصوصی)</b>\nاین انتخاب فقط برای خودت ذخیره می‌شه و در پروفایل عمومی نمایش داده نمی‌شه.",{inline_keyboard:[[{text:"زیر ۱۸ سال",callback_data:"social:setage:under18"}],[{text:"۱۸ تا ۲۴",callback_data:"social:setage:18-24"},{text:"۲۵ تا ۳۴",callback_data:"social:setage:25-34"}],[{text:"۳۵ تا ۴۴",callback_data:"social:setage:35-44"},{text:"۴۵ به بالا",callback_data:"social:setage:45plus"}],[{text:"پاک کردن انتخاب",callback_data:"social:setage:none"}],[{text:"↩️ بازگشت",callback_data:"social:edit"}]]});
  if(action==="setage") { const v=parts[2]||"none",ok=["under18","18-24","25-34","35-44","45plus","none"]; if(!ok.includes(v)) return botSend(env,chatId,"این بازه معتبر نیست."); await env.LIMOO_SPY_DB.prepare("UPDATE users SET age_range_private=?,updated_at=? WHERE telegram_id=?").bind(v==="none"?"":v,Math.floor(Date.now()/1000),String(userId)).run(); return sendProfileEditor(env,chatId,userId); }
  if(action==="reportmember") { const m=await env.LIMOO_SPY_DB.prepare("SELECT id,room_id,sender_telegram_id FROM social_messages WHERE id=? AND status='visible'").bind(parts[2]||"").first(); if(!m || m.sender_telegram_id===String(userId)) return botSend(env,chatId,"این عضو قابل گزارش نیست."); const member=await env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok FROM social_memberships WHERE room_id=? AND telegram_id=? AND status='active'").bind(m.room_id,String(userId)).first(); if(!member) return botSend(env,chatId,"این گزارش در دسترس نیست."); await env.LIMOO_SPY_DB.prepare("INSERT INTO social_reports(id,reporter_telegram_id,reported_telegram_id,message_id,reason,status,created_at) VALUES (?,?,?,?,?,'pending',?)").bind(crypto.randomUUID(),String(userId),m.sender_telegram_id,m.id,"profile_report",Math.floor(Date.now()/1000)).run(); return botSend(env,chatId,"گزارش عضو ثبت شد و برای بررسی مدیران ارسال شد."); }
  if(action==="privacy") {
    const active=await socialCurrentRoom(env,userId);
    const muted=Boolean(active && Number(active.muted_until||0)>Math.floor(Date.now()/1000));
    return botSend(env,chatId,
      "<b>🛡️ سپر امنیت و حریم خصوصی</b>\n<code>CONTROL CENTER</code>\n\n" +
      "🪪 هویت تلگرامت برای اعضای اتاق نمایش داده نمی‌شه.\n" +
      "🔗 لینک‌ها و اطلاعات تماس در گفتگو فیلتر می‌شن.\n" +
      "🚫 می‌تونی هر عضو رو مسدود کنی.\n" +
      "🚩 پیام نامناسب رو برای بررسی مدیر گزارش کن.\n" +
      "🔕 اعلان‌های اتاق: <b>"+(active?(muted?"بی‌صدا":"فعال"):"با ورود به اتاق قابل تنظیم")+"</b>\n\n" +
      "<i>ناشناس‌بودن به معنی امنیت کامل نیست؛ اطلاعات شخصی یا تصاویر خصوصی ارسال نکن.</i>",
      {inline_keyboard:[
        ...(active?[[{text:muted?"🔔 فعال‌کردن اعلان‌ها":"🔕 بی‌صداکردن ۲۴ ساعته",callback_data:"social:mute"}]]:[]),
        [{text:"🚫 فهرست مسدودشده‌ها",callback_data:"social:blocked"}],
        [{text:"📜 قوانین جامعه",callback_data:"social:rules"}],
        [{text:"🧭 فضای گفتگو",callback_data:"social:menu:community"}],
        [{text:"🏠 بازگشت به خانه",callback_data:"home"}]
      ]});
  }
  if(action==="blocked") {
    const q=await env.LIMOO_SPY_DB.prepare("SELECT b.blocked_telegram_id,u.display_name FROM social_blocks b JOIN users u ON u.telegram_id=b.blocked_telegram_id WHERE b.blocker_telegram_id=? ORDER BY b.created_at DESC LIMIT 30").bind(String(userId)).all();
    const rows=(q.results||[]).map(x=>[{text:"🔓 رفع مسدودی · "+x.display_name,callback_data:"social:unblock:"+x.blocked_telegram_id}]);
    rows.push([{text:"↩️ حریم خصوصی",callback_data:"social:privacy"}]);
    return botSend(env,chatId,"<b>🚫 کاربران مسدودشده</b>\n"+((q.results||[]).map(x=>"• "+escapeHtml(x.display_name)).join("\n")||"هنوز کاربری رو مسدود نکردی."),{inline_keyboard:rows});
  }
  if(action==="unblock") {
    await env.LIMOO_SPY_DB.prepare("DELETE FROM social_blocks WHERE blocker_telegram_id=? AND blocked_telegram_id=?").bind(String(userId),String(parts[2]||"")).run();
    return handleSocialCallback(env,chatId,userId,"social:blocked");
  }
  if(action==="name") return botSend(env,chatId,"✍️ <b>نام مستعار LIMOO</b>\nنامی ۲ تا ۲۴ نویسه‌ای بفرست. نام واقعی تلگرامت نمایش داده نمی‌شه.",{force_reply:true,selective:true,input_field_placeholder:"نام مستعار جدید"});
  if(action==="mute") {
    const m=await env.LIMOO_SPY_DB.prepare("SELECT room_id,muted_until FROM social_memberships WHERE telegram_id=? AND status='active' ORDER BY joined_at DESC LIMIT 1").bind(String(userId)).first();
    if(!m) return botSend(env,chatId,"اول وارد یک اتاق شو.");
    const now=Math.floor(Date.now()/1000), muted=Number(m.muted_until||0)>now;
    await env.LIMOO_SPY_DB.prepare("UPDATE social_memberships SET muted_until=? WHERE room_id=? AND telegram_id=?").bind(muted?0:now+86400,m.room_id,String(userId)).run();
    return botSend(env,chatId,muted?"اعلان‌های اتاق دوباره فعال شد.":"اعلان‌های اتاق برای ۲۴ ساعت بی‌صدا شد.");
  }
  if(action==="report") {
    const msg=await env.LIMOO_SPY_DB.prepare("SELECT id,room_id,sender_telegram_id FROM social_messages WHERE id=? AND status='visible'").bind(parts[2]||"").first();
    if(!msg || msg.sender_telegram_id===String(userId)) return botSend(env,chatId,"این پیام قابل گزارش نیست.");
    const member=await env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok FROM social_memberships WHERE room_id=? AND telegram_id=? AND status='active'").bind(msg.room_id,String(userId)).first();
    if(!member) return botSend(env,chatId,"برای گزارش باید عضو همان اتاق باشی.");
    await env.LIMOO_SPY_DB.prepare("INSERT INTO social_reports(id,reporter_telegram_id,reported_telegram_id,message_id,reason,status,created_at) VALUES (?,?,?,?,?,'pending',?)").bind(crypto.randomUUID(),String(userId),msg.sender_telegram_id,msg.id,"user_report",Math.floor(Date.now()/1000)).run();
    return botSend(env,chatId,"گزارش ثبت شد و برای بررسی مدیران در صف قرار گرفت. ممنون که به امن‌ترشدن فضا کمک می‌کنی.");
  }
  if(action==="block") {
    const target=String(parts[2]||"");
    if(!/^\d{1,20}$/.test(target)||target===String(userId)) return botSend(env,chatId,"امکان مسدودکردن این حساب وجود نداره.");
    await env.LIMOO_SPY_DB.prepare("INSERT OR IGNORE INTO social_blocks(blocker_telegram_id,blocked_telegram_id,created_at) VALUES (?,?,?)").bind(String(userId),target,Math.floor(Date.now()/1000)).run();
    return botSend(env,chatId,"این کاربر برای تو مسدود شد؛ پیام‌های دو طرف به یکدیگر نمایش داده نمی‌شه.");
  }
  if(action==="games") return botSend(env,chatId,"<b>🎮 فضای بازی‌های LIMOO</b>\nMini App فقط برای بازی‌هاست؛ گفت‌وگوی ناشناس همین‌جا در ربات انجام می‌شه.",{inline_keyboard:[[{text:"🚀 ورود به Mini App بازی‌ها",web_app:{url:`${(env.MINI_APP_URL||"https://limoo-spy-game.pages.dev").replace(/\/$/,"")}/?autostart=1`}}],[{text:"↩️ خانه",callback_data:"home"}]]});
  if(action==="moderation") {
    if(!isBotOwner(env,userId)) return botSend(env,chatId,"این بخش فقط برای مدیر اصلی فعاله.");
    const q=await env.LIMOO_SPY_DB.prepare("SELECT r.id,r.message_id,r.reported_telegram_id,r.created_at,m.display_name,m.body FROM social_reports r JOIN social_messages m ON m.id=r.message_id WHERE r.status='pending' ORDER BY r.created_at ASC LIMIT 10").all();
    if(!q.results?.length) return botSend(env,chatId,"<b>🛡️ صف گزارش‌ها</b>\nگزارش در انتظار بررسی وجود نداره.");
    for(const x of q.results) await botSend(env,chatId,`<b>گزارش پیام</b>\nفرستنده: ${escapeHtml(x.display_name)}\nمتن: ${escapeHtml(x.body)}`,{inline_keyboard:[[{text:"🗑️ حذف پیام و رسیدگی",callback_data:`social:modhide:${x.message_id}`}]]});
    return;
  }
  if(action==="modhide") {
    if(!isBotOwner(env,userId)) return botSend(env,chatId,"دسترسی غیرمجاز.");
    const target=await env.LIMOO_SPY_DB.prepare("SELECT sender_telegram_id,room_id FROM social_messages WHERE id=?").bind(parts[2]||"").first();
    if(target) await env.LIMOO_SPY_DB.prepare("INSERT INTO social_moderation_actions(id,moderator_telegram_id,target_telegram_id,room_id,action,note,created_at) VALUES (?,?,?,?,?,?,?)").bind(crypto.randomUUID(),String(userId),target.sender_telegram_id,target.room_id,"hide_message","گزارش کاربر",Math.floor(Date.now()/1000)).run();
    await env.LIMOO_SPY_DB.prepare("UPDATE social_messages SET status='hidden' WHERE id=?").bind(parts[2]||"").run();
    await env.LIMOO_SPY_DB.prepare("UPDATE social_reports SET status='actioned',reviewed_at=? WHERE message_id=? AND status='pending'").bind(Math.floor(Date.now()/1000),parts[2]||"").run();
    return botSend(env,chatId,"پیام از تاریخچه اتاق حذف و گزارش رسیدگی شد.");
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
    if (data.startsWith("social:")) return handleSocialCallback(env, chatId, userId, data);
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
  const userId = message.from.id;
  const args = text.split(/\s+/);
  const command = (args[0] || "").split("@")[0].toLowerCase();
  const arg1 = args[1] || "";
  const rest = args.slice(2).join(" ").trim();

  if (message.reply_to_message?.text?.startsWith("✍️ بیوگرافی LIMOO")) { const v=text.replace(/[\u0000-\u001F\u007F]/g,"").trim().slice(0,160); if(/https?:\/\/|www\.|t\.me\/|@[A-Za-z0-9_]{4,}|(?:\+?\d[\d\s().-]{7,}\d)/i.test(v)) return botSend(env,message.chat.id,"بیو نباید شامل لینک، آیدی یا شماره تماس باشه."); await env.LIMOO_SPY_DB.prepare("UPDATE users SET bio=?,updated_at=? WHERE telegram_id=?").bind(v,Math.floor(Date.now()/1000),String(userId)).run(); return sendProfileEditor(env,message.chat.id,userId); }
  if (message.reply_to_message?.text?.startsWith("✍️ علایق LIMOO")) { const v=text.replace(/[\u0000-\u001F\u007F]/g,"").split(",").map(x=>x.trim()).filter(Boolean).slice(0,5).join("، ").slice(0,100); if(/https?:\/\/|www\.|t\.me\/|@[A-Za-z0-9_]{4,}|(?:\+?\d[\d\s().-]{7,}\d)/i.test(v)) return botSend(env,message.chat.id,"علایق نباید شامل لینک یا اطلاعات تماس باشه."); await env.LIMOO_SPY_DB.prepare("UPDATE users SET interests=?,updated_at=? WHERE telegram_id=?").bind(v,Math.floor(Date.now()/1000),String(userId)).run(); return sendProfileEditor(env,message.chat.id,userId); }
  if (message.reply_to_message?.text?.startsWith("✍️ نام شهر رو بنویس")) { const v=text.replace(/[\u0000-\u001F\u007F]/g,"").trim().slice(0,40); if(!v || /[0-9@]|https?:\/\/|www\./i.test(v)) return botSend(env,message.chat.id,"فقط نام شهر رو وارد کن؛ نشانی دقیق ننویس."); await env.LIMOO_SPY_DB.prepare("UPDATE users SET city_private=?,updated_at=? WHERE telegram_id=?").bind(v,Math.floor(Date.now()/1000),String(userId)).run(); return sendProfileEditor(env,message.chat.id,userId); }
  if (message.reply_to_message?.text?.startsWith("✍️ نام مستعار LIMOO")) {
    const displayName=text.replace(/[\u0000-\u001F\u007F]/g,"").trim().slice(0,24);
    if(displayName.length<2) return botSend(env,message.chat.id,"نام مستعار باید حداقل ۲ نویسه داشته باشه. دوباره تلاش کن.");
    const now=Math.floor(Date.now()/1000);
    await ensureBotUser(env,message.from);
    await env.LIMOO_SPY_DB.prepare("UPDATE users SET display_name=?,updated_at=? WHERE telegram_id=?").bind(displayName,now,String(userId)).run();
    await botSend(env,message.chat.id,`✅ نام مستعارت به <b>${escapeHtml(displayName)}</b> تغییر کرد.`);
    return sendBotProfile(env,message.chat.id,userId);
  }
  if (message.reply_to_message?.text?.startsWith("✍️ نام نمایشی جدید")) {
    const displayName=text.replace(/[\u0000-\u001F\u007F]/g,"").trim().slice(0,24);
    if(displayName.length<2) return botSend(env,message.chat.id,"نام باید حداقل ۲ نویسه باشه.");
    const now=Math.floor(Date.now()/1000);
    await ensureBotUser(env,message.from);
    await env.LIMOO_SPY_DB.prepare("UPDATE users SET display_name=?,updated_at=? WHERE telegram_id=?").bind(displayName,now,String(userId)).run();
    return sendBotProfile(env,message.chat.id,userId);
  }

  if (["/start","/menu","/home"].includes(command)) {
    await ensureBotUser(env,message.from);
    await telegramApi(env,"setMyCommands",{commands:[{command:"start",description:"شروع و منوی اصلی"},{command:"rooms",description:"پیدا کردن اتاق گفتگو"},{command:"profile",description:"پروفایل و نام مستعار"},{command:"games",description:"ورود به بازی‌ها"},{command:"help",description:"راهنمای LIMOO"}]});
    return sendBotHome(env,message.chat.id,false,userId);
  }
  if (command === "/social" || command === "/rooms") return sendSocialRooms(env,message.chat.id,userId);
  if (command === "/profile") { await ensureBotUser(env,message.from); return sendBotProfile(env,message.chat.id,userId); }
  if (command === "/moderation") return handleSocialCallback(env,message.chat.id,userId,"social:moderation");
  if (command === "/admin") {
    if(!isBotOwner(env,userId)) return botSend(env,message.chat.id,"⛔ این بخش فقط برای مدیر اصلی فعاله.");
    return sendAdminPanel(env,message.chat.id);
  }
  if (command === "/name") {
    const displayName=args.slice(1).join(" ").replace(/[\u0000-\u001F\u007F]/g,"").trim().slice(0,24);
    if(displayName.length<2) return botSend(env,message.chat.id,"نام باید بین ۲ تا ۲۴ نویسه باشه.");
    await ensureBotUser(env,message.from);
    await env.LIMOO_SPY_DB.prepare("UPDATE users SET display_name=?,updated_at=? WHERE telegram_id=?").bind(displayName,Math.floor(Date.now()/1000),String(userId)).run();
    return botSend(env,message.chat.id,"✅ نام مستعارت ذخیره شد.",{inline_keyboard:[[{text:"👤 پروفایل",callback_data:"profile"}]]});
  }
  if (command === "/play" || command === "/games" || command === "/app") {
    const appUrl=`${(env.MINI_APP_URL||"https://limoo-spy-game.pages.dev").replace(/\/$/,"")}/?autostart=1`;
    return botSend(env,message.chat.id,"<b>🎮 LIMOO | بازی‌ها</b>\nچت ناشناس داخل همین رباته؛ Mini App مخصوص بازی‌هاست.",{inline_keyboard:[[{text:"🚀 باز کردن Mini App بازی‌ها",web_app:{url:appUrl}}],[{text:"↩️ منوی اصلی",callback_data:"home"}]]});
  }
  if (command === "/help") return botSend(env,message.chat.id,"<b>🆘 مرکز راهنمای LIMOO</b>\n\n💬 گفتگو: یک جمع موضوعی عمومی انتخاب کن؛ پیام‌ها فقط برای اعضای همان جمع نمایش داده می‌شن.\n🪪 پروفایل: نام مستعار، آواتار و علایقت رو تنظیم کن.\n🛡️ امنیت: گزارش، مسدودسازی و بی‌صداکردن در دسترسه.\n🎮 بازی: از گیم‌سنتر وارد بازی جاسوس شو.\n\n<i>ربات افراد ناشناس رو به گفتگوی خصوصی یک‌به‌یک وصل نمی‌کنه.</i>",{inline_keyboard:[[{text:"🪩 کشف جمع‌ها",callback_data:"social:discover"}],[{text:"🪪 پروفایل",callback_data:"profile"}],[{text:"🛡️ امنیت",callback_data:"social:privacy"}],[{text:"🎮 گیم‌سنتر",callback_data:"social:games"}],[{text:"🏠 خانه",callback_data:"home"}]]});
  if (command === "/rules") return handleSocialCallback(env,message.chat.id,userId,"social:rules");

  // Existing Spy game commands remain available; the game stays secondary to bot-native chat.
  if (command === "/create") return handleBotGameAction(env,message.chat.id,userId,"create","");
  if (command === "/join") return handleBotGameAction(env,message.chat.id,userId,"join",arg1);
  if (command === "/ready") return handleBotGameAction(env,message.chat.id,userId,"ready",arg1);
  if (command === "/startgame") return handleBotGameAction(env,message.chat.id,userId,"begin",arg1);
  if (command === "/status") return handleBotGameAction(env,message.chat.id,userId,"status",arg1);
  if (command === "/role") return handleBotGameAction(env,message.chat.id,userId,"role",arg1);
  if (command === "/vote") return handleBotGameAction(env,message.chat.id,userId,"vote",arg1);
  if (command === "/guess") return handleBotGameAction(env,message.chat.id,userId,"guess",arg1,rest);
  if (command === "/say") return handleBotGameAction(env,message.chat.id,userId,"say",arg1,rest);
  if (command === "/ask") return handleBotGameAction(env,message.chat.id,userId,"ask",arg1,rest);
  if (command === "/chat") return handleBotGameAction(env,message.chat.id,userId,"chat",arg1);
  if (command.startsWith("/")) return botSend(env,message.chat.id,"این دستور رو نمی‌شناسم. از منوی LIMOO استفاده کن.",{inline_keyboard:[[{text:"🏠 منوی اصلی",callback_data:"home"}]]});
  if (typeof message.text !== "string") {
    const active=await env.LIMOO_SPY_DB.prepare("SELECT 1 AS ok FROM social_memberships WHERE telegram_id=? AND status='active'").bind(String(userId)).first().catch(()=>null);
    if(active) return botSend(env,message.chat.id,"فعلاً فقط پیام متنی در اتاق‌ها فعاله؛ عکس، فایل، صدا و ویدیو پذیرفته نمی‌شن.");
    return;
  }
  await ensureBotUser(env,message.from);
  return handleSocialText(env,message,userId,text);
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
