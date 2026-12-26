import React from 'react';
import { Gamepad2, Shield, Trophy, User, Volume2, VolumeX, Settings, Coins } from 'lucide-react';
import type { ScreenId, UserProfile } from '../../types/game';
import { calculateLevelFromXp } from '../../game/rules';
import { LimooSignatureFooter } from '../brand/LimooSignatureFooter';

interface AppShellProps {
  activeScreen: ScreenId;
  profile: UserProfile;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onNavigate: (screen: ScreenId) => void;
  children: React.ReactNode;
}

const HUB_TABS: { id: ScreenId; label: string; Icon: React.ElementType }[] = [
  { id: 'home', label: 'بازی', Icon: Gamepad2 },
  { id: 'operatives', label: 'مأموران', Icon: Shield },
  { id: 'leaderboard', label: 'برترین‌ها', Icon: Trophy },
  { id: 'profile', label: 'پروفایل', Icon: User },
];

const FULLSCREEN_SCREENS = new Set<ScreenId>([
  'splash',
  'modes',
  'create_room',
  'join_room',
  'matchmaking',
  'lobby',
  'role_reveal',
  'gameplay',
  'voting',
  'results',
  'settings',
]);

export const AppShell: React.FC<AppShellProps> = ({
  activeScreen,
  profile,
  soundEnabled,
  onToggleSound,
  onNavigate,
  children,
}) => {
  const showHubChrome = !FULLSCREEN_SCREENS.has(activeScreen);
  const isSplash = activeScreen === 'splash';
  const isGameplay = activeScreen === 'gameplay';
  const levelInfo = calculateLevelFromXp(profile.xp);

  return (
    <div className="min-h-dvh w-full bg-[#05070C] flex items-stretch justify-center overflow-x-hidden">
      {/* Ambient subtle desktop framing glow so the Mini App feels flagship on large screens */}
      <div
        className="hidden sm:block fixed inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_18%,rgba(198,244,50,0.08),transparent_52%)]"
        aria-hidden="true"
      />

      {/* Telegram Mini App viewport container */}
      <div
        className={`relative z-10 w-full flex flex-col bg-[#080B12] bg-dossier-grid text-[#F5F7FA] sm:max-w-[440px] sm:min-h-dvh sm:border-x sm:border-white/[0.07] sm:shadow-[0_0_80px_rgba(0,0,0,0.75)] ${
          isGameplay ? 'h-dvh max-h-dvh overflow-hidden' : 'min-h-dvh'
        }`}
      >
        {/* Minimal Game Top Bar (Only on hub screens — zero website navbar!) */}
        {showHubChrome && (
          <header
            className="shrink-0 flex items-center justify-between px-4 pt-4 pb-2"
            style={{ paddingTop: 'max(1rem, var(--tg-safe-top))' }}
          >
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="flex items-center gap-2.5 rounded-2xl bg-[#101622] border border-white/[0.07] pl-3.5 pr-1.5 py-1.5 hover:border-[#C6F432]/35 transition-colors cursor-pointer"
              aria-label="پروفایل مأمور"
            >
              <img
                src={profile.avatar}
                alt={profile.username}
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-xl object-cover ring-1 ring-[#C6F432]/50"
              />
              <div className="text-right leading-tight">
                <div className="text-xs font-bold text-[#F5F7FA] max-w-[110px] truncate">
                  {profile.username}
                </div>
                <div className="text-[10px] font-mono-code text-[#C6F432]" dir="ltr">
                  LVL {levelInfo.level}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onNavigate('operatives')}
                aria-label="سکه لیمو"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#101622] border border-white/[0.07] px-2.5 text-xs font-extrabold text-amber-300 hover:border-amber-400/40 transition-colors cursor-pointer"
              >
                <Coins className="h-3.5 w-3.5 shrink-0" />
                <span dir="ltr" className="font-mono-code tabular-nums">
                  {profile.coins ?? 0}
                </span>
              </button>
              <button
                type="button"
                onClick={onToggleSound}
                aria-label={soundEnabled ? 'قطع صدا' : 'روشن کردن صدا'}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#101622] border border-white/[0.07] text-[#F5F7FA] hover:text-[#C6F432] transition-colors cursor-pointer"
              >
                {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-[#8993A4]" />}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                aria-label="تنظیمات"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#101622] border border-white/[0.07] text-[#F5F7FA] hover:text-[#C6F432] transition-colors cursor-pointer"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </header>
        )}

        {/* Active Game Screen */}
        <main
          className={`flex-1 flex flex-col min-h-0 ${
            isSplash || isGameplay
              ? 'p-0'
              : showHubChrome
                ? 'px-4 pt-2 pb-[112px]'
                : 'px-4 pt-4 pb-2'
          }`}
        >
          {children}
        </main>

        {/* Global Limoo Signature Footer for fullscreen screens (except Splash & Gameplay which embed it cleanly) */}
        {!showHubChrome && !isSplash && !isGameplay && (
          <div className="shrink-0 px-4 pb-2" style={{ paddingBottom: 'max(0.5rem, var(--tg-safe-bottom))' }}>
            <LimooSignatureFooter compact />
          </div>
        )}

        {/* Minimal Floating 3-Tab Game Dock + Signature Footer (only on main hub tabs) */}
        {showHubChrome && (
          <nav
            aria-label="منوی بازی"
            className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full sm:max-w-[440px] z-40 px-4 pt-2 bg-gradient-to-t from-[#080B12] via-[#080B12]/95 to-transparent pointer-events-none"
            style={{ paddingBottom: 'max(0.5rem, var(--tg-safe-bottom))' }}
          >
            <div className="pointer-events-auto grid grid-cols-4 gap-1 rounded-2xl bg-[#101622]/95 backdrop-blur-md border border-white/[0.08] p-1.5 shadow-2xl shadow-black/60">
              {HUB_TABS.map(({ id, label, Icon }) => {
                const active = activeScreen === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onNavigate(id)}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 px-1 text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#C6F432] text-[#080B12]'
                        : 'text-[#8993A4] hover:text-[#F5F7FA]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
            <LimooSignatureFooter compact className="pt-2 pb-0.5" />
          </nav>
        )}
      </div>
    </div>
  );
};
