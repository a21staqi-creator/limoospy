import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Vote, ShieldCheck, SkipForward, Check } from 'lucide-react';
import type { ActiveMatch, Player } from '../../types/game';
import { AgentAvatar } from '../ui/Primitives';

interface VotingScreenProps {
  match: ActiveMatch;
  players: Player[];
  onSubmitVote: (targetPlayerId: string | 'skip') => void;
  allowSkip?: boolean;
}

export const VotingScreen: React.FC<VotingScreenProps> = ({
  match,
  players,
  onSubmitVote,
  allowSkip = true,
}) => {
  const [selectedId, setSelectedId] = useState<string | 'skip' | null>(match.userVotedTarget);
  const hasVoted = match.remoteHasVoted || match.userVotedTarget !== null;
  const votedCount = match.remoteVoteCount ?? Object.keys(match.votes).length;
  const totalCount = players.length;
  const progressPercent = totalCount > 0 ? Math.round((votedCount / totalCount) * 100) : 0;

  return (
    <div className="flex-1 flex flex-col justify-between gap-4 pb-2">
      <div className="space-y-4">
        <div className="glass-panel-accent rounded-3xl p-5 text-center">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C6F432]">
            <Vote className="h-4 w-4" />
            <span>رأی‌گیری محرمانه</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-extrabold text-[#F5F7FA]">
            جاسوس کیه؟
          </h1>
          <p className="mt-1 text-xs text-[#8993A4]">
            رأی‌ها تا پایان شمارش مخفی می‌مانند
          </p>

          <div className="mt-4">
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="text-[#8993A4]">پیشرفت</span>
              <span className="font-mono-code text-[#C6F432]" dir="ltr">
                {votedCount} / {totalCount}
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#C6F432] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {players.map((player) => {
            const isSelected = selectedId === player.id;
            return (
              <motion.button
                key={player.id}
                type="button"
                whileTap={{ scale: 0.96 }}
                disabled={hasVoted || player.isCurrentUser}
                onClick={() => setSelectedId(player.id)}
                className={`rounded-2xl p-3 flex flex-col items-center text-center gap-2 border transition-all ${
                  player.isCurrentUser
                    ? 'bg-white/[0.02] border-white/[0.06] opacity-45 cursor-not-allowed'
                    : isSelected
                      ? 'bg-[#C6F432]/15 border-[#C6F432] cursor-pointer'
                      : 'glass-panel hover:border-[#C6F432]/40 cursor-pointer'
                }`}
              >
                <div className="relative">
                  <AgentAvatar src={player.avatar} name={player.name} size="md" highlight={isSelected} />
                  {isSelected && (
                    <span className="absolute -top-1 -left-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#C6F432] text-[#080B12]">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <div className="text-xs font-bold text-[#F5F7FA] truncate max-w-full">
                  {player.isCurrentUser ? 'شما' : player.name}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2.5">
        <button
          type="button"
          disabled={!selectedId || hasVoted}
          onClick={() => selectedId && onSubmitVote(selectedId)}
          className={`w-full inline-flex items-center justify-center gap-2 rounded-2xl py-4 text-base font-extrabold transition-all ${
            selectedId && !hasVoted
              ? 'bg-[#C6F432] text-[#080B12] hover:bg-[#E8FF8A] cursor-pointer shadow-lg shadow-[#C6F432]/20'
              : 'bg-white/8 text-[#8993A4] cursor-not-allowed'
          }`}
        >
          <ShieldCheck className="h-5 w-5" />
          <span>ثبت رأی نهایی</span>
        </button>

        {allowSkip && <button
          type="button"
          disabled={hasVoted}
          onClick={() => onSubmitVote('skip')}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.05] py-3 text-xs font-semibold text-[#8993A4] hover:text-[#F5F7FA] cursor-pointer"
        >
          <SkipForward className="h-4 w-4" />
          <span>ممتنع (رد کردن)</span>
        </button>}
      </div>
    </div>
  );
};
