import React from 'react';
import { motion } from 'framer-motion';
import { ShieldAlert, Swords, Lock, Globe, Users, Clock, ChevronLeft } from 'lucide-react';
import type { GameModeId } from '../../types/game';
import { GAME_MODES } from '../../game/wordBank';
import { PageHeader } from '../ui/Primitives';

interface GameModesScreenProps {
  onBack: () => void;
  onStartMode: (mode: GameModeId) => void;
  onConfigureRoom: (mode: GameModeId) => void;
}

const MODE_VISUALS: Record<
  GameModeId,
  { Icon: React.ElementType; highlight: string }
> = {
  classic: { Icon: ShieldAlert, highlight: 'border-[#C6F432]/25 hover:border-[#C6F432]/60' },
  duel: { Icon: Swords, highlight: 'border-white/10 hover:border-[#E8FF8A]/50' },
  private: { Icon: Lock, highlight: 'border-white/10 hover:border-[#C6F432]/50' },
  public: { Icon: Globe, highlight: 'border-white/10 hover:border-[#C6F432]/50' },
};

export const GameModesScreen: React.FC<GameModesScreenProps> = ({
  onBack,
  onStartMode,
  onConfigureRoom,
}) => {
  return (
    <div className="pb-8">
      <PageHeader
        title="انتخاب حالت عملیات"
        subtitle="یکی از ۴ ساختار بازی را برای ورود یا ساخت اتاق انتخاب کنید"
        onBack={onBack}
      />

      <div className="space-y-3.5">
        {GAME_MODES.map((mode, idx) => {
          const { Icon, highlight } = MODE_VISUALS[mode.id];
          return (
            <motion.article
              key={mode.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: idx * 0.05 }}
              className={`glass-panel rounded-3xl p-6 sm:p-7 flex flex-col justify-between transition-colors ${highlight}`}
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B101A] border border-[#C6F432]/20 text-[#C6F432]">
                    <Icon className="h-7 w-7" />
                  </div>
                  <div className="text-left">
                    <div className="font-brand text-xs font-bold tracking-[0.16em] text-[#C6F432]" dir="ltr">
                      {mode.titleEn}
                    </div>
                    <div className="text-xs text-[#8993A4] mt-1">{mode.featuredLabel}</div>
                  </div>
                </div>

                <h2 className="mt-6 text-xl font-bold text-[#F5F7FA]">{mode.titleFa}</h2>
                <p className="mt-2 text-sm text-[#8993A4] leading-relaxed">{mode.description}</p>

                <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-[#F5F7FA]/85 pt-4 border-t border-white/[0.07]">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-[#C6F432]" />
                    <span>{mode.playerRange}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-[#E8FF8A]" />
                    <span>{mode.durationMinutes} دقیقه</span>
                  </span>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onStartMode(mode.id)}
                  className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#C6F432] py-3 px-4 text-sm font-bold text-[#080B12] hover:bg-[#E8FF8A] transition-colors cursor-pointer"
                >
                  <span>{mode.id === 'private' ? 'ساخت اتاق خصوصی' : 'شروع فوری'}</span>
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onConfigureRoom(mode.id)}
                  className="rounded-xl bg-white/5 px-4 py-3 text-sm font-medium text-[#F5F7FA] hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                >
                  تنظیمات اتاق
                </button>
              </div>
            </motion.article>
          );
        })}
      </div>
    </div>
  );
};
