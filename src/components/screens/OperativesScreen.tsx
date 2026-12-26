import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, Check, Shield, Zap, TrendingUp, X, Trophy, Coins, AlertTriangle } from 'lucide-react';
import type { UserProfile } from '../../types/game';
import {
  OPERATIVES,
  createInitialOperativeProgress,
  getDivisionForMmr,
  getDivisionProgressPercent,
  getOperativeById,
  getOperativeLevelInfo,
  isOperativeUnlocked,
  type OperativeDefinition,
  type OperativeId,
  type OperativeRarity,
} from '../../game/engine';
import { OperativePortrait } from '../ui/OperativePortrait';

interface OperativesScreenProps {
  profile: UserProfile;
  onSelectOperative: (id: OperativeId) => void;
  onUnlockWithCoins: (id: OperativeId) => void;
}

type GenderFilter = 'all' | 'female' | 'male';

const RARITY_STYLES: Record<OperativeRarity, { border: string; text: string }> = {
  common: { border: 'border-white/15', text: 'text-[#8993A4]' },
  rare: { border: 'border-[#7CC4FF]/40', text: 'text-[#7CC4FF]' },
  epic: { border: 'border-[#C59BFF]/45', text: 'text-[#C59BFF]' },
  legendary: { border: 'border-[#FACC15]/55', text: 'text-[#FACC15]' },
};

export const OperativesScreen: React.FC<OperativesScreenProps> = ({
  profile,
  onSelectOperative,
  onUnlockWithCoins,
}) => {
  const [inspectOp, setInspectOp] = useState<OperativeDefinition | null>(null);
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('all');

  const unlockStats = useMemo(
    () => ({
      xp: profile.xp,
      wins: profile.wins,
      spyWins: profile.spyWins,
      mmr: profile.mmr,
      unlockedOperativeIds: profile.unlockedOperativeIds,
    }),
    [profile.xp, profile.wins, profile.spyWins, profile.mmr, profile.unlockedOperativeIds],
  );

  const femaleCount = useMemo(() => OPERATIVES.filter((o) => o.gender === 'female').length, []);
  const maleCount = useMemo(() => OPERATIVES.filter((o) => o.gender === 'male').length, []);
  const unlockedCount = useMemo(
    () => OPERATIVES.filter((o) => isOperativeUnlocked(o, unlockStats)).length,
    [unlockStats],
  );

  const filteredOperatives = useMemo(
    () => (genderFilter === 'all' ? OPERATIVES : OPERATIVES.filter((o) => o.gender === genderFilter)),
    [genderFilter],
  );

  const activeOp = getOperativeById(profile.selectedOperativeId);
  const activeProg = profile.operatives[activeOp.id] ?? createInitialOperativeProgress(activeOp.id);
  const activeLvl = getOperativeLevelInfo(activeOp.id, activeProg.xp);
  const totalGames = activeProg.wins + activeProg.losses;
  const activeWinRate = totalGames > 0 ? Math.round((activeProg.wins / totalGames) * 100) : 0;
  const activeAtRisk = activeLvl.level > 1 && activeProg.demotionShield === false;

  const division = getDivisionForMmr(profile.mmr);
  const divPct = getDivisionProgressPercent(profile.mmr);

  return (
    <div className="space-y-4 pb-3">
      {/* Compact Competitive Division + Coin Strip */}
      <section className="rounded-2xl bg-[#101622] border border-white/[0.08] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
              style={{ backgroundColor: division.accentBg, borderColor: division.accentBorder }}
            >
              <Trophy className="h-4 w-4" style={{ color: division.color }} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-[#8993A4]">رتبه رقابتی</div>
              <div className="text-sm font-extrabold truncate" style={{ color: division.color }}>
                {division.labelFa}
              </div>
            </div>
          </div>

          <div className="text-left shrink-0">
            <div className="font-mono-code text-base font-extrabold text-[#F5F7FA]" dir="ltr">
              {profile.mmr} <span className="text-[11px] font-medium text-[#8993A4]">MMR</span>
            </div>
            <div className="text-[10px] text-[#8993A4]" dir="ltr">
              {division.maxMmr ? `NEXT ${division.maxMmr + 1}` : 'APEX TIER'}
            </div>
          </div>
        </div>
        <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${divPct}%`, backgroundColor: division.color }}
          />
        </div>
      </section>

      {/* Equipped Active Operative Spotlight */}
      <section className="relative rounded-3xl overflow-hidden bg-[#101622] border border-[#C6F432]/30 p-4">
        <div className="flex items-center gap-3.5">
          <div className="relative shrink-0 h-20 w-20">
            <OperativePortrait
              operative={activeOp}
              className="h-20 w-20 rounded-2xl ring-2 ring-[#C6F432]/70"
            />
            <span
              dir="ltr"
              className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-md bg-[#C6F432] px-2 py-0.5 text-[10px] font-extrabold text-[#080B12] font-mono-code whitespace-nowrap"
            >
              LVL {activeLvl.level}
            </span>
          </div>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] text-[#8993A4]">
              <span className={RARITY_STYLES[activeOp.rarity].text}>{activeOp.rarityLabelFa}</span>
              <span aria-hidden="true">·</span>
              <span>{activeOp.gender === 'female' ? 'زن' : 'مرد'}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#C6F432]">{activeLvl.titleFa}</span>
            </div>
            <h2 className="text-base font-extrabold text-[#F5F7FA] truncate">{activeOp.nameFa}</h2>
            <div className="flex items-center gap-2.5 text-[11px] text-[#F5F7FA]/85 tabular-nums">
              <span>{activeProg.wins} برد / {activeProg.losses} باخت</span>
              <span aria-hidden="true">·</span>
              <span dir="ltr" className="text-[#C6F432] font-mono-code">
                {activeWinRate}% WR
              </span>
            </div>

            {activeAtRisk && (
              <div className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-400">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                <span>در خطر سقوط سطح (باخت بعدی = افت سطح)</span>
              </div>
            )}

            <div className="pt-0.5">
              <div className="flex items-center justify-between text-[10px] text-[#8993A4] mb-1">
                <span>{activeLvl.milestoneFa}</span>
                <span dir="ltr" className="font-mono-code text-[#E8FF8A]">
                  {activeLvl.xpInLevel}/{activeLvl.xpRequired}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    activeAtRisk ? 'bg-amber-400' : 'bg-[#C6F432]'
                  }`}
                  style={{ width: `${activeLvl.progressPercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3.5 pt-3 border-t border-white/[0.07] grid grid-cols-2 gap-2.5 text-[11px]">
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1 font-bold text-[#C6F432]">
              <Zap className="h-3.5 w-3.5 shrink-0" />
              <span>{activeOp.ability.nameFa}</span>
            </div>
            <p className="text-[#8993A4] leading-relaxed">{activeOp.ability.summaryFa}</p>
          </div>
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1 font-bold text-[#E8FF8A]">
              <Shield className="h-3.5 w-3.5 shrink-0" />
              <span>پاداش سطح {activeLvl.level}</span>
            </div>
            <p className="text-[#8993A4] leading-relaxed tabular-nums">
              <span dir="ltr" className="inline-block font-mono-code text-[#C6F432]">+{activeLvl.winXpBonusPercent}% XP</span> · {activeLvl.passiveShieldPercent}% سپر باخت
            </p>
          </div>
        </div>
      </section>

      {/* Roster Header + Gender Filter Tabs */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-sm font-extrabold text-[#F5F7FA]">فهرست مأموران ویژه</h3>
          <span className="text-[11px] text-[#8993A4] tabular-nums">
            {unlockedCount} / {OPERATIVES.length} آزاد
          </span>
        </div>

        <div
          role="tablist"
          aria-label="فیلتر جنسیت مأموران"
          className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#101622] border border-white/[0.08]"
        >
          {[
            { id: 'all' as const, label: `همه (${OPERATIVES.length})` },
            { id: 'female' as const, label: `زن (${femaleCount})` },
            { id: 'male' as const, label: `مرد (${maleCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={genderFilter === tab.id}
              onClick={() => setGenderFilter(tab.id)}
              className={`rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                genderFilter === tab.id
                  ? 'bg-[#C6F432] text-[#080B12]'
                  : 'text-[#8993A4] hover:text-[#F5F7FA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2-Column Character Grid */}
      <div className="grid grid-cols-2 gap-3">
        {filteredOperatives.map((op) => {
          const unlocked = isOperativeUnlocked(op, unlockStats);
          const selected = profile.selectedOperativeId === op.id;
          const prog = profile.operatives[op.id] ?? createInitialOperativeProgress(op.id);
          const lvl = getOperativeLevelInfo(op.id, prog.xp);
          const rarityStyle = RARITY_STYLES[op.rarity];
          const cost = op.unlock.coinCost ?? 0;

          return (
            <motion.button
              key={op.id}
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setInspectOp(op)}
              className={`group text-right rounded-2xl overflow-hidden bg-[#101622] border transition-colors cursor-pointer ${
                selected
                  ? 'border-[#C6F432] shadow-[0_0_0_1px_rgba(198,244,50,0.3)]'
                  : unlocked
                    ? rarityStyle.border
                    : 'border-white/[0.06] opacity-90'
              }`}
            >
              <div className="relative aspect-square w-full overflow-hidden bg-[#080B12]">
                <OperativePortrait
                  operative={op}
                  locked={!unlocked}
                  className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#080B12] via-transparent to-transparent" />

                <div className="absolute top-2 right-2 left-2 flex items-center justify-between">
                  <span
                    dir="ltr"
                    className="font-mono-code text-[10px] font-extrabold text-[#F5F7FA] bg-black/65 rounded-md px-1.5 py-0.5"
                  >
                    LVL {lvl.level}
                  </span>
                  {selected ? (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#C6F432] text-[#080B12]">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  ) : !unlocked ? (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-[#F5F7FA]">
                      <Lock className="h-3.5 w-3.5" />
                    </span>
                  ) : null}
                </div>

                <div className="absolute bottom-2 right-2 left-2">
                  <div className={`text-[10px] font-semibold ${rarityStyle.text}`}>
                    {op.rarityLabelFa} · {op.classLabelFa}
                  </div>
                  <div className="text-xs font-extrabold text-[#F5F7FA] truncate">
                    {op.nameFa}
                  </div>
                </div>
              </div>

              <div className="p-2.5 space-y-1.5">
                {unlocked ? (
                  <>
                    <div className="flex items-center justify-between text-[10px] text-[#8993A4]">
                      <span className="truncate">{op.ability.nameFa}</span>
                      <span dir="ltr" className="font-mono-code text-[#C6F432] shrink-0">
                        {prog.wins}W-{prog.losses}L
                      </span>
                    </div>
                    <div className="h-1 w-full rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          lvl.level > 1 && prog.demotionShield === false ? 'bg-amber-400' : 'bg-[#C6F432]'
                        }`}
                        style={{ width: `${lvl.progressPercent}%` }}
                      />
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between text-[10px] gap-1">
                    <span className="text-[#8993A4] truncate">{op.unlock.labelFa}</span>
                    {cost > 0 && (
                      <span dir="ltr" className="inline-flex items-center gap-0.5 font-mono-code font-bold text-amber-300 shrink-0">
                        {cost}
                        <Coins className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>
                )}
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Operative Inspection / Equip / Coin Unlock Modal */}
      <AnimatePresence>
        {inspectOp && (() => {
          const unlocked = isOperativeUnlocked(inspectOp, unlockStats);
          const selected = profile.selectedOperativeId === inspectOp.id;
          const prog = profile.operatives[inspectOp.id] ?? createInitialOperativeProgress(inspectOp.id);
          const lvl = getOperativeLevelInfo(inspectOp.id, prog.xp);
          const cost = inspectOp.unlock.coinCost ?? 0;
          const canBuy = !unlocked && cost > 0 && (profile.coins ?? 0) >= cost;

          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setInspectOp(null)}
              className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <motion.div
                initial={{ scale: 0.92, y: 14 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.94, y: 10 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[380px] rounded-3xl overflow-hidden bg-[#101622] border border-white/12 shadow-2xl"
              >
                <div className="relative h-52 w-full bg-[#080B12]">
                  <OperativePortrait
                    operative={inspectOp}
                    locked={!unlocked}
                    className="h-full w-full"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#101622] via-[#101622]/30 to-transparent" />
                  <button
                    type="button"
                    onClick={() => setInspectOp(null)}
                    aria-label="بستن"
                    className="absolute top-3 left-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-[#F5F7FA] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <div className="absolute bottom-3 right-4 left-4">
                    <div className="text-[11px] font-semibold" style={{ color: inspectOp.accentHex }}>
                      {inspectOp.rarityLabelFa} · {inspectOp.gender === 'female' ? 'زن' : 'مرد'} · {lvl.titleFa}
                    </div>
                    <h2 className="text-xl font-extrabold text-[#F5F7FA]">{inspectOp.nameFa}</h2>
                  </div>
                </div>

                <div className="p-4 space-y-3.5">
                  <p className="text-xs text-[#8993A4] leading-relaxed">{inspectOp.bioFa}</p>

                  {/* Core Attribute Bars */}
                  <div className="space-y-2 text-[11px]">
                    {[
                      { label: 'هوش و تحلیل', value: inspectOp.stats.intel },
                      { label: 'استتار جاسوسی', value: inspectOp.stats.stealth },
                      { label: 'نفوذ و دفاع رأی', value: inspectOp.stats.influence },
                    ].map((s) => (
                      <div key={s.label} className="flex items-center gap-3">
                        <span className="w-24 text-[#8993A4] shrink-0">{s.label}</span>
                        <div className="flex-1 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${s.value}%`, backgroundColor: inspectOp.accentHex }}
                          />
                        </div>
                        <span dir="ltr" className="font-mono-code text-[#F5F7FA] w-7 text-left tabular-nums">
                          {s.value}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Ability Effects */}
                  <div className="rounded-2xl bg-[#080B12] border border-white/[0.07] p-3 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#C6F432] inline-flex items-center gap-1">
                        <Zap className="h-3.5 w-3.5" />
                        <span>{inspectOp.ability.nameFa}</span>
                      </span>
                      <span className="text-[#8993A4] tabular-nums">
                        سطح {lvl.level} · {lvl.milestoneFa}
                      </span>
                    </div>
                    <p className="text-[#F5F7FA]/85 leading-relaxed">
                      <strong className="text-[#E8FF8A]">شهروند:</strong> {inspectOp.ability.civilianEffectFa}
                    </p>
                    <p className="text-[#F5F7FA]/85 leading-relaxed">
                      <strong className="text-rose-400">جاسوس:</strong> {inspectOp.ability.spyEffectFa}
                    </p>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#8993A4]">
                    <span className="inline-flex items-center gap-1">
                      <TrendingUp className="h-3.5 w-3.5 text-[#C6F432]" />
                      <span>
                        پاداش برد:{' '}
                        <span dir="ltr" className="inline-block font-mono-code text-[#C6F432]">
                          +{lvl.winXpBonusPercent}% XP
                        </span>
                      </span>
                    </span>
                    <span>
                      سپر باخت:{' '}
                      <span dir="ltr" className="inline-block font-mono-code tabular-nums">
                        {lvl.passiveShieldPercent}%
                      </span>
                    </span>
                  </div>

                  {unlocked ? (
                    <button
                      type="button"
                      disabled={selected}
                      onClick={() => {
                        onSelectOperative(inspectOp.id);
                        setInspectOp(null);
                      }}
                      className={`w-full rounded-2xl py-3.5 text-sm font-extrabold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-white/10 text-[#C6F432] cursor-default'
                          : 'bg-[#C6F432] text-[#080B12] hover:bg-[#E8FF8A]'
                      }`}
                    >
                      {selected ? 'در حال استفاده' : 'انتخاب این مأمور'}
                    </button>
                  ) : (
                    <div className="space-y-2">
                      {cost > 0 && (
                        <button
                          type="button"
                          disabled={!canBuy}
                          onClick={() => {
                            onUnlockWithCoins(inspectOp.id);
                            setInspectOp(null);
                          }}
                          className={`w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold transition-colors ${
                            canBuy
                              ? 'bg-amber-400 text-[#080B12] hover:bg-amber-300 cursor-pointer'
                              : 'bg-white/[0.06] text-[#8993A4] cursor-not-allowed'
                          }`}
                        >
                          <Coins className="h-4 w-4" />
                          <span>
                            {canBuy ? `آزادسازی فوری (${cost} سکه)` : `${cost} سکه لازم است (موجودی: ${profile.coins ?? 0})`}
                          </span>
                        </button>
                      )}
                      <div className="text-center text-[11px] text-[#8993A4]">
                        یا آزادسازی رایگان با: <strong className="text-[#F5F7FA]">{inspectOp.unlock.labelFa}</strong>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
};
