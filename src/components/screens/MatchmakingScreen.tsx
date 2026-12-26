import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { X, Users, EyeOff } from 'lucide-react';
import type { GameModeId } from '../../types/game';
import { getGameModeMeta } from '../../game/wordBank';
import { spyAudio } from '../../services/audio';

interface MatchmakingScreenProps {
  mode: GameModeId;
  anonymous: boolean;
  onCancel: () => void;
  onMatched: () => void;
}

export const MatchmakingScreen: React.FC<MatchmakingScreenProps> = ({
  mode,
  anonymous,
  onCancel,
  onMatched,
}) => {
  const modeMeta = getGameModeMeta(mode);
  const targetPlayers = modeMeta.defaultPlayers;
  const [foundPlayers, setFoundPlayers] = useState(1);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    spyAudio.radarPing();
    const tick = window.setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);

    const playerTimer = window.setInterval(() => {
      setFoundPlayers((prev) => {
        if (prev >= targetPlayers) {
          return prev;
        }
        spyAudio.radarPing();
        return prev + 1;
      });
    }, 750);

    return () => {
      window.clearInterval(tick);
      window.clearInterval(playerTimer);
    };
  }, [targetPlayers]);

  useEffect(() => {
    if (foundPlayers >= targetPlayers) {
      const enter = window.setTimeout(() => onMatched(), 700);
      return () => window.clearTimeout(enter);
    }
    return undefined;
  }, [foundPlayers, targetPlayers, onMatched]);

  return (
    <div className="min-h-[75vh] flex items-center justify-center py-6">
      <div className="glass-panel-accent rounded-3xl p-8 sm:p-10 w-full max-w-lg text-center relative overflow-hidden">
        <div className="absolute inset-0 classified-scanlines pointer-events-none opacity-60" aria-hidden="true" />

        <div className="relative z-10 flex flex-col items-center">
          <div className="text-xs text-[#E8FF8A] font-semibold flex items-center gap-2">
            <span className="font-brand tracking-[0.18em]" dir="ltr">{modeMeta.titleEn}</span>
            {anonymous && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <EyeOff className="h-3.5 w-3.5" />
                  ناشناس
                </span>
              </>
            )}
          </div>

          <h1 className="mt-2 text-2xl font-bold text-[#F5F7FA]">
            {foundPlayers >= targetPlayers ? 'میز عملیات آماده شد' : 'در حال جستجوی مأموران...'}
          </h1>
          <p className="mt-1.5 text-sm text-[#8993A4]">
            شبیه‌سازی صف همسان‌سازی در حالت آزمایشی (Demo)
          </p>

          {/* Animated SVG Radar */}
          <div className="relative my-8 h-56 w-56 flex items-center justify-center">
            <svg viewBox="0 0 220 220" className="h-full w-full" aria-hidden="true">
              <defs>
                <radialGradient id="radarCone" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="rgba(198,244,50,0.02)" />
                  <stop offset="100%" stopColor="rgba(198,244,50,0.22)" />
                </radialGradient>
              </defs>
              <circle cx="110" cy="110" r="102" fill="#0B101A" stroke="rgba(198,244,50,0.25)" strokeWidth="1.5" />
              <circle cx="110" cy="110" r="72" fill="none" stroke="rgba(198,244,50,0.16)" strokeDasharray="4 5" />
              <circle cx="110" cy="110" r="42" fill="none" stroke="rgba(198,244,50,0.14)" />
              <line x1="8" y1="110" x2="212" y2="110" stroke="rgba(198,244,50,0.12)" />
              <line x1="110" y1="8" x2="110" y2="212" stroke="rgba(198,244,50,0.12)" />

              {/* Rotating Sweep Sector */}
              <g className="animate-radar-sweep origin-center" style={{ transformOrigin: '110px 110px' }}>
                <path d="M110,110 L110,8 A102,102 0 0,1 188,45 Z" fill="url(#radarCone)" />
                <line x1="110" y1="110" x2="110" y2="8" stroke="#C6F432" strokeWidth="2" opacity="0.85" />
              </g>

              {/* Discovered agent blips */}
              {foundPlayers >= 2 && <circle cx="152" cy="72" r="5" fill="#C6F432" />}
              {foundPlayers >= 3 && <circle cx="72" cy="84" r="5" fill="#E8FF8A" />}
              {foundPlayers >= 4 && <circle cx="144" cy="154" r="5" fill="#C6F432" />}
              {foundPlayers >= 5 && <circle cx="64" cy="146" r="5" fill="#E8FF8A" />}
              {foundPlayers >= 6 && <circle cx="110" cy="46" r="5" fill="#C6F432" />}

              <circle cx="110" cy="110" r="7" fill="#C6F432" />
              <circle cx="110" cy="110" r="14" fill="none" stroke="#C6F432" strokeWidth="1.5" opacity="0.4" />
            </svg>
          </div>

          {/* Search Metrics */}
          <div className="grid grid-cols-2 gap-4 w-full rounded-2xl bg-[#0B101A] border border-white/[0.08] p-4">
            <div>
              <div className="text-xs text-[#8993A4] flex items-center justify-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[#C6F432]" />
                <span>بازیکنان یافت‌شده</span>
              </div>
              <div className="mt-1 font-mono-code text-xl font-bold text-[#F5F7FA]">
                {foundPlayers} / {targetPlayers}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#8993A4]">زمان سپری‌شده</div>
              <div className="mt-1 font-mono-code text-xl font-bold text-[#C6F432]">
                00:{String(elapsed).padStart(2, '0')}
              </div>
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onCancel}
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-white/8 px-6 py-3 text-sm font-semibold text-[#F5F7FA] hover:bg-rose-500/20 hover:text-rose-300 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span>لغو جستجو</span>
          </motion.button>
        </div>
      </div>
    </div>
  );
};
