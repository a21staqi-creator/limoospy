import React from 'react';
import { motion } from 'framer-motion';
import { Play, Plus, KeyRound, EyeOff, Trophy, Flame, ShieldAlert, Gift, Coins } from 'lucide-react';
import type { GameModeId, ScreenId, UserProfile } from '../../types/game';
import { calculateLevelFromXp } from '../../game/rules';
import { HERO_BACKDROP_PATH } from '../../game/wordBank';
import { LimooSpyEmblem } from '../brand/LimooSpyEmblem';
import { DAILY_MISSION_COIN_REWARD, getDivisionForMmr, getOperativeById, getOperativeLevelInfo } from '../../game/engine';
import { OperativePortrait } from '../ui/OperativePortrait';

interface HomeScreenProps {
  profile: UserProfile;
  onNavigate: (screen: ScreenId) => void;
  onQuickMatch: (mode?: GameModeId, anonymous?: boolean) => void;
  onClaimDailyMission: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  profile,
  onNavigate,
  onQuickMatch,
  onClaimDailyMission,
}) => {
  const levelInfo = calculateLevelFromXp(profile.xp);
  const division = getDivisionForMmr(profile.mmr);
  const activeOp = getOperativeById(profile.selectedOperativeId);
  const activeOpProg = profile.operatives[activeOp.id] ?? { xp: 0 };
  const activeOpLvl = getOperativeLevelInfo(activeOp.id, activeOpProg.xp);
  const missionReady = !profile.dailyMission.claimed && profile.dailyMission.progress >= profile.dailyMission.target;

  return (
    <div className="flex-1 flex flex-col justify-between gap-4 py-1">
      {/* Compact Centerpiece Hero */}
      <motion.section
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="relative flex-1 min-h-[250px] rounded-3xl overflow-hidden border border-[#C6F432]/20 bg-[#101622] flex flex-col items-center justify-center text-center px-5 py-6"
      >
        <img
          src={HERO_BACKDROP_PATH}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div
          className="absolute inset-0 bg-gradient-to-b from-[#080B12]/70 via-[#080B12]/55 to-[#080B12]/95"
          aria-hidden="true"
        />
        <div className="absolute inset-0 classified-scanlines pointer-events-none opacity-45" aria-hidden="true" />

        <div className="relative z-10 flex flex-col items-center">
          <div className="relative mb-4">
            <div className="absolute inset-0 rounded-full bg-[#C6F432]/25 blur-2xl scale-125" aria-hidden="true" />
            <motion.div
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
              className="relative"
            >
              <LimooSpyEmblem size={82} />
            </motion.div>
          </div>

          <h1
            className="font-brand text-4xl font-extrabold tracking-[0.14em] text-[#F5F7FA]"
            dir="ltr"
          >
            LIMOO <span className="text-[#C6F432]">SPY</span>
          </h1>
          <p className="mt-1.5 text-xs text-[#E8FF8A]/90 font-medium">
            {division.labelFa} · <span dir="ltr" className="font-mono-code">{profile.mmr} MMR</span>
          </p>

          {/* Compact inline mini stats */}
          <div className="mt-4 flex items-center gap-3.5 text-xs text-[#F5F7FA]/90">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Trophy className="h-3.5 w-3.5 text-[#C6F432]" />
              <span>{profile.wins} برد</span>
            </span>
            <span className="text-white/20" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              <span>{profile.streak} متوالی</span>
            </span>
            <span className="text-white/20" aria-hidden="true">·</span>
            <span className="font-mono-code text-[#C6F432]" dir="ltr">
              {levelInfo.currentLevelXp}/{levelInfo.nextLevelXp} XP
            </span>
          </div>
        </div>
      </motion.section>

      {/* Claimable Daily Mission Compact Strip */}
      {missionReady && (
        <button
          type="button"
          onClick={onClaimDailyMission}
          className="w-full flex items-center justify-between gap-2 rounded-2xl bg-[#C6F432]/14 border border-[#C6F432]/45 px-3.5 py-2.5 text-right hover:bg-[#C6F432]/20 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Gift className="h-4 w-4 text-[#C6F432] shrink-0" />
            <span className="text-xs font-extrabold text-[#E8FF8A] truncate">
              پاداش مأموریت روزانه آماده است!
            </span>
          </div>
          <span className="inline-flex items-center gap-1 font-mono-code text-[11px] font-extrabold text-amber-300 shrink-0">
            <span dir="ltr">+{DAILY_MISSION_COIN_REWARD}</span>
            <Coins className="h-3.5 w-3.5 text-amber-300" />
          </span>
        </button>
      )}

      {/* Active Operative Quick-Switch Strip */}
      <button
        type="button"
        onClick={() => onNavigate('operatives')}
        className="w-full flex items-center justify-between gap-3 rounded-2xl bg-[#101622] border border-white/[0.08] px-3.5 py-2.5 hover:border-[#C6F432]/40 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <OperativePortrait
            operative={activeOp}
            className="h-10 w-10 rounded-xl ring-1 ring-[#C6F432]/60 shrink-0"
          />
          <div className="text-right min-w-0">
            <div className="text-xs font-extrabold text-[#F5F7FA] truncate">
              {activeOp.nameFa}
            </div>
            <div className="text-[11px] text-[#8993A4] truncate">
              مهارت: {activeOp.ability.nameFa} · <span className="text-[#C6F432]">سطح {activeOpLvl.level}</span>
            </div>
          </div>
        </div>
        <span className="text-[11px] font-bold text-[#E8FF8A] shrink-0 whitespace-nowrap">
          تغییر مأمور
        </span>
      </button>

      {/* Primary Action Stack — Zero Clutter, Instant Play */}
      <div className="space-y-3">
        <motion.button
          type="button"
          data-start="true"
          whileTap={{ scale: 0.97 }}
          onClick={() => onQuickMatch('classic', false)}
          className="w-full flex items-center justify-center gap-3 rounded-2xl bg-[#C6F432] py-4 px-6 text-lg font-extrabold text-[#080B12] hover:bg-[#E8FF8A] transition-colors cursor-pointer shadow-[0_12px_32px_rgba(198,244,50,0.22)]"
        >
          <Play className="h-5 w-5 fill-current" />
          <span>شروع بازی</span>
        </motion.button>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('create_room')}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#101622] border border-white/[0.09] py-3.5 px-4 text-sm font-bold text-[#F5F7FA] hover:border-[#C6F432]/45 hover:text-[#C6F432] transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4 text-[#C6F432]" />
            <span>ساخت اتاق</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('join_room')}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#101622] border border-white/[0.09] py-3.5 px-4 text-sm font-bold text-[#F5F7FA] hover:border-[#C6F432]/45 hover:text-[#C6F432] transition-colors cursor-pointer"
          >
            <KeyRound className="h-4 w-4 text-[#E8FF8A]" />
            <span>ورود با کد</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={() => onQuickMatch('duel', true)}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.03] border border-white/[0.06] py-2.5 px-3 text-xs font-semibold text-[#8993A4] hover:text-[#F5F7FA] hover:border-white/15 transition-colors cursor-pointer"
          >
            <EyeOff className="h-3.5 w-3.5 text-[#C6F432]" />
            <span>دوئل ناشناس</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('modes')}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.03] border border-white/[0.06] py-2.5 px-3 text-xs font-semibold text-[#8993A4] hover:text-[#F5F7FA] hover:border-white/15 transition-colors cursor-pointer"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-[#E8FF8A]" />
            <span>حالت‌های بازی</span>
          </button>
        </div>
      </div>
    </div>
  );
};
