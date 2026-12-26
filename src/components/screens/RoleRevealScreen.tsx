import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Eye, EyeOff, ShieldAlert, Search, Fingerprint, ChevronLeft } from 'lucide-react';
import type { PrivateRoleAssignment } from '../../types/game';
import { LimooSpyEmblem } from '../brand/LimooSpyEmblem';
import { spyAudio } from '../../services/audio';

interface RoleRevealScreenProps {
  roomCode: string;
  assignment: PrivateRoleAssignment;
  onEnterGameplay: () => void;
}

export const RoleRevealScreen: React.FC<RoleRevealScreenProps> = ({
  roomCode,
  assignment,
  onEnterGameplay,
}) => {
  const [revealed, setRevealed] = useState(false);
  const [hasSeenOnce, setHasSeenOnce] = useState(false);

  const isSpy = assignment.role === 'spy';
  const isInspector = assignment.role === 'inspector';

  const handleToggleReveal = () => {
    const next = !revealed;
    setRevealed(next);
    if (next) {
      setHasSeenOnce(true);
      spyAudio.reveal();
    } else {
      spyAudio.click();
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center py-2 relative">
      {/* Classified ambient scanlines */}
      <div className="pointer-events-none fixed inset-0 classified-scanlines opacity-55" aria-hidden="true" />

      <div className="relative z-10 w-full flex flex-col items-center text-center">
        <div className="text-xs text-[#8993A4] flex items-center gap-2 mb-1">
          <span>پرونده محرمانه</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-code text-[#C6F432]" dir="ltr">{roomCode}</span>
        </div>
        <h1 className="text-2xl font-extrabold text-[#F5F7FA]">
          هویت شما
        </h1>
        <p className="text-xs text-[#8993A4] mt-1">
          کارت را لمس کنید تا نقش شما نمایش داده شود
        </p>

        {/* 3D Flipping Classified Dossier Card */}
        <div className="perspective-1200 w-full mt-5">
          <button
            type="button"
            onClick={handleToggleReveal}
            aria-label={revealed ? 'مخفی کردن دوباره نقش محرمانه' : 'نمایش نقش محرمانه'}
            className="relative w-full h-[380px] cursor-pointer focus:outline-none group"
          >
            <motion.div
              animate={{ rotateY: revealed ? 180 : 0 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="relative h-full w-full preserve-3d"
            >
              {/* FRONT FACE: Sealed Classified Dossier */}
              <div className="absolute inset-0 backface-hidden rounded-3xl border border-[#C6F432]/35 bg-gradient-to-b from-[#131C2E] to-[#080B12] p-7 flex flex-col justify-between overflow-hidden shadow-2xl shadow-black/60">
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#C6F432]/20 to-transparent animate-scan-beam"
                  aria-hidden="true"
                />

                <div className="flex items-center justify-between">
                  <span className="font-brand text-[11px] font-bold tracking-[0.22em] text-[#C6F432]" dir="ltr">
                    TOP SECRET
                  </span>
                  <span className="font-mono-code text-[11px] text-[#8993A4]" dir="ltr">
                    FILE #{roomCode}
                  </span>
                </div>

                <div className="flex flex-col items-center my-auto">
                  <div className="relative mb-5">
                    <div className="absolute inset-0 rounded-full bg-[#C6F432]/15 blur-xl scale-125" aria-hidden="true" />
                    <LimooSpyEmblem size={84} className="relative" />
                  </div>
                  <div className="border-2 border-[#C6F432]/50 rounded-lg px-4 py-1.5 -rotate-3 mb-5">
                    <span className="font-brand text-sm font-extrabold tracking-[0.24em] text-[#C6F432]" dir="ltr">
                      CLASSIFIED
                    </span>
                  </div>
                  <div className="text-lg font-bold text-[#F5F7FA]">برای رمزگشایی لمس کنید</div>
                  <div className="text-xs text-[#8993A4] mt-1">فقط برای چشمان مأمور مجاز</div>
                </div>

                <div className="flex items-center justify-center gap-2 text-xs text-[#E8FF8A]">
                  <Fingerprint className="h-4 w-4 text-[#C6F432]" />
                  <span>نمایش محرمانه نقش</span>
                </div>
              </div>

              {/* BACK FACE: Decrypted Secret Role */}
              <div
                className={`absolute inset-0 backface-hidden rotate-y-180 rounded-3xl p-7 flex flex-col justify-between overflow-hidden shadow-2xl border ${
                  isSpy
                    ? 'bg-gradient-to-b from-[#231018] via-[#120B12] to-[#080B12] border-rose-500/45'
                    : 'bg-gradient-to-b from-[#13211C] via-[#0E1722] to-[#080B12] border-[#C6F432]/45'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-brand text-[11px] font-bold tracking-[0.2em] ${
                      isSpy ? 'text-rose-400' : 'text-[#C6F432]'
                    }`}
                    dir="ltr"
                  >
                    {isSpy ? 'HOSTILE AGENT' : isInspector ? 'SPECIAL ROLE' : 'CLEARANCE OK'}
                  </span>
                  <span className="text-xs text-[#8993A4]">{assignment.categoryLabel}</span>
                </div>

                <div className="flex flex-col items-center my-auto">
                  <div
                    className={`flex h-20 w-20 items-center justify-center rounded-2xl mb-5 border ${
                      isSpy
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                        : 'bg-[#C6F432]/15 border-[#C6F432]/40 text-[#C6F432]'
                    }`}
                  >
                    {isSpy ? (
                      <ShieldAlert className="h-10 w-10" />
                    ) : isInspector ? (
                      <Search className="h-10 w-10" />
                    ) : (
                      <Eye className="h-10 w-10" />
                    )}
                  </div>

                  <div className="font-brand text-xs tracking-[0.25em] text-[#8993A4]" dir="ltr">
                    {isSpy ? 'SPY' : isInspector ? 'INSPECTOR' : 'CIVILIAN'}
                  </div>
                  <h2
                    className={`mt-1.5 text-3xl font-extrabold ${
                      isSpy ? 'text-rose-400' : 'text-[#C6F432]'
                    }`}
                  >
                    {isSpy ? 'شما جاسوس هستید' : isInspector ? 'بازرس ویژه' : 'شهروند مجاز'}
                  </h2>

                  {isSpy ? (
                    <p className="mt-4 text-sm text-[#F5F7FA]/90 leading-relaxed max-w-xs">
                      کلمه محرمانه را نمی‌دانید! با پرسش‌های هوشمندانه آن را کشف کنید و طوری پاسخ دهید که شک دیگران برانگیخته نشود.
                    </p>
                  ) : (
                    <div className="mt-5 w-full rounded-2xl bg-black/35 border border-white/10 p-4">
                      <div className="text-xs text-[#8993A4]">کلمه محرمانه عملیات</div>
                      <div className="mt-1.5 text-2xl font-extrabold text-[#F5F7FA]">
                        {assignment.secretWord}
                      </div>
                      {isInspector && assignment.clueWord && (
                        <div className="mt-3 pt-3 border-t border-white/10 text-xs text-[#E8FF8A]">
                          سرنخ ویژه بازرس: <span className="font-bold">{assignment.clueWord}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-center gap-2 text-xs text-[#8993A4]">
                  <EyeOff className="h-4 w-4" />
                  <span>برای پنهان کردن دوباره لمس کنید</span>
                </div>
              </div>
            </motion.div>
          </button>
        </div>

        {/* Actions */}
        <div className="mt-7 w-full flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={handleToggleReveal}
            className="sm:w-1/2 rounded-xl bg-white/8 py-3.5 px-4 text-sm font-semibold text-[#F5F7FA] hover:bg-white/14 transition-colors cursor-pointer"
          >
            {revealed ? 'مخفی کردن پرونده' : 'مشاهده نقش'}
          </button>
          <button
            type="button"
            disabled={!hasSeenOnce}
            onClick={onEnterGameplay}
            className={`sm:w-1/2 inline-flex items-center justify-center gap-2 rounded-xl py-3.5 px-4 text-sm font-bold transition-all ${
              hasSeenOnce
                ? 'bg-[#C6F432] text-[#080B12] hover:bg-[#E8FF8A] cursor-pointer shadow-lg shadow-[#C6F432]/15'
                : 'bg-white/8 text-[#8993A4] cursor-not-allowed'
            }`}
          >
            <span>تأیید و ورود به بازی</span>
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
