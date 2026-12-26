import React, { useState } from 'react';
import { Trophy } from 'lucide-react';
import type { UserProfile } from '../../types/game';
import { calculateLevelFromXp } from '../../game/rules';
import { AgentAvatar } from '../ui/Primitives';

interface LeaderboardScreenProps {
  profile: UserProfile;
}

export const LeaderboardScreen: React.FC<LeaderboardScreenProps> = ({ profile }) => {
  const levelInfo = calculateLevelFromXp(profile.xp);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-[#C6F432]" />
          <h1 className="text-lg font-extrabold text-[#F5F7FA]">برترین‌ها</h1>
        </div>
        <span className="text-[11px] text-[#8993A4]">رتبه‌بندی واقعی</span>
      </div>

      <div className="glass-panel rounded-2xl p-6 text-center">
        <Trophy className="h-9 w-9 text-[#C6F432] mx-auto mb-3" />
        <div className="text-sm font-bold text-[#F5F7FA]">رده‌بندی عمومی هنوز فعال نشده</div>
        <p className="text-xs text-[#8993A4] mt-2 leading-6">
          این بخش تا زمان اتصال جدول امتیازات به حساب‌های واقعی خالی می‌ماند؛ هیچ بازیکن یا امتیاز ساختگی نمایش داده نمی‌شود.
        </p>
        <div className="mt-4 text-xs text-[#E8FF8A]">سطح فعلی شما: {levelInfo.level}</div>
      </div>
    </div>
  );
};
