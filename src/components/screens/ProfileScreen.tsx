import React, { useState } from 'react';
import { Award, Edit3, Check, Coins, Users } from 'lucide-react';
import type { UserProfile } from '../../types/game';
import { calculateLevelFromXp } from '../../game/rules';
import { AVATAR_LIST, getGameModeMeta } from '../../game/wordBank';
import {
  OPERATIVES,
  getDivisionForMmr,
  getOperativeById,
  getOperativeLevelInfo,
  isOperativeUnlocked,
} from '../../game/engine';
import { AgentAvatar } from '../ui/Primitives';

interface ProfileScreenProps {
  profile: UserProfile;
  onUpdateProfile: (patch: Partial<Pick<UserProfile, 'username' | 'avatar'>>) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ profile, onUpdateProfile }) => {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile.username);

  const levelInfo = calculateLevelFromXp(profile.xp);
  const division = getDivisionForMmr(profile.mmr);
  const activeOp = getOperativeById(profile.selectedOperativeId);
  const activeOpProg = profile.operatives[activeOp.id] ?? { xp: 0 };
  const activeOpLvl = getOperativeLevelInfo(activeOp.id, activeOpProg.xp);
  const totalGames = profile.wins + profile.losses;
  const winRate = totalGames > 0 ? Math.round((profile.wins / totalGames) * 100) : 0;
  const unlockedCount = OPERATIVES.filter((op) =>
    isOperativeUnlocked(op, {
      xp: profile.xp,
      wins: profile.wins,
      spyWins: profile.spyWins,
      mmr: profile.mmr,
      unlockedOperativeIds: profile.unlockedOperativeIds,
    }),
  ).length;

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftName.trim().length < 2) return;
    onUpdateProfile({ username: draftName.trim() });
    setEditing(false);
  };

  return (
    <div className="space-y-4">
      {/* Compact Agent Card */}
      <section className="glass-panel-accent rounded-3xl p-5 flex flex-col items-center text-center">
        <AgentAvatar src={profile.avatar} name={profile.username} size="lg" highlight />

        <div className="mt-3">
          {editing ? (
            <form onSubmit={handleSaveName} className="flex items-center gap-2">
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                maxLength={24}
                className="rounded-xl bg-[#0B101A] border border-[#C6F432] px-3 py-1.5 text-sm font-bold text-[#F5F7FA] focus:outline-none w-36"
              />
              <button
                type="submit"
                aria-label="ذخیره نام"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#C6F432] text-[#080B12] cursor-pointer"
              >
                <Check className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <div className="flex items-center justify-center gap-2">
              <h1 className="text-lg font-extrabold text-[#F5F7FA]">{profile.username}</h1>
              <button
                type="button"
                onClick={() => {
                  setDraftName(profile.username);
                  setEditing(true);
                }}
                aria-label="ویرایش نام"
                className="text-[#8993A4] hover:text-[#C6F432] cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <div className="text-xs text-[#8993A4] mt-0.5">
            {levelInfo.rankTitle} · سطح {levelInfo.level}
          </div>
          <div className="mt-1.5 text-xs font-bold flex items-center justify-center gap-2">
            <span style={{ color: division.color }}>{division.labelFa}</span>
            <span className="text-white/25" aria-hidden="true">·</span>
            <span dir="ltr" className="font-mono-code text-[#F5F7FA]">{profile.mmr} MMR</span>
            <span className="text-white/25" aria-hidden="true">·</span>
            <span className="text-[#C6F432]">{activeOp.codename} L{activeOpLvl.level}</span>
          </div>
          <div className="mt-2.5 flex items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/10 border border-amber-400/30 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
              <Coins className="h-3 w-3" />
              <span dir="ltr" className="font-mono-code">{(profile.coins ?? 0).toLocaleString('en-US')}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] border border-white/10 px-2.5 py-0.5 text-[11px] font-bold text-[#F5F7FA]">
              <Users className="h-3 w-3 text-[#C6F432]" />
              <span dir="ltr" className="font-mono-code">{unlockedCount}/{OPERATIVES.length}</span>
            </span>
          </div>
        </div>

        <div className="mt-4 w-full">
          <div className="flex items-center justify-between text-[11px] text-[#8993A4] mb-1">
            <span>پیشرفت سطح</span>
            <span className="font-mono-code text-[#C6F432]" dir="ltr">
              {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP
            </span>
          </div>
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full rounded-full bg-[#C6F432]" style={{ width: `${levelInfo.progressPercent}%` }} />
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 overflow-x-auto max-w-full pb-1 no-scrollbar">
          {AVATAR_LIST.map((url, idx) => (
            <button
              key={url}
              type="button"
              onClick={() => onUpdateProfile({ avatar: url })}
              aria-label={`آواتار ${idx + 1}`}
              className={`shrink-0 rounded-xl p-0.5 cursor-pointer ${
                profile.avatar === url ? 'ring-2 ring-[#C6F432]' : 'opacity-60 hover:opacity-100'
              }`}
            >
              <img src={url} alt="" referrerPolicy="no-referrer" className="h-10 w-10 rounded-[10px] object-cover" />
            </button>
          ))}
        </div>
      </section>

      {/* Stats Grid */}
      <div className="grid grid-cols-4 gap-2">
        <div className="glass-panel rounded-2xl p-3 text-center">
          <div className="text-[10px] text-[#8993A4]">برد</div>
          <div className="font-mono-code text-lg font-bold text-[#C6F432]">{profile.wins}</div>
        </div>
        <div className="glass-panel rounded-2xl p-3 text-center">
          <div className="text-[10px] text-[#8993A4]">نرخ</div>
          <div className="font-mono-code text-lg font-bold text-[#E8FF8A]">{winRate}%</div>
        </div>
        <div className="glass-panel rounded-2xl p-3 text-center">
          <div className="text-[10px] text-[#8993A4]">جاسوس</div>
          <div className="font-mono-code text-lg font-bold text-rose-400">{profile.spyWins}</div>
        </div>
        <div className="glass-panel rounded-2xl p-3 text-center">
          <div className="text-[10px] text-[#8993A4]">شهروند</div>
          <div className="font-mono-code text-lg font-bold text-[#F5F7FA]">{profile.civilianWins}</div>
        </div>
      </div>

      {/* Achievements Preview */}
      <section className="glass-panel rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#F5F7FA]">
          <Award className="h-4 w-4 text-[#C6F432]" />
          <span>نشان‌ها</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {profile.achievements.map((ach) => (
            <div
              key={ach.id}
              className={`rounded-xl p-2.5 border ${
                ach.unlocked ? 'bg-[#C6F432]/[0.08] border-[#C6F432]/30' : 'bg-[#0B101A] border-white/[0.06]'
              }`}
            >
              <div className="text-xs font-bold text-[#F5F7FA] truncate">{ach.title}</div>
              <div className={`text-[10px] mt-0.5 ${ach.unlocked ? 'text-[#C6F432]' : 'text-[#8993A4]'}`}>
                {ach.unlocked ? 'باز شده' : `${ach.progress}/${ach.target}`}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recent History */}
      <section className="glass-panel rounded-2xl p-4 space-y-2">
        <div className="text-xs font-bold text-[#F5F7FA]">بازی‌های اخیر</div>
        <div className="divide-y divide-white/[0.06]">
          {profile.history.slice(0, 4).map((item) => (
            <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-[#F5F7FA] truncate">
                  {item.word} · {item.won ? 'برد' : 'باخت'}
                </div>
                <div className="text-[10px] text-[#8993A4]">{getGameModeMeta(item.mode).titleFa}</div>
              </div>
              <span dir="ltr" className="font-mono-code text-xs font-bold text-[#C6F432] shrink-0">
                +{item.xpDelta} XP
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
