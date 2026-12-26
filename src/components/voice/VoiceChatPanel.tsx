import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  PhoneOff,
  PhoneCall,
  Hand,
  Radio,
  Send,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Link2,
  Trash2,
  Users,
  AlertCircle,
} from 'lucide-react';
import type { Player } from '../../types/game';
import {
  WebRtcVoiceRoomClient,
  allocateRoomTelegramGroup,
  attachCustomTelegramGroup,
  fetchRoomTelegramGroup,
  releaseRoomTelegramGroup,
  type TelegramGroupAssignment,
  type VoiceConnectionState,
  type VoicePeerSnapshot,
} from '../../services/voice';
import { spyAudio } from '../../services/audio';
import { isSafeTelegramGroupUrl, openTelegramUrl, triggerHaptic } from '../../services/telegram';

interface VoiceChatPanelProps {
  roomCode: string;
  players: Player[];
  joined: boolean;
  muted: boolean;
  deafened: boolean;
  handRaised: boolean;
  onJoinToggle: (nextJoined: boolean) => void;
  onMuteToggle: () => void;
  onDeafenToggle: () => void;
  onHandRaiseToggle: () => void;
  onSendVoiceReaction?: (emoji: string) => void;
  onConnectionChange?: (state: VoiceConnectionState, peerCount: number) => void;
}

const VOICE_REACTIONS = ['👀', '🔥', '😂', '🚨'];

export const VoiceChatPanel: React.FC<VoiceChatPanelProps> = ({
  roomCode,
  players,
  joined,
  muted,
  deafened,
  handRaised,
  onJoinToggle,
  onMuteToggle,
  onDeafenToggle,
  onHandRaiseToggle,
  onSendVoiceReaction,
  onConnectionChange,
}) => {
  const [voiceMode, setVoiceMode] = useState<'webrtc' | 'telegram'>('webrtc');
  const [connState, setConnState] = useState<VoiceConnectionState>('idle');
  const [connInfo, setConnInfo] = useState<string>('');
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [localLevel, setLocalLevel] = useState(0);
  const [remotePeers, setRemotePeers] = useState<VoicePeerSnapshot[]>([]);
  const [lastBurstEmoji, setLastBurstEmoji] = useState<string | null>(null);

  // Telegram Bot Group state
  const [tgAssignment, setTgAssignment] = useState<TelegramGroupAssignment | null>(null);
  const [tgPoolConfigured, setTgPoolConfigured] = useState<boolean>(false);
  const [tgAvailableCount, setTgAvailableCount] = useState<number>(0);
  const [tgPoolSize, setTgPoolSize] = useState<number>(0);
  const [tgLoading, setTgLoading] = useState(false);
  const [tgError, setTgError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [customLinkInput, setCustomLinkInput] = useState('');

  const clientRef = useRef<WebRtcVoiceRoomClient | null>(null);
  const currentUser = players.find((p) => p.isCurrentUser) ?? players[0];

  // Fetch current room's Telegram Group Voice Room status on mount
  useEffect(() => {
    let cancelled = false;
    fetchRoomTelegramGroup(roomCode)
      .then((status) => {
        if (cancelled) return;
        setTgPoolConfigured(status.configured);
        setTgAvailableCount(status.availableCount);
        setTgPoolSize(status.poolSize);
        setTgAssignment(status.assignment);
      })
      .catch(() => {
        // Ignore transient offline state
      });
    return () => {
      cancelled = true;
    };
  }, [roomCode]);

  // Connect/disconnect REAL WebRTC peer-to-peer voice room client
  useEffect(() => {
    if (!joined || !currentUser) {
      clientRef.current?.disconnect();
      clientRef.current = null;
      setConnState('idle');
      setConnInfo('');
      setLocalSpeaking(false);
      setLocalLevel(0);
      setRemotePeers([]);
      onConnectionChange?.('idle', 0);
      return undefined;
    }

    const client = new WebRtcVoiceRoomClient({
      roomCode,
      peerId: currentUser.id,
      name: currentUser.name,
      avatar: currentUser.avatar,
      muted,
      deafened,
      handRaised,
      callbacks: {
        onStatus: (status, info) => {
          setConnState(status);
          setConnInfo(info ?? '');
        },
        onPeersChange: (peers) => {
          setRemotePeers(peers);
        },
        onLocalAudio: (level, speaking) => {
          setLocalLevel(level);
          setLocalSpeaking(speaking);
        },
        onReaction: (event) => {
          setLastBurstEmoji(event.emoji);
          window.setTimeout(() => setLastBurstEmoji(null), 900);
        },
        onTelegramGroupUpdated: (assignment) => {
          setTgAssignment(assignment);
        },
      },
    });
    clientRef.current = client;
    void client.connect();

    return () => {
      client.disconnect();
      clientRef.current = null;
    };
  }, [joined, roomCode, currentUser?.id]);

  useEffect(() => {
    onConnectionChange?.(connState, joined ? 1 + remotePeers.length : 0);
  }, [connState, joined, remotePeers.length, onConnectionChange]);

  useEffect(() => {
    clientRef.current?.setMuted(muted);
    if (muted) {
      setLocalSpeaking(false);
      setLocalLevel(0);
    }
  }, [muted]);

  useEffect(() => {
    clientRef.current?.setDeafened(deafened);
  }, [deafened]);

  useEffect(() => {
    clientRef.current?.setHandRaised(handRaised);
  }, [handRaised]);

  const handleJoinClick = () => {
    spyAudio.click();
    triggerHaptic('medium');
    onJoinToggle(!joined);
  };

  const handleReaction = (emoji: string) => {
    spyAudio.click();
    triggerHaptic('light');
    setLastBurstEmoji(emoji);
    clientRef.current?.sendReaction(emoji);
    onSendVoiceReaction?.(emoji);
    window.setTimeout(() => setLastBurstEmoji(null), 900);
  };

  const handleAllocateTelegramGroup = async () => {
    setTgLoading(true);
    setTgError(null);
    spyAudio.click();
    try {
      const res = await allocateRoomTelegramGroup(roomCode, players.length || 6);
      if (res.ok && res.assignment) {
        setTgAssignment(res.assignment);
        setTgPoolConfigured(true);
        triggerHaptic('success');
      } else {
        setTgPoolConfigured(res.configured);
        setTgError(res.error ?? 'تخصیص گروه ناموفق بود.');
        triggerHaptic('error');
      }
    } catch {
      setTgError('ارتباط با سرور برای تخصیص گروه برقرار نشد.');
    } finally {
      setTgLoading(false);
    }
  };

  const handleAttachCustomLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setTgError(null);
    const safe = isSafeTelegramGroupUrl(customLinkInput);
    if (!safe) {
      setTgError('لینک باید با https://t.me/ یا tg:// شروع شود.');
      return;
    }
    setTgLoading(true);
    try {
      const res = await attachCustomTelegramGroup(roomCode, safe);
      if (res.ok && res.assignment) {
        setTgAssignment(res.assignment);
        setCustomLinkInput('');
        triggerHaptic('success');
      } else {
        setTgError(res.error ?? 'ذخیره لینک ناموفق بود.');
      }
    } catch {
      setTgError('خطا در اتصال لینک به سرور.');
    } finally {
      setTgLoading(false);
    }
  };

  const handleReleaseTelegramGroup = async () => {
    setTgLoading(true);
    try {
      await releaseRoomTelegramGroup(roomCode);
      setTgAssignment(null);
      const status = await fetchRoomTelegramGroup(roomCode);
      setTgAvailableCount(status.availableCount);
    } finally {
      setTgLoading(false);
    }
  };

  const handleCopyInvite = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      triggerHaptic('success');
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  // Merge local user + real connected WebRTC remote peers + room roster display
  const connectedPeerMap = new Map(remotePeers.map((p) => [p.peerId, p]));
  const statusLabel =
    connState === 'connecting'
      ? connInfo || 'در حال اتصال به WebRTC...'
      : connState === 'connected'
        ? 'میکروفون و WebRTC زنده'
        : connState === 'listen_only'
          ? 'حالت شنونده (دسترسی میکروفون غیرفعال)'
          : connState === 'error'
            ? connInfo || 'خطا در اتصال صوتی'
            : 'آماده اتصال مستقیم WebRTC';

  return (
    <div className="flex-1 flex flex-col justify-between gap-3.5 px-3 py-3 overflow-y-auto">
      {/* Voice Transport Switcher: In-App WebRTC vs Telegram Bot Group */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#101622] border border-white/[0.08] shrink-0">
        <button
          type="button"
          onClick={() => setVoiceMode('webrtc')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-bold transition-colors cursor-pointer ${
            voiceMode === 'webrtc'
              ? 'bg-[#C6F432] text-[#080B12]'
              : 'text-[#8993A4] hover:text-[#F5F7FA]'
          }`}
        >
          <Radio className="h-3.5 w-3.5" />
          <span>صدای داخل بازی (WebRTC)</span>
        </button>

        <button
          type="button"
          onClick={() => setVoiceMode('telegram')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-bold transition-colors cursor-pointer ${
            voiceMode === 'telegram'
              ? 'bg-[#2AABEE] text-[#06131D]'
              : tgAssignment
                ? 'text-[#7CC4FF]'
                : 'text-[#8993A4] hover:text-[#F5F7FA]'
          }`}
        >
          <Send className="h-3.5 w-3.5" />
          <span>{tgAssignment ? 'گروه تلگرام (فعال)' : 'گروه تلگرام روم'}</span>
        </button>
      </div>

      {voiceMode === 'webrtc' ? (
        <>
          {/* Live WebRTC Status Strip */}
          <div className="rounded-2xl bg-[#101622] border border-[#C6F432]/20 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                  connState === 'connected'
                    ? 'bg-[#C6F432]/15 border-[#C6F432]/40 text-[#C6F432]'
                    : connState === 'connecting'
                      ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                      : connState === 'error'
                        ? 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                        : 'bg-white/[0.04] border-white/10 text-[#8993A4]'
                }`}
              >
                <Radio className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#F5F7FA] truncate">
                  {joined ? 'اتاق صوتی زنده' : 'گفتگوی صوتی WebRTC'}
                </div>
                <div className="text-[10px] text-[#8993A4] truncate">
                  اتاق <span className="font-mono-code text-[#E8FF8A]" dir="ltr">#{roomCode}</span> · {statusLabel}
                </div>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 font-mono-code text-xs text-[#C6F432] shrink-0" dir="ltr">
              <Users className="h-3.5 w-3.5" />
              {joined ? 1 + remotePeers.length : 0}/{players.length}
            </span>
          </div>

          {/* Speakers Stage Grid */}
          <div className="relative grid grid-cols-3 gap-3.5 py-2">
            {lastBurstEmoji && (
              <motion.div
                key={Date.now()}
                initial={{ opacity: 0, scale: 0.6, y: 12 }}
                animate={{ opacity: 1, scale: 1.4, y: -24 }}
                exit={{ opacity: 0 }}
                className="pointer-events-none absolute inset-x-0 top-1/2 flex justify-center z-20 text-4xl"
                aria-hidden="true"
              >
                {lastBurstEmoji}
              </motion.div>
            )}

            {players.map((player) => {
              const isMe = Boolean(player.isCurrentUser);
              const livePeer = connectedPeerMap.get(player.id);
              const isOnline = isMe ? joined && connState !== 'error' && connState !== 'idle' : Boolean(livePeer);
              const isSpeaking = isMe
                ? isOnline && !muted && connState === 'connected' && localSpeaking
                : Boolean(livePeer?.speaking && !deafened);
              const isPlayerMuted = isMe ? muted || connState === 'listen_only' : Boolean(livePeer?.muted);
              const isHandUp = isMe ? handRaised : Boolean(livePeer?.handRaised);

              return (
                <div key={player.id} className="flex flex-col items-center text-center gap-2">
                  <div className="relative flex items-center justify-center">
                    {isSpeaking && (
                      <motion.span
                        aria-hidden="true"
                        animate={{ scale: [1, 1.18, 1], opacity: [0.7, 0.25, 0.7] }}
                        transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                        className="absolute inset-[-5px] rounded-full border-2 border-[#C6F432]"
                      />
                    )}

                    <img
                      src={player.avatar}
                      alt={player.name}
                      referrerPolicy="no-referrer"
                      className={`relative h-[66px] w-[66px] rounded-full object-cover object-top transition-all ${
                        isSpeaking
                          ? 'ring-[3px] ring-[#C6F432]'
                          : isOnline
                            ? 'ring-2 ring-[#E8FF8A]/60'
                            : 'ring-1 ring-white/15 opacity-55 grayscale-[35%]'
                      }`}
                    />

                    {isOnline && (
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#080B12] ${
                          isPlayerMuted
                            ? 'bg-rose-500 text-white'
                            : isSpeaking
                              ? 'bg-[#C6F432] text-[#080B12]'
                              : 'bg-[#182235] text-[#8993A4]'
                        }`}
                      >
                        {isPlayerMuted ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                      </span>
                    )}

                    {isHandUp && (
                      <span className="absolute -top-1 -left-1 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-[#080B12] shadow-md">
                        <Hand className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>

                  <div className="w-full min-w-0">
                    <div className="text-xs font-bold text-[#F5F7FA] truncate">
                      {isMe ? 'شما' : player.name}
                    </div>
                    <div className={`text-[10px] ${isSpeaking ? 'text-[#C6F432]' : isOnline ? 'text-[#E8FF8A]/80' : 'text-[#8993A4]'}`}>
                      {!isOnline
                        ? 'آفلاین'
                        : isSpeaking
                          ? 'در حال صحبت'
                          : isPlayerMuted
                            ? 'بی‌صدا'
                            : 'متصل'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Mic Audio Bars + Reactions when joined */}
          {joined && (
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-end justify-center gap-1 h-7" aria-hidden="true">
                {[0.45, 0.75, 1, 0.65, 0.9, 0.5, 0.8].map((mult, i) => {
                  const activeHeight =
                    muted || connState !== 'connected'
                      ? 4
                      : Math.max(4, Math.round(localLevel * 26 * mult));
                  return (
                    <motion.span
                      key={i}
                      animate={{ height: activeHeight }}
                      transition={{ duration: 0.08 }}
                      className={`w-1.5 rounded-full ${
                        muted || connState !== 'connected' ? 'bg-white/15' : 'bg-[#C6F432]'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center justify-center gap-2">
                {VOICE_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleReaction(emoji)}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-[#101622] border border-white/10 hover:border-[#C6F432]/45 text-lg active:scale-90 transition-transform cursor-pointer"
                    aria-label={`واکنش ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Voice Controls Dock */}
          <div className="glass-panel rounded-3xl p-3 flex items-center justify-around gap-2">
            {joined ? (
              <>
                <button
                  type="button"
                  onClick={onMuteToggle}
                  disabled={connState === 'listen_only'}
                  aria-label={muted ? 'روشن کردن میکروفون' : 'قطع میکروفون'}
                  className={`flex flex-col items-center justify-center gap-1 h-14 flex-1 rounded-2xl transition-colors ${
                    connState === 'listen_only'
                      ? 'bg-white/[0.04] text-[#8993A4]/50 cursor-not-allowed'
                      : muted
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 cursor-pointer'
                        : 'bg-[#182235] text-[#F5F7FA] hover:text-[#C6F432] cursor-pointer'
                  }`}
                >
                  {muted || connState === 'listen_only' ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  <span className="text-[10px] font-bold">
                    {connState === 'listen_only' ? 'فقط شنیدن' : muted ? 'بی‌صدا' : 'میکروفون'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onDeafenToggle}
                  aria-label={deafened ? 'وصل کردن صدا' : 'قطع صدای خروجی'}
                  className={`flex flex-col items-center justify-center gap-1 h-14 flex-1 rounded-2xl transition-colors cursor-pointer ${
                    deafened
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                      : 'bg-[#182235] text-[#F5F7FA] hover:text-[#C6F432]'
                  }`}
                >
                  {deafened ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                  <span className="text-[10px] font-bold">{deafened ? 'قطع صدا' : 'اسپیکر'}</span>
                </button>

                <button
                  type="button"
                  onClick={onHandRaiseToggle}
                  aria-label={handRaised ? 'پایین آوردن دست' : 'بلند کردن دست'}
                  className={`flex flex-col items-center justify-center gap-1 h-14 flex-1 rounded-2xl transition-colors cursor-pointer ${
                    handRaised
                      ? 'bg-amber-400 text-[#080B12]'
                      : 'bg-[#182235] text-[#F5F7FA] hover:text-[#E8FF8A]'
                  }`}
                >
                  <Hand className="h-5 w-5" />
                  <span className="text-[10px] font-bold">اجازه</span>
                </button>

                <button
                  type="button"
                  onClick={handleJoinClick}
                  aria-label="خروج از گفتگوی صوتی"
                  className="flex flex-col items-center justify-center gap-1 h-14 flex-1 rounded-2xl bg-rose-500 text-white hover:bg-rose-400 transition-colors cursor-pointer"
                >
                  <PhoneOff className="h-5 w-5" />
                  <span className="text-[10px] font-bold">خروج</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleJoinClick}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#C6F432] py-4 text-sm font-extrabold text-[#080B12] hover:bg-[#E8FF8A] active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-[#C6F432]/20"
              >
                <PhoneCall className="h-5 w-5" />
                <span>اتصال به چت صوتی WebRTC</span>
              </button>
            )}
          </div>
        </>
      ) : (
        /* ==================== TELEGRAM GROUP VOICE ROOM MODE ==================== */
        <div className="flex-1 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <section className="rounded-3xl bg-[#0D1A26] border border-[#2AABEE]/35 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#2AABEE]/15 border border-[#2AABEE]/40 text-[#2AABEE]">
                    <Send className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-[#F5F7FA] truncate">
                      {tgAssignment
                        ? tgAssignment.source === 'custom_link' && tgAssignment.title === `گروه صوتی اتاق #${roomCode}`
                          ? (
                            <>
                              گروه صوتی اتاق <span dir="ltr" className="inline-block font-mono-code text-[#7CC4FF]">#{roomCode}</span>
                            </>
                          )
                          : tgAssignment.title
                        : (
                          <>
                            گروه صوتی اختصاصی اتاق <span dir="ltr" className="inline-block font-mono-code text-[#7CC4FF]">#{roomCode}</span>
                          </>
                        )}
                    </h3>
                    <p className="text-[11px] text-[#8993A4] mt-0.5">
                      {tgAssignment
                        ? tgAssignment.source === 'bot_pool'
                          ? 'تخصیص‌یافته توسط ربات تلگرام لیمو'
                          : 'متصل‌شده توسط میزبان اتاق'
                        : tgPoolConfigured
                          ? `استخر ربات آماده (${tgAvailableCount} از ${tgPoolSize} گروه آزاد)`
                          : 'آماده اتصال به ربات استخر گروه‌های تلگرام'}
                    </p>
                  </div>
                </div>
              </div>

              {tgAssignment ? (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => openTelegramUrl(tgAssignment.voiceChatUrl)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#2AABEE] py-3.5 text-sm font-extrabold text-[#06131D] hover:bg-[#52BDF3] transition-colors cursor-pointer"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>ورود به ویس‌چت گروه تلگرام</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyInvite(tgAssignment.inviteLink)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] border border-white/10 py-2.5 text-xs font-bold text-[#F5F7FA] hover:border-[#2AABEE]/50 cursor-pointer"
                    >
                      {copiedLink ? <Check className="h-3.5 w-3.5 text-[#C6F432]" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedLink ? 'کپی شد' : 'کپی لینک دعوت'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={tgLoading}
                      onClick={() => void handleReleaseTelegramGroup()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500/12 border border-rose-500/30 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>آزادسازی گروه</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={tgLoading}
                    onClick={() => void handleAllocateTelegramGroup()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#2AABEE] py-3.5 text-sm font-extrabold text-[#06131D] hover:bg-[#52BDF3] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`h-4 w-4 ${tgLoading ? 'animate-spin' : ''}`} />
                    <span>{tgLoading ? 'در حال تخصیص گروه...' : 'تخصیص خودکار گروه توسط ربات'}</span>
                  </button>

                  {!tgPoolConfigured && (
                    <div className="rounded-xl bg-[#080B12]/70 border border-white/[0.08] p-3 text-[11px] text-[#8993A4] leading-relaxed">
                      <div className="font-bold text-[#E8FF8A] mb-1">راه‌اندازی ربات استخر گروه‌ها روی سرور:</div>
                      متغیرهای{' '}
                      <span dir="ltr" className="inline-block font-mono-code text-[#F5F7FA]">TELEGRAM_BOT_TOKEN</span>{' '}
                      و{' '}
                      <span dir="ltr" className="inline-block font-mono-code text-[#F5F7FA]">TELEGRAM_GROUP_POOL_IDS</span>{' '}
                      را تنظیم کنید تا ربات برای هر اتاق به‌صورت خودکار یک سوپرگروه با ویس‌چت اختصاصی بسازد و لینک دعوت موقت صادر کند.
                    </div>
                  )}
                </div>
              )}

              {tgError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-500/12 border border-rose-500/35 px-3 py-2 text-[11px] text-rose-200">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{tgError}</span>
                </div>
              )}
            </section>

            {/* Manual Telegram Group Link Attachment for Host */}
            <form
              onSubmit={(e) => void handleAttachCustomLink(e)}
              className="glass-panel rounded-2xl p-4 space-y-2.5"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#F5F7FA]">
                <Link2 className="h-4 w-4 text-[#C6F432]" />
                <span>اتصال دستی لینک گروه تلگرام</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  dir="ltr"
                  value={customLinkInput}
                  onChange={(e) => setCustomLinkInput(e.target.value)}
                  placeholder="https://t.me/+YourGroupInvite"
                  className="flex-1 min-w-0 rounded-xl bg-[#080B12] border border-white/12 px-3 py-2.5 text-xs text-[#F5F7FA] placeholder:text-[#8993A4]/60 focus:border-[#2AABEE] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={tgLoading || !customLinkInput.trim()}
                  className="shrink-0 rounded-xl bg-[#C6F432] px-3.5 py-2.5 text-xs font-extrabold text-[#080B12] disabled:opacity-45 cursor-pointer"
                >
                  ثبت
                </button>
              </div>
              <p className="text-[10px] text-[#8993A4]">
                با ثبت لینک، تمام بازیکنان متصل به این اتاق بلافاصله دکمه ورود به ویس‌چت گروه را می‌بینند.
              </p>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
