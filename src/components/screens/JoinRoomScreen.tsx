import React, { useState } from 'react';
import { KeyRound, Link2, AlertCircle, ArrowLeft } from 'lucide-react';
import { isValidRoomCode, normalizeRoomCode, parseInviteCode } from '../../game/rules';
import { DEMO_JOINABLE_ROOMS } from '../../game/wordBank';
import { PageHeader } from '../ui/Primitives';

interface JoinRoomScreenProps {
  onBack: () => void;
  onJoinCode: (code: string) => string | null;
}

export const JoinRoomScreen: React.FC<JoinRoomScreenProps> = ({ onBack, onJoinCode }) => {
  const [code, setCode] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRoomCode(code);
    if (!isValidRoomCode(cleaned)) {
      setError('کد اتاق باید دقیقاً ۶ کاراکتر انگلیسی یا عدد باشد.');
      return;
    }
    const err = onJoinCode(cleaned);
    if (err) {
      setError(err);
    } else {
      setError(null);
    }
  };

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const extracted = parseInviteCode(inviteUrl);
    if (!extracted) {
      setError('لینک دعوت معتبر نیست یا کد ۶ کاراکتری در آن پیدا نشد.');
      return;
    }
    setCode(extracted);
    const err = onJoinCode(extracted);
    if (err) {
      setError(err);
    } else {
      setError(null);
    }
  };

  return (
    <div className="pb-8 max-w-2xl mx-auto">
      <PageHeader
        title="ورود با کد اتاق"
        subtitle="کد ۶ کاراکتری یا لینک دعوت تلگرام را وارد کنید"
        onBack={onBack}
      />

      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-7">
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7FA]">
            <KeyRound className="h-4 w-4 text-[#C6F432]" />
            <label htmlFor="join-code-input">کد اختصاصی اتاق</label>
          </div>

          <input
            id="join-code-input"
            type="text"
            dir="ltr"
            autoComplete="off"
            value={code}
            onChange={(e) => {
              setCode(normalizeRoomCode(e.target.value));
              if (error) setError(null);
            }}
            placeholder="LM4821"
            maxLength={6}
            className="w-full text-center font-mono-code text-3xl sm:text-4xl font-bold tracking-[0.42em] rounded-2xl bg-[#0B101A] border border-white/15 py-5 px-4 text-[#C6F432] placeholder:text-[#8993A4]/30 focus:border-[#C6F432] focus:outline-none transition-colors"
          />

          <div className="grid grid-cols-6 gap-2" dir="ltr" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-colors ${
                  code[idx] ? 'bg-[#C6F432]' : 'bg-white/10'
                }`}
              />
            ))}
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#C6F432] py-4 px-5 text-base font-extrabold text-[#080B12] hover:bg-[#E8FF8A] active:scale-[0.98] transition-all cursor-pointer"
          >
            <span>پیوستن به عملیات</span>
            <ArrowLeft className="h-5 w-5" />
          </button>
        </form>

        <div className="pt-6 border-t border-white/[0.07]">
          <form onSubmit={handleInviteSubmit} className="space-y-3">
            <label htmlFor="invite-link-input" className="flex items-center gap-2 text-sm font-semibold text-[#F5F7FA]">
              <Link2 className="h-4 w-4 text-[#E8FF8A]" />
              <span>ورود با لینک دعوت</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="invite-link-input"
                type="url"
                dir="ltr"
                value={inviteUrl}
                onChange={(e) => {
                  setInviteUrl(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="https://limoo-spy.app/?room=SPY907"
                className="flex-1 rounded-xl bg-[#0B101A] border border-white/12 px-4 py-3 text-sm font-mono-code text-[#F5F7FA] placeholder:text-[#8993A4]/45 focus:border-[#C6F432] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-white/8 px-5 py-3 text-sm font-semibold text-[#F5F7FA] hover:bg-white/14 transition-colors cursor-pointer whitespace-nowrap"
              >
                بررسی لینک
              </button>
            </div>
          </form>
        </div>

        {/* Clearly labeled Demo Active Rooms */}
        <div className="pt-6 border-t border-white/[0.07]">
          <div className="text-xs text-[#8993A4] mb-3">اتاق‌های فعال در حالت آزمایشی (Demo)</div>
          <div className="space-y-2.5">
            {Object.entries(DEMO_JOINABLE_ROOMS).map(([roomCode, info]) => (
              <button
                key={roomCode}
                type="button"
                onClick={() => {
                  setCode(roomCode);
                  setError(null);
                }}
                className="w-full flex items-center justify-between gap-4 rounded-xl bg-[#0B101A] border border-white/[0.07] px-4 py-3 text-right hover:border-[#C6F432]/40 transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-sm font-semibold text-[#F5F7FA]">{info.name}</div>
                  <div className="text-xs text-[#8993A4] mt-0.5">
                    {info.playersCount} از {info.maxPlayers} مأمور آماده
                  </div>
                </div>
                <span className="font-mono-code text-sm font-bold text-[#C6F432]" dir="ltr">
                  {roomCode}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
