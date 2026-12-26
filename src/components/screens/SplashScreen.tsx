import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft } from 'lucide-react';
import { LimooSpyEmblem } from '../brand/LimooSpyEmblem';
import { LimooSignatureFooter } from '../brand/LimooSignatureFooter';
import { HERO_BACKDROP_PATH } from '../../game/wordBank';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState(14);

  useEffect(() => {
    const start = Date.now();
    const duration = 2200;
    const interval = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, Math.round((elapsed / duration) * 100));
      setProgress(pct);
      if (pct >= 100) {
        window.clearInterval(interval);
      }
    }, 50);

    const timer = window.setTimeout(() => {
      onComplete();
    }, 2550);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timer);
    };
  }, [onComplete]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onComplete();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onComplete]);

  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-[#080B12] flex flex-col items-center justify-between px-6 py-10">
      {/* Cinematic key-art background */}
      <img
        src={HERO_BACKDROP_PATH}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover opacity-35 scale-105"
      />
      <div
        className="absolute inset-0 bg-gradient-to-b from-[#080B12]/90 via-[#080B12]/65 to-[#080B12]"
        aria-hidden="true"
      />
      <div className="absolute inset-0 classified-scanlines pointer-events-none" aria-hidden="true" />

      {/* Top brand affiliation */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="relative z-10 text-center"
      >
        <p className="font-brand text-[11px] tracking-[0.28em] text-[#8993A4]" dir="ltr">
          A GAME BY <span className="text-[#F5F7FA] font-semibold">LIMOO VPN</span>
        </p>
      </motion.div>

      {/* Center Emblem Lockup */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 flex flex-col items-center text-center"
      >
        <div className="relative mb-7">
          <div
            className="absolute inset-0 rounded-full bg-[#C6F432]/20 blur-2xl scale-125"
            aria-hidden="true"
          />
          <motion.div
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
            className="relative"
          >
            <LimooSpyEmblem size={108} />
          </motion.div>
        </div>

        <h1 className="font-brand text-4xl sm:text-6xl font-extrabold tracking-[0.14em] text-[#F5F7FA]" dir="ltr">
          LIMOO <span className="text-[#C6F432]">SPY</span>
        </h1>
        <p className="font-brand mt-3 text-xs sm:text-sm tracking-[0.3em] text-[#E8FF8A]/90" dir="ltr">
          EVERYONE HAS A SECRET.
        </p>
        <p className="mt-2 text-sm text-[#8993A4]">هر کسی یک راز دارد — وارد اتاق عملیات شوید</p>

        {/* Loading Progress */}
        <div className="mt-10 w-64 sm:w-72">
          <div className="flex items-center justify-between text-[11px] text-[#8993A4] mb-2">
            <span>آماده‌سازی پرونده محرمانه</span>
            <span className="font-mono-code text-[#C6F432]">{progress}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[#C6F432] transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          data-start="true"
          onClick={onComplete}
          className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#C6F432] px-7 py-3.5 text-sm font-bold text-[#080B12] hover:bg-[#E8FF8A] active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-[#C6F432]/15"
        >
          <span>ورود به مرکز فرماندهی</span>
          <ChevronLeft className="h-4 w-4" />
        </button>
      </motion.div>

      {/* Bottom brand slogan & signature */}
      <div className="relative z-10 text-center space-y-1.5">
        <p className="font-brand text-[11px] tracking-[0.26em] text-[#8993A4]" dir="ltr">
          CONNECT • BUILD • BEYOND
        </p>
        <LimooSignatureFooter compact />
      </div>
    </div>
  );
};
