import React, { useState } from 'react';
import { Trophy } from 'lucide-react';
import type { LeaderboardEntry, LeaderboardPeriod, UserProfile } from '../../types/game';
import { calculateLevelFromXp } from '../../game/rules';
import { DEMO_LEADERBOARD } from '../../services/demoData';
import { AgentAvatar } from '../ui/Primitives';

interface LeaderboardScreenProps {
  profile: UserProfile;
}

const PERIOD_TABS: { id: LeaderboardPeriod; label: string }[] = [
  { id: 'daily', label: 'روزانه' },
  { id: 'weekly', label: 'هفتگی' },
  { id: 'monthly', label: 'ماهانه' },
  { id: 'all_time', label: 'کل' },
];

export const LeaderboardScreen: React.FC<LeaderboardScreenProps> = ({ profile }) => {
  const [period, setPeriod] = useState<LeaderboardPeriod>('daily');
  const entries: LeaderboardEntry[] = DEMO_LEADERBOARD[period];
  const levelInfo = calculateLevelFromXp(profile.xp);

  const myPoints =
    period === 'daily' ? 420 : period === 'weekly' ? 1680 : period === 'monthly' ? 5490 : profile.xp + 12400;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-[#C6F432]" />
          <h1 className="text-lg font-extrabold text-[#F5F7FA]">برترین‌ها</h1>
        </div>
        <span className="text-[11px] text-[#8993A4]">حالت آزمایشی</span>
      </div>

      <div
        role="tablist"
        aria-label="بازه زمانی رده‌بندی"
        className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#101622] border border-white/[0.08]"
      >
        {PERIOD_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={period === tab.id}
            onClick={() => setPeriod(tab.id)}
            className={`rounded-xl py-2 text-xs font-bold transition-colors cursor-pointer ${
              period === tab.id ? 'bg-[#C6F432] text-[#080B12]' : 'text-[#8993A4]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="glass-panel rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
        {entries.map((entry, idx) => (
          <div key={entry.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-5 text-center font-mono-code text-sm font-bold ${
                  idx === 0 ? 'text-[#C6F432]' : idx === 1 ? 'text-slate-300' : idx === 2 ? 'text-amber-400' : 'text-[#8993A4]'
                }`}
              >
                {idx + 1}
              </span>
              <AgentAvatar src={entry.avatar} name={entry.username} size="sm" highlight={idx === 0} />
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#F5F7FA] truncate">{entry.username}</div>
                <div className="text-[11px] text-[#8993A4]">{entry.wins} برد · {entry.winRate}%</div>
              </div>
            </div>
            <div className="font-mono-code text-sm font-bold text-[#C6F432] shrink-0">
              {entry.points.toLocaleString('fa-IR')}
            </div>
          </div>
        ))}

        {/* User rank row */}
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 bg-[#C6F432]/[0.09] border-t border-[#C6F432]/25">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-5 text-center font-mono-code text-xs font-bold text-[#C6F432]">12</span>
            <AgentAvatar src={profile.avatar} name={profile.username} size="sm" highlight />
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#F5F7FA] truncate">شما ({profile.username})</div>
              <div className="text-[11px] text-[#E8FF8A]">سطح {levelInfo.level}</div>
            </div>
          </div>
          <div className="font-mono-code text-sm font-bold text-[#C6F432] shrink-0">
            {myPoints.toLocaleString('fa-IR')}
          </div>
        </div>
      </div>
    </div>
  );
};
