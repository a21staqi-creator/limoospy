import React, { useState } from 'react';
import { Lock, Globe, Plus, AlertCircle } from 'lucide-react';
import type { GameModeId, RoomSettings, WordCategoryId } from '../../types/game';
import { clampSpyCount, validateRoomSettings } from '../../game/rules';
import { GAME_MODES, WORD_CATEGORIES } from '../../game/wordBank';
import { PageHeader, TacticalSwitch } from '../ui/Primitives';

interface CreateRoomScreenProps {
  initialMode?: GameModeId;
  onBack: () => void;
  onCreate: (settings: RoomSettings) => void;
}

export const CreateRoomScreen: React.FC<CreateRoomScreenProps> = ({
  initialMode = 'classic',
  onBack,
  onCreate,
}) => {
  const [name, setName] = useState('اتاق دوستان');
  const [isPrivate, setIsPrivate] = useState(true);
  const [mode, setMode] = useState<GameModeId>(initialMode);
  const [maxPlayers, setMaxPlayers] = useState(6);
  const [category, setCategory] = useState<WordCategoryId>('locations');
  const [durationMinutes, setDurationMinutes] = useState(5);
  const [spyCount, setSpyCount] = useState(1);
  const [includeInspector, setIncludeInspector] = useState(true);
  const [anonymousNames, setAnonymousNames] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maxSpiesAllowed = clampSpyCount(maxPlayers, 3);

  const handlePlayerCountChange = (nextCount: number) => {
    setMaxPlayers(nextCount);
    setSpyCount((prev) => clampSpyCount(nextCount, prev));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const settings: RoomSettings = {
      name: name.trim(),
      isPrivate,
      maxPlayers,
      mode,
      category,
      durationMinutes,
      spyCount: clampSpyCount(maxPlayers, spyCount),
      includeInspector,
      anonymousNames,
    };
    const validationError = validateRoomSettings(settings);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    onCreate(settings);
  };

  return (
    <div className="flex flex-col pb-6">
      <PageHeader title="ساخت اتاق" onBack={onBack} />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="glass-panel rounded-2xl p-4 space-y-4">
          <div>
            <label htmlFor="room-name" className="block text-xs font-semibold text-[#8993A4] mb-1.5">
              نام اتاق
            </label>
            <input
              id="room-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="مثلاً: جمع بچه‌ها"
              maxLength={36}
              className="w-full rounded-xl bg-[#0B101A] border border-white/12 px-3.5 py-2.5 text-sm text-[#F5F7FA] focus:border-[#C6F432] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0B101A] rounded-xl border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setIsPrivate(true)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
                isPrivate ? 'bg-[#C6F432] text-[#080B12]' : 'text-[#8993A4]'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>خصوصی</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPrivate(false)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
                !isPrivate ? 'bg-[#C6F432] text-[#080B12]' : 'text-[#8993A4]'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>عمومی</span>
            </button>
          </div>

          <div>
            <label htmlFor="room-mode" className="block text-xs font-semibold text-[#8993A4] mb-1.5">
              حالت بازی
            </label>
            <select
              id="room-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as GameModeId)}
              className="w-full rounded-xl bg-[#0B101A] border border-white/12 px-3.5 py-2.5 text-sm text-[#F5F7FA] focus:border-[#C6F432] focus:outline-none"
            >
              {GAME_MODES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.titleFa}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#8993A4] mb-1.5">موضوع کلمه</span>
            <div className="grid grid-cols-2 gap-2">
              {WORD_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`rounded-xl px-2.5 py-2 text-xs font-semibold border transition-colors cursor-pointer ${
                    category === cat.id
                      ? 'bg-[#C6F432]/15 border-[#C6F432] text-[#E8FF8A]'
                      : 'bg-[#0B101A] border-white/[0.08] text-[#8993A4]'
                  }`}
                >
                  {cat.labelFa}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCategory('random')}
                className={`rounded-xl px-2.5 py-2 text-xs font-semibold border transition-colors cursor-pointer ${
                  category === 'random'
                    ? 'bg-[#C6F432]/15 border-[#C6F432] text-[#E8FF8A]'
                    : 'bg-[#0B101A] border-white/[0.08] text-[#8993A4]'
                }`}
              >
                تصادفی
              </button>
            </div>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4 space-y-4">
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="max-players" className="font-semibold text-[#F5F7FA]">
                بازیکنان
              </label>
              <span className="font-mono-code font-bold text-[#C6F432]">{maxPlayers} نفر</span>
            </div>
            <input
              id="max-players"
              type="range"
              min={3}
              max={10}
              value={maxPlayers}
              onChange={(e) => handlePlayerCountChange(Number(e.target.value))}
              className="w-full accent-[#C6F432] cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="duration-min" className="font-semibold text-[#F5F7FA]">
                زمان بازی
              </label>
              <span className="font-mono-code font-bold text-[#C6F432]">{durationMinutes} دقیقه</span>
            </div>
            <input
              id="duration-min"
              type="range"
              min={3}
              max={10}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="w-full accent-[#C6F432] cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-[#F5F7FA]">تعداد جاسوس</span>
              <span className="text-[11px] text-[#8993A4]">حداکثر {maxSpiesAllowed}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map((count) => {
                const disabled = count > maxSpiesAllowed;
                return (
                  <button
                    key={count}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSpyCount(count)}
                    className={`rounded-xl py-2 text-sm font-mono-code font-bold border transition-colors ${
                      disabled
                        ? 'bg-[#0B101A] border-white/5 text-[#8993A4]/35 cursor-not-allowed'
                        : spyCount === count
                          ? 'bg-[#C6F432] border-[#C6F432] text-[#080B12] cursor-pointer'
                          : 'bg-[#0B101A] border-white/10 text-[#F5F7FA] cursor-pointer'
                    }`}
                  >
                    {count}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-1">
            <TacticalSwitch
              id="include-inspector"
              checked={includeInspector}
              onChange={setIncludeInspector}
              label="بازرس ویژه"
              description="سرنخ اضافه برای یک شهروند"
            />
            <TacticalSwitch
              id="anonymous-names"
              checked={anonymousNames}
              onChange={setAnonymousNames}
              label="اسم رمز ناشناس"
              description="مخفی کردن نام واقعی در اتاق"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#C6F432] py-4 px-5 text-base font-extrabold text-[#080B12] hover:bg-[#E8FF8A] active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-[#C6F432]/15"
        >
          <Plus className="h-5 w-5" />
          <span>ساخت اتاق و ورود</span>
        </button>
      </form>
    </div>
  );
};
