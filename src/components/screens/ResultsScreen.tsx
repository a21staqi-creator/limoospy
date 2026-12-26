import React from 'react';
import { motion } from 'framer-motion';
import { Trophy, ShieldAlert, RotateCcw, Home, TrendingUp, TrendingDown, Shield, Coins, Sparkles, AlertTriangle } from 'lucide-react';
import type { MatchResult, Player } from '../../types/game';
import { formatCountdown } from '../../game/rules';
import { getOperativeById } from '../../game/engine';
import { AgentAvatar } from '../ui/Primitives';
import { OperativePortrait } from '../ui/OperativePortrait';

interface ResultsScreenProps {
  result: MatchResult;
  players: Player[];
  onPlayAgain: () => void;
  onReturnHome: () => void;
  onOpenOperatives: () => void;
}

const REASON_LABELS: Record<MatchResult['reason'], string> = {
  spy_caught: 'جاسوس شناسایی و لو رفت!',
  wrong_accusation: 'شهروند بی‌گناه انتخاب شد؛ جاسوس فرار کرد!',
  spy_guessed_word: 'جاسوس کلمه را درست حدس زد!',
  spy_failed_guess: 'جاسوس اشتباه حدس زد و باخت.',
  timeout: 'زمان تمام شد و جاسوس در رفت.',
  tie: 'آرا مساوی شد؛ جاسوس فرار کرد.',
};

export const ResultsScreen: React.FC<ResultsScreenProps> = ({
  result,
  players,
  onPlayAgain,
  onReturnHome,
  onOpenOperatives,
}) => {
  const civiliansWon = result.winningTeam === 'civilians';
  const spyPlayers = players.filter((p) => result.spyIds.includes(p.id));
  const rating = result.ratingOutcome;
  const op = rating ? getOperativeById(rating.operativeId) : null;

  return (
    <div className="flex-1 flex flex-col justify-between gap-4 pb-2">
      <div className="space-y-3.5">
        <motion.section
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          className={`rounded-3xl p-5 text-center border ${
            civiliansWon
              ? 'bg-gradient-to-b from-[#13221A] to-[#0B101A] border-[#C6F432]/40'
              : 'bg-gradient-to-b from-[#25121A] to-[#0B101A] border-rose-500/40'
          }`}
        >
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl mb-3 border ${
              civiliansWon
                ? 'bg-[#C6F432]/15 border-[#C6F432]/45 text-[#C6F432]'
                : 'bg-rose-500/15 border-rose-500/45 text-rose-400'
            }`}
          >
            {civiliansWon ? <Trophy className="h-7 w-7" /> : <ShieldAlert className="h-7 w-7" />}
          </div>
          <h1 className={`text-2xl font-extrabold ${civiliansWon ? 'text-[#C6F432]' : 'text-rose-400'}`}>
            {civiliansWon ? 'پیروزی شهروندان' : 'پیروزی جاسوس‌ها'}
          </h1>
          <p className="mt-1 text-xs text-[#F5F7FA]/85">{REASON_LABELS[result.reason]}</p>

          <div className="mt-4 rounded-2xl bg-black/35 border border-white/10 p-3">
            <div className="text-[11px] text-[#8993A4]">کلمه رمز ({result.categoryLabel})</div>
            <div className="mt-0.5 text-lg font-extrabold text-[#F5F7FA]">{result.secretWord}</div>
          </div>
        </motion.section>

        {/* Competitive MMR & Operative Mastery Outcome */}
        {rating && op && (
          <section className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <OperativePortrait
                  operative={op}
                  className="h-11 w-11 rounded-xl ring-1 ring-[#C6F432]/50 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#F5F7FA] truncate">{op.nameFa}</div>
                  <div className="text-[11px] text-[#8993A4] flex items-center gap-1.5 flex-wrap">
                    <span>سطح {rating.operativeAfter.level}</span>
                    {rating.operativeLeveledUp && (
                      <span className="text-[#C6F432] font-bold">↑ ارتقا!</span>
                    )}
                    {rating.operativeDemoted && (
                      <span className="text-rose-400 font-bold">↓ افت سطح!</span>
                    )}
                    {rating.operativeDemotionSaved && (
                      <span className="inline-flex items-center gap-0.5 text-amber-400 font-bold">
                        <AlertTriangle className="h-3 w-3" />
                        سپر سقوط فعال شد!
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-left shrink-0">
                <div
                  dir="ltr"
                  className={`font-mono-code text-sm font-extrabold ${
                    rating.operativeXpDelta >= 0 ? 'text-[#C6F432]' : 'text-rose-400'
                  }`}
                >
                  {rating.operativeXpDelta >= 0 ? `+${rating.operativeXpDelta}` : rating.operativeXpDelta} XP
                </div>
                <div className="text-[10px] text-[#8993A4]">تجربه مأمور</div>
              </div>
            </div>

            {(rating.accountLeveledUp || rating.newlyUnlockedOperativeIds.length > 0 || rating.newlyUnlockedAchievementTitles.length > 0) && (
              <div className="rounded-xl bg-[#C6F432]/12 border border-[#C6F432]/35 px-3 py-2 space-y-1 text-[11px]">
                {rating.accountLeveledUp && (
                  <div className="font-bold text-[#C6F432] flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>سطح حساب ارتقا یافت: {rating.accountLevelBefore} → {rating.accountLevelAfter}</span>
                  </div>
                )}
                {rating.newlyUnlockedOperativeIds.length > 0 && (
                  <div className="text-[#E8FF8A] font-semibold">
                    مأمور جدید آزاد شد: {rating.newlyUnlockedOperativeIds.map((id) => getOperativeById(id).nameFa).join('، ')}
                  </div>
                )}
                {rating.newlyUnlockedAchievementTitles.length > 0 && (
                  <div className="text-[#F5F7FA]/90">
                    نشان جدید: {rating.newlyUnlockedAchievementTitles.join('، ')}
                  </div>
                )}
              </div>
            )}

            <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  rating.operativeXpDelta >= 0 ? 'bg-[#C6F432]' : 'bg-rose-400'
                }`}
                style={{ width: `${rating.operativeAfter.progressPercent}%` }}
              />
            </div>

            {/* Division & MMR Breakdown */}
            <div className="pt-2 border-t border-white/[0.07] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: rating.divisionAfter.color }}>
                  {rating.promoted ? (
                    <TrendingUp className="h-3.5 w-3.5" />
                  ) : rating.demoted ? (
                    <TrendingDown className="h-3.5 w-3.5" />
                  ) : (
                    <Shield className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {rating.divisionAfter.labelFa}
                    {rating.promoted ? ' · صعود رتبه!' : rating.demoted ? ' · سقوط رتبه!' : ''}
                  </span>
                </span>
                <span dir="ltr" className="inline-flex items-center gap-1 font-mono-code font-bold text-[#F5F7FA]">
                  <span>{rating.mmrBefore}</span>
                  <span className="text-[#8993A4]" aria-hidden="true">→</span>
                  <span>{rating.mmrAfter}</span>
                </span>
              </div>

              <div className="space-y-1">
                {rating.breakdown.map((item, idx) => (
                  <div key={`${item.label}-${idx}`} className="flex items-center justify-between text-[11px]">
                    <span className="text-[#8993A4]">{item.label}</span>
                    <span
                      dir="ltr"
                      className={`font-mono-code font-bold ${
                        item.delta >= 0 ? 'text-[#E8FF8A]' : 'text-rose-400'
                      }`}
                    >
                      {item.delta >= 0 ? `+${item.delta}` : item.delta} {item.kind.toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Spy Reveal */}
        <section className="glass-panel rounded-2xl p-3.5 space-y-2">
          <div className="text-xs font-bold text-[#8993A4]">جاسوس این دست</div>
          {spyPlayers.map((spy) => (
            <div
              key={spy.id}
              className="flex items-center justify-between gap-3 rounded-xl bg-rose-500/10 border border-rose-500/30 p-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <AgentAvatar src={spy.avatar} name={spy.name} size="sm" />
                <span className="text-sm font-bold text-[#F5F7FA] truncate">{spy.name}</span>
              </div>
              <span className="font-brand text-xs font-bold text-rose-400" dir="ltr">
                SPY
              </span>
            </div>
          ))}
        </section>

        {/* Compact Summary Row */}
        <div className="grid grid-cols-4 gap-2">
          <div className="glass-panel rounded-2xl p-2.5 text-center">
            <div className="text-[10px] text-[#8993A4]">XP حساب</div>
            <div dir="ltr" className="font-mono-code text-sm font-extrabold text-[#C6F432] mt-0.5">
              +{result.xpEarned}
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-2.5 text-center">
            <div className="text-[10px] text-[#8993A4]">MMR</div>
            <div
              dir="ltr"
              className={`font-mono-code text-sm font-extrabold mt-0.5 ${
                result.scoreDelta >= 0 ? 'text-[#E8FF8A]' : 'text-rose-400'
              }`}
            >
              {result.scoreDelta >= 0 ? `+${result.scoreDelta}` : result.scoreDelta}
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-2.5 text-center">
            <div className="text-[10px] text-[#8993A4] inline-flex items-center gap-0.5 justify-center">
              <Coins className="h-2.5 w-2.5 text-amber-300" />
              <span>سکه</span>
            </div>
            <div dir="ltr" className="font-mono-code text-sm font-extrabold text-amber-300 mt-0.5">
              +{rating?.coinsEarned ?? 0}
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-2.5 text-center">
            <div className="text-[10px] text-[#8993A4]">زمان</div>
            <div dir="ltr" className="font-mono-code text-sm font-bold text-[#F5F7FA] mt-0.5">
              {formatCountdown(result.durationSeconds)}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-2 pt-1">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#C6F432] py-3.5 text-sm font-extrabold text-[#080B12] hover:bg-[#E8FF8A] cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>دوباره</span>
          </button>
          <button
            type="button"
            onClick={onReturnHome}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white/8 py-3.5 text-sm font-bold text-[#F5F7FA] hover:bg-white/14 cursor-pointer"
          >
            <Home className="h-4 w-4" />
            <span>خانه</span>
          </button>
        </div>
        <button
          type="button"
          onClick={onOpenOperatives}
          className="w-full rounded-xl bg-white/[0.04] py-2.5 text-xs font-semibold text-[#E8FF8A] hover:bg-white/[0.08] cursor-pointer"
        >
          مدیریت و ارتقای مأموران
        </button>
      </div>
    </div>
  );
};
