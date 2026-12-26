import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Copy, Check, Share2, Crown, Play, UserPlus, Send, ExternalLink, Radio } from 'lucide-react';
import type { RoomState } from '../../types/game';
import { getCategoryMeta, getGameModeMeta } from '../../game/wordBank';
import { buildRoomInviteLink, openTelegramUrl } from '../../services/telegram';
import {
  allocateRoomTelegramGroup,
  fetchRoomTelegramGroup,
  type TelegramGroupAssignment,
} from '../../services/voice';
import { AgentAvatar, PageHeader } from '../ui/Primitives';

interface LobbyScreenProps {
  room: RoomState;
  onBack: () => void;
  onToggleReady: () => void;
  onAddDemoBot: () => void;
  onStartGame: () => void;
  onNotify: (title: string, description?: string, tone?: 'success' | 'info') => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  room,
  onBack,
  onToggleReady,
  onAddDemoBot,
  onStartGame,
  onNotify,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [tgAssignment, setTgAssignment] = useState<TelegramGroupAssignment | null>(null);
  const [tgBusy, setTgBusy] = useState(false);

  const modeMeta = getGameModeMeta(room.settings.mode);
  const categoryMeta = getCategoryMeta(room.settings.category);
  const currentUser = room.players.find((p) => p.isCurrentUser);
  const readyCount = room.players.filter((p) => p.isReady).length;
  const canStart = room.isRemote
    ? Boolean(currentUser?.isHost && room.players.length >= 4 && readyCount === room.players.length)
    : room.players.length >= 3 && readyCount >= 3;

  useEffect(() => {
    let cancelled = false;
    fetchRoomTelegramGroup(room.code)
      .then((res) => {
        if (!cancelled) setTgAssignment(res.assignment);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [room.code]);

  const handleAssignTelegramVoice = async () => {
    setTgBusy(true);
    try {
      const res = await allocateRoomTelegramGroup(room.code, room.settings.maxPlayers);
      if (res.ok && res.assignment) {
        setTgAssignment(res.assignment);
        onNotify('گروه صوتی تلگرام آماده شد', res.assignment.title, 'success');
      } else {
        onNotify(
          res.configured ? 'خطای تخصیص گروه' : 'تنظیم ربات روی سرور لازم است',
          'داخل بازی هم می‌توانید از WebRTC یا لینک دستی استفاده کنید.',
          'info',
        );
      }
    } finally {
      setTgBusy(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
    } catch {
      // Ignore blocked clipboard
    }
    setCopiedCode(true);
    onNotify('کد اتاق کپی شد', room.code, 'success');
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleShareInvite = async () => {
    const link = buildRoomInviteLink(room.code);
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Ignore blocked clipboard
    }
    onNotify('لینک دعوت کپی شد', 'بفرست توی گروه تلگرام!', 'info');
  };

  return (
    <div className="flex-1 flex flex-col justify-between gap-4 pb-2">
      <div className="space-y-4">
        <PageHeader
          title={room.settings.name}
          subtitle={`${modeMeta.titleFa} · ${room.settings.category === 'random' ? 'تصادفی' : categoryMeta.labelFa} · ${room.settings.durationMinutes} دقیقه`}
          onBack={onBack}
          action={
            <button
              type="button"
              onClick={handleShareInvite}
              aria-label="دعوت دوستان"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/8 text-[#C6F432] hover:bg-white/15 cursor-pointer"
            >
              <Share2 className="h-4 w-4" />
            </button>
          }
        />

        {/* Room Code Card */}
        <div className="glass-panel-accent rounded-2xl p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] text-[#8993A4]">کد ورود به اتاق</div>
            <div className="font-mono-code text-2xl font-extrabold tracking-[0.22em] text-[#C6F432] mt-0.5" dir="ltr">
              {room.code}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/8 px-3.5 py-2.5 text-xs font-bold text-[#F5F7FA] hover:bg-white/15 cursor-pointer"
          >
            {copiedCode ? <Check className="h-4 w-4 text-[#C6F432]" /> : <Copy className="h-4 w-4" />}
            <span>{copiedCode ? 'کپی شد' : 'کپی کد'}</span>
          </button>
        </div>

        {/* Dedicated Voice Room Strip (Telegram Bot Group + WebRTC Ready) */}
        <div className="rounded-2xl bg-[#0D1A26]/90 border border-[#2AABEE]/30 p-3.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2AABEE]/15 text-[#2AABEE]">
              <Send className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#F5F7FA] truncate">
                {tgAssignment ? tgAssignment.title : 'اتاق صوتی تلگرام / WebRTC'}
              </div>
              <div className="text-[10px] text-[#8993A4] truncate inline-flex items-center gap-1">
                <Radio className="h-3 w-3 text-[#C6F432]" />
                <span>{tgAssignment ? 'گروه ویس‌چت اختصاصی فعال است' : 'WebRTC آماده · تخصیص گروه با ربات'}</span>
              </div>
            </div>
          </div>

          {tgAssignment ? (
            <button
              type="button"
              onClick={() => openTelegramUrl(tgAssignment.voiceChatUrl)}
              className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-[#2AABEE] px-3 py-2 text-[11px] font-extrabold text-[#06131D] cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>ورود</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={tgBusy}
              onClick={() => void handleAssignTelegramVoice()}
              className="shrink-0 rounded-xl bg-[#2AABEE]/15 border border-[#2AABEE]/40 px-3 py-2 text-[11px] font-bold text-[#7CC4FF] hover:bg-[#2AABEE]/25 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {tgBusy ? 'تخصیص...' : 'تخصیص گروه'}
            </button>
          )}
        </div>

        {/* Players Roster */}
        <section className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#F5F7FA]">
              بازیکنان ({room.players.length}/{room.settings.maxPlayers})
            </h2>
            {!room.isRemote && room.players.length < room.settings.maxPlayers && (
              <button
                type="button"
                onClick={onAddDemoBot}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0B101A] border border-white/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#E8FF8A] cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>افزودن بات</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {room.players.map((player, idx) => (
              <motion.div
                key={player.id}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.03 }}
                className={`flex items-center gap-2.5 rounded-xl p-2.5 border ${
                  player.isCurrentUser
                    ? 'bg-[#C6F432]/[0.07] border-[#C6F432]/35'
                    : 'bg-[#0B101A] border-white/[0.06]'
                }`}
              >
                <AgentAvatar src={player.avatar} name={player.name} size="sm" highlight={player.isReady} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-bold text-[#F5F7FA] truncate">
                      {player.isCurrentUser ? 'شما' : player.name}
                    </span>
                    {player.isHost && <Crown className="h-3 w-3 text-[#C6F432] shrink-0" />}
                  </div>
                  <div className={`text-[10px] font-semibold ${player.isReady ? 'text-[#C6F432]' : 'text-[#8993A4]'}`}>
                    {player.isReady ? 'آماده' : 'منتظر'}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      </div>

      {/* Bottom Primary Start Controls */}
      <div className="space-y-2.5 pt-2">
        <button
          type="button"
          onClick={onToggleReady}
          className={`w-full rounded-xl py-3 text-xs font-bold border transition-colors cursor-pointer ${
            currentUser?.isReady
              ? 'bg-[#C6F432]/12 border-[#C6F432]/45 text-[#E8FF8A]'
              : 'bg-white/5 border-white/15 text-[#F5F7FA]'
          }`}
        >
          {currentUser?.isReady ? 'آماده هستم (لغو)' : 'اعلام آمادگی'}
        </button>

        <button
          type="button"
          data-start="true"
          disabled={!canStart}
          onClick={onStartGame}
          className={`w-full inline-flex items-center justify-center gap-2 rounded-2xl py-4 text-base font-extrabold transition-all ${
            canStart
              ? 'bg-[#C6F432] text-[#080B12] hover:bg-[#E8FF8A] cursor-pointer shadow-lg shadow-[#C6F432]/20'
              : 'bg-white/8 text-[#8993A4] cursor-not-allowed'
          }`}
        >
          <Play className="h-5 w-5 fill-current" />
          <span>{room.isRemote ? (currentUser?.isHost ? 'شروع عملیات آنلاین' : 'در انتظار شروع میزبان') : 'شروع بازی'}</span>
        </button>
      </div>
    </div>
  );
};
