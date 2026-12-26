import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Clock,
  Eye,
  EyeOff,
  Send,
  Vote,
  ShieldAlert,
  Volume2,
  VolumeX,
  LogOut,
  X,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Zap,
  Shield,
} from 'lucide-react';
import type { ActiveMatch, Player } from '../../types/game';
import { formatCountdown } from '../../game/rules';
import { getQuestionsForCategory } from '../../game/wordBank';
import { getOperativeById, type OperativeId } from '../../game/engine';
import { VoiceChatPanel } from '../voice/VoiceChatPanel';
import { LimooSignatureFooter } from '../brand/LimooSignatureFooter';

interface GameplayScreenProps {
  match: ActiveMatch;
  players: Player[];
  activeOperativeId: OperativeId;
  activeOperativeLevel: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onAskQuestion: (question: string) => void;
  onSendChat: (text: string) => void;
  onReactMessage: (messageId: string, emoji: string) => void;
  onUseAbility: () => void;
  onProceedToVoting: () => void;
  onSpyGuess: (word: string) => void;
  onLeaveMatch: () => void;
}

const REACTION_EMOJIS = ['👀', '🔥', '😂', '🚨'];

export const GameplayScreen: React.FC<GameplayScreenProps> = ({
  match,
  players,
  activeOperativeId,
  activeOperativeLevel,
  soundEnabled,
  onToggleSound,
  onAskQuestion,
  onSendChat,
  onReactMessage,
  onUseAbility,
  onProceedToVoting,
  onSpyGuess,
  onLeaveMatch,
}) => {
  const [channel, setChannel] = useState<'text' | 'voice'>('text');
  const [voiceJoined, setVoiceJoined] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceDeafened, setVoiceDeafened] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [voicePeerCount, setVoicePeerCount] = useState(0);
  const [voiceConnState, setVoiceConnState] = useState<string>('idle');

  const [messageInput, setMessageInput] = useState('');
  const [secretOpen, setSecretOpen] = useState(false);
  const [guessModalOpen, setGuessModalOpen] = useState(false);
  const [spyGuessText, setSpyGuessText] = useState('');
  const [suspectIds, setSuspectIds] = useState<string[]>([]);
  const [activeReactionMsgId, setActiveReactionMsgId] = useState<string | null>(null);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const isSpy = match.myAssignment.role === 'spy';
  const lowTime = match.remainingSeconds <= 45;
  const asker = players[match.currentAskerIndex % players.length];
  const target = players[match.currentTargetIndex % players.length];
  const activeOp = getOperativeById(activeOperativeId);
  const abilityState = match.abilityState;
  const abilityUsed = Boolean(abilityState?.used);
  const safeIds = abilityState?.revealedSafePlayerIds ?? [];
  const flaggedIds = abilityState?.flaggedSuspectPlayerIds ?? [];
  const activeShield = abilityState?.activeLossShieldPercent ?? 0;

  useEffect(() => {
    if (channel === 'text') {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [match.messages.length, channel]);

  const toggleSuspectMark = (id: string) => {
    setSuspectIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = messageInput.trim();
    if (!trimmed) return;
    if (trimmed.endsWith('؟') || trimmed.endsWith('?')) {
      onAskQuestion(trimmed);
    } else {
      onSendChat(trimmed);
    }
    setMessageInput('');
  };

  const handleGuessSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!spyGuessText.trim()) return;
    onSpyGuess(spyGuessText.trim());
    setGuessModalOpen(false);
    setSpyGuessText('');
  };

  return (
    <div className="flex flex-col h-dvh w-full bg-[#080B12] overflow-hidden">
      {/* Sticky Minimal Match Top Header */}
      <header
        className="shrink-0 px-3 pt-3 pb-2 bg-[#0C111C]/95 border-b border-white/[0.07] space-y-2.5"
        style={{ paddingTop: 'max(0.75rem, var(--tg-safe-top))' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onLeaveMatch}
              aria-label="خروج از بازی"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-[#8993A4] hover:text-rose-400 transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>

            <div
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-mono-code text-sm font-bold border ${
                lowTime
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : 'bg-[#080B12] border-[#C6F432]/30 text-[#C6F432]'
              }`}
              dir="ltr"
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{formatCountdown(match.remainingSeconds)}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? 'قطع صدا' : 'روشن کردن صدا'}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-[#F5F7FA] cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-[#8993A4]" />}
            </button>

            <button
              type="button"
              onClick={() => setSecretOpen(true)}
              aria-label="مشاهده نقش محرمانه"
              className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2.5 text-xs font-bold border cursor-pointer whitespace-nowrap ${
                isSpy
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : 'bg-[#C6F432]/12 border-[#C6F432]/35 text-[#E8FF8A]'
              }`}
            >
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span>نقش من</span>
            </button>

            <button
              type="button"
              onClick={onProceedToVoting}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[#C6F432] px-3 text-xs font-extrabold text-[#080B12] hover:bg-[#E8FF8A] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Vote className="h-3.5 w-3.5 shrink-0" />
              <span>رأی</span>
            </button>
          </div>
        </div>

        {/* Sleek Channel Switcher: Text Chat vs Voice Room */}
        <div
          role="tablist"
          aria-label="کانال گفتگو"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#080B12] border border-white/[0.08]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={channel === 'text'}
            onClick={() => setChannel('text')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
              channel === 'text'
                ? 'bg-[#192334] text-[#C6F432]'
                : 'text-[#8993A4] hover:text-[#F5F7FA]'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>چت متنی</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={channel === 'voice'}
            onClick={() => setChannel('voice')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
              channel === 'voice'
                ? 'bg-[#C6F432] text-[#080B12]'
                : voiceJoined
                  ? 'text-[#E8FF8A]'
                  : 'text-[#8993A4] hover:text-[#F5F7FA]'
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
            <span>
              {voiceJoined
                ? voiceConnState === 'connected' || voiceConnState === 'listen_only'
                  ? `صوتی (زنده · ${voicePeerCount})`
                  : 'صوتی (اتصال...)'
                : 'گفتگوی صوتی'}
            </span>
          </button>
        </div>

        {/* Active Player Strip shown in Text mode */}
        {channel === 'text' && (
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            {players.map((p, idx) => {
              const isAsker = idx === match.currentAskerIndex % players.length;
              const isTarget = idx === match.currentTargetIndex % players.length;
              const isSuspected = suspectIds.includes(p.id);
              const isIntelSafe = safeIds.includes(p.id);
              const isIntelFlagged = flaggedIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => !p.isCurrentUser && toggleSuspectMark(p.id)}
                  title={p.isCurrentUser ? 'شما' : 'لمس برای علامت‌گذاری مشکوک'}
                  className={`shrink-0 flex flex-col items-center gap-1 px-1.5 py-1 rounded-xl transition-colors cursor-pointer ${
                    isSuspected || isIntelFlagged
                      ? 'bg-rose-500/15'
                      : isIntelSafe
                        ? 'bg-emerald-500/15'
                        : isAsker
                          ? 'bg-[#C6F432]/10'
                          : 'bg-transparent hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="relative">
                    <img
                      src={p.avatar}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className={`h-9 w-9 rounded-full object-cover ring-2 ${
                        isSuspected || isIntelFlagged
                          ? 'ring-rose-500'
                          : isIntelSafe
                            ? 'ring-emerald-400'
                            : isAsker
                              ? 'ring-[#C6F432]'
                              : isTarget
                                ? 'ring-[#E8FF8A]/60'
                                : 'ring-white/15'
                      }`}
                    />
                    {(isSuspected || isIntelFlagged) && (
                      <span className="absolute -top-1 -left-1 text-[10px] leading-none">🚨</span>
                    )}
                    {isIntelSafe && !(isSuspected || isIntelFlagged) && (
                      <span className="absolute -top-1 -left-1 text-[10px] leading-none">✅</span>
                    )}
                  </div>
                  <span className="text-[10px] font-semibold text-[#F5F7FA] max-w-[48px] truncate">
                    {p.isCurrentUser ? 'شما' : p.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Live Turn + Active Operative Ability Trigger + Optional Voice Mini-Bar */}
      <div className="shrink-0 px-3 py-1.5 bg-[#101622]/75 border-b border-white/[0.05] flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[#8993A4] truncate">
          {activeShield > 0 && (
            <span className="text-emerald-400 font-bold ml-1.5">
              <Shield className="inline h-3 w-3 ml-0.5" />
              {activeShield}%
            </span>
          )}
          {match.categoryLabel} · نوبت: <strong className="text-[#C6F432]">{asker?.name}</strong> ←{' '}
          <strong className="text-[#F5F7FA]">{target?.name}</strong>
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={abilityUsed}
            onClick={onUseAbility}
            title={`${activeOp.ability.nameFa} (سطح ${activeOperativeLevel})`}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold transition-colors whitespace-nowrap ${
              abilityUsed
                ? 'bg-white/[0.05] text-[#8993A4] cursor-default'
                : 'bg-[#C6F432]/15 border border-[#C6F432]/45 text-[#C6F432] hover:bg-[#C6F432]/25 cursor-pointer'
            }`}
          >
            <Zap className="h-3 w-3 shrink-0" />
            <span>{abilityUsed ? 'استفاده شد' : activeOp.ability.nameFa}</span>
          </button>

          {voiceJoined && channel === 'text' ? (
            <>
              <button
                type="button"
                onClick={() => setVoiceMuted((prev) => !prev)}
                aria-label={voiceMuted ? 'روشن کردن میکروفون' : 'بی‌صدا کردن میکروفون'}
                className={`flex h-6 w-6 items-center justify-center rounded-lg cursor-pointer ${
                  voiceMuted ? 'bg-rose-500/20 text-rose-300' : 'bg-[#C6F432]/20 text-[#C6F432]'
                }`}
              >
                {voiceMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setVoiceJoined(false)}
                aria-label="قطع تماس صوتی"
                className="flex h-6 w-6 items-center justify-center rounded-lg bg-rose-500/20 text-rose-300 cursor-pointer"
              >
                <PhoneOff className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            isSpy && (
              <button
                type="button"
                onClick={() => setGuessModalOpen(true)}
                className="inline-flex items-center gap-1 text-rose-400 font-bold hover:text-rose-300 cursor-pointer shrink-0"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>حدس</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Main Content: Keep VoiceChatPanel mounted when voiceJoined so WebRTC stays live during text chat */}
      <div className={channel === 'voice' ? 'flex-1 flex flex-col min-h-0' : 'hidden'}>
        <VoiceChatPanel
          roomCode={match.roomCode}
          players={players}
          joined={voiceJoined}
          muted={voiceMuted}
          deafened={voiceDeafened}
          handRaised={handRaised}
          onJoinToggle={(next) => {
            setVoiceJoined(next);
            if (!next) {
              setVoiceMuted(false);
              setHandRaised(false);
              setVoicePeerCount(0);
            }
          }}
          onMuteToggle={() => setVoiceMuted((prev) => !prev)}
          onDeafenToggle={() => setVoiceDeafened((prev) => !prev)}
          onHandRaiseToggle={() => setHandRaised((prev) => !prev)}
          onSendVoiceReaction={(emoji) => onSendChat(emoji)}
          onConnectionChange={(state, count) => {
            setVoiceConnState(state);
            setVoicePeerCount(count);
          }}
        />
      </div>

      {channel === 'text' && (
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5">
          {match.messages.map((msg) => {
            if (msg.kind === 'system') {
              return (
                <div key={msg.id} className="flex justify-center my-1.5">
                  <div className="rounded-xl bg-[#C6F432]/10 border border-[#C6F432]/20 px-3 py-1.5 text-[11px] font-medium text-[#E8FF8A] text-center max-w-[92%]">
                    {msg.text}
                  </div>
                </div>
              );
            }

            const mine = Boolean(msg.isCurrentUser);
            const reactions = msg.reactions ? Object.entries(msg.reactions) : [];
            const pickerOpen = activeReactionMsgId === msg.id;

            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.18 }}
                className={`flex items-end gap-2 ${mine ? 'flex-row' : 'flex-row-reverse'}`}
              >
                {!mine && (
                  <img
                    src={msg.senderAvatar || players.find((p) => p.id === msg.senderId)?.avatar || players[0]?.avatar}
                    alt={msg.senderName}
                    referrerPolicy="no-referrer"
                    className="h-7 w-7 rounded-full object-cover ring-1 ring-white/15 shrink-0 mb-1"
                  />
                )}

                <div className={`max-w-[78%] flex flex-col ${mine ? 'items-start' : 'items-end'}`}>
                  <button
                    type="button"
                    onClick={() => setActiveReactionMsgId(pickerOpen ? null : msg.id)}
                    className={`text-right rounded-2xl px-3.5 py-2.5 transition-transform active:scale-[0.99] cursor-pointer ${
                      msg.kind === 'question'
                        ? 'bg-[#192434] border border-[#C6F432]/40 text-[#F5F7FA]'
                        : msg.kind === 'answer'
                          ? 'bg-[#121A28] border border-white/[0.1] text-[#E8FF8A]'
                          : mine
                            ? 'bg-[#C6F432] text-[#080B12] font-medium rounded-br-md'
                            : 'bg-[#121926] border border-white/[0.08] text-[#F5F7FA] rounded-bl-md'
                    }`}
                  >
                    {!mine && (
                      <div className="text-[10px] font-bold text-[#C6F432] mb-0.5 flex items-center gap-1.5">
                        <span>{msg.senderName}</span>
                        {msg.kind === 'question' && (
                          <span className="text-[#E8FF8A] opacity-80">· پرسش</span>
                        )}
                        {msg.kind === 'answer' && (
                          <span className="text-[#8993A4]">· پاسخ</span>
                        )}
                      </div>
                    )}
                    <p className="text-[13px] leading-relaxed break-words">{msg.text}</p>
                    <div
                      className={`mt-1 text-[10px] font-mono-code ${
                        mine && msg.kind === 'chat' ? 'text-[#080B12]/65' : 'text-[#8993A4]'
                      }`}
                      dir="ltr"
                    >
                      {msg.timestamp}
                    </div>
                  </button>

                  {reactions.length > 0 && (
                    <div className="flex items-center gap-1 mt-1 px-1">
                      {reactions.map(([emoji, count]) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => onReactMessage(msg.id, emoji)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#101622] border border-white/12 px-2 py-0.5 text-[11px] text-[#F5F7FA] cursor-pointer"
                        >
                          <span>{emoji}</span>
                          <span className="font-mono-code text-[10px] text-[#C6F432]">{count}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {pickerOpen && (
                    <div className="flex items-center gap-1 mt-1 rounded-full bg-[#182235] border border-white/15 px-2 py-1 shadow-xl">
                      {REACTION_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            onReactMessage(msg.id, emoji);
                            setActiveReactionMsgId(null);
                          }}
                          className="h-7 w-7 flex items-center justify-center rounded-full hover:bg-white/10 text-sm cursor-pointer"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
          <div ref={feedEndRef} />
        </div>
      )}

      {/* Bottom Footer Composer + Limoo Signature */}
      <footer
        className="shrink-0 bg-[#0C111C]/95 border-t border-white/[0.08] px-3 pt-2"
        style={{ paddingBottom: 'max(0.35rem, var(--tg-safe-bottom))' }}
      >
        {channel === 'text' && (
          <div className="space-y-2 pb-1">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              {getQuestionsForCategory(match.myAssignment.categoryLabel).slice(0, 4).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onAskQuestion(q)}
                  className="shrink-0 rounded-full bg-[#141D2D] border border-white/[0.08] px-3 py-1.5 text-[11px] text-[#E8FF8A] hover:border-[#C6F432]/45 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {q}
                </button>
              ))}
            </div>

            <form onSubmit={handleSend} className="flex items-center gap-2">
              <input
                type="text"
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder="پیام یا سؤال بنویس..."
                className="flex-1 min-w-0 rounded-2xl bg-[#101622] border border-white/12 px-4 py-2.5 text-sm text-[#F5F7FA] placeholder:text-[#8993A4]/70 focus:border-[#C6F432] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="ارسال پیام"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#C6F432] text-[#080B12] hover:bg-[#E8FF8A] active:scale-95 transition-all cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}

        <LimooSignatureFooter compact className="py-1" />
      </footer>

      {/* Secret Role Peek Modal */}
      <AnimatePresence>
        {secretOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSecretOpen(false)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <motion.div
              initial={{ scale: 0.9, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-[360px] rounded-3xl p-6 text-center border ${
                isSpy
                  ? 'bg-[#1A0D14] border-rose-500/45'
                  : 'bg-[#0F1B18] border-[#C6F432]/45'
              }`}
            >
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSecretOpen(false)}
                  aria-label="بستن"
                  className="h-8 w-8 rounded-full bg-white/10 flex items-center justify-center text-[#F5F7FA] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="text-xs text-[#8993A4]">هویت محرمانه شما</div>
              <div className={`mt-1 text-2xl font-extrabold ${isSpy ? 'text-rose-400' : 'text-[#C6F432]'}`}>
                {isSpy
                  ? 'شما جاسوس هستید'
                  : match.myAssignment.role === 'inspector'
                    ? 'بازرس ویژه'
                    : 'شهروند'}
              </div>
              {!isSpy ? (
                <div className="mt-4 rounded-2xl bg-black/40 border border-white/10 p-4">
                  <div className="text-xs text-[#8993A4]">کلمه رمز ({match.categoryLabel})</div>
                  <div className="mt-1 text-2xl font-extrabold text-[#F5F7FA]">
                    {match.myAssignment.secretWord}
                  </div>
                  {match.myAssignment.clueWord && (
                    <div className="mt-2 text-xs text-[#E8FF8A]">سرنخ: {match.myAssignment.clueWord}</div>
                  )}
                </div>
              ) : (
                <p className="mt-3 text-sm text-[#F5F7FA]/85 leading-relaxed">
                  کلمه رمز را نمی‌دانید! از چت یا گفتگوی صوتی سرنخ بگیرید و لو نروید.
                </p>
              )}
              <button
                type="button"
                onClick={() => setSecretOpen(false)}
                className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 py-3 text-sm font-bold text-[#F5F7FA] cursor-pointer"
              >
                <EyeOff className="h-4 w-4" />
                <span>مخفی کردن</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Spy Word Guess Modal */}
      {guessModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-5"
          role="dialog"
          aria-modal="true"
        >
          <form onSubmit={handleGuessSubmit} className="glass-panel-accent rounded-3xl p-6 w-full max-w-[360px] space-y-4">
            <h2 className="text-lg font-bold text-[#F5F7FA]">حدس نهایی کلمه</h2>
            <p className="text-xs text-[#8993A4] leading-relaxed">
              موضوع: «{match.categoryLabel}». درست حدس بزنید = پیروزی فوری!
            </p>
            <input
              type="text"
              autoFocus
              value={spyGuessText}
              onChange={(e) => setSpyGuessText(e.target.value)}
              placeholder="کلمه حدسی..."
              className="w-full rounded-xl bg-[#0B101A] border border-white/15 px-4 py-3 text-sm text-[#F5F7FA] focus:border-[#C6F432] focus:outline-none"
            />
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setGuessModalOpen(false)}
                className="flex-1 rounded-xl bg-white/8 py-3 text-sm font-medium text-[#F5F7FA] cursor-pointer"
              >
                لغو
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-rose-500 py-3 text-sm font-bold text-white hover:bg-rose-400 cursor-pointer"
              >
                ثبت حدس
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
