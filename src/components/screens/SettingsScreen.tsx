import React, { useState } from 'react';
import { Volume2, Globe, Shield, RotateCcw, Smartphone } from 'lucide-react';
import type { AppSettings, TelegramContextInfo, UserProfile } from '../../types/game';
import { ConfirmModal, PageHeader, TacticalSwitch } from '../ui/Primitives';
import { getBackendConfig } from '../../services/api';

interface SettingsScreenProps {
  settings: AppSettings;
  profile: UserProfile;
  telegramInfo: TelegramContextInfo;
  onBack: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetDemoData: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  profile,
  telegramInfo,
  onBack,
  onUpdateSettings,
  onResetDemoData,
}) => {
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const backendConfig = getBackendConfig();

  return (
    <div className="pb-6 space-y-4">
      <PageHeader
        title="تنظیمات"
        onBack={onBack}
      />

      {/* Audio & Alerts */}
      <section className="glass-panel rounded-3xl p-6">
        <div className="flex items-center gap-2 text-sm font-bold text-[#F5F7FA] mb-2">
          <Volume2 className="h-4 w-4 text-[#C6F432]" />
          <span>صدا و بازخورد</span>
        </div>
        <TacticalSwitch
          id="setting-sound"
          checked={settings.soundEffects}
          onChange={(v) => onUpdateSettings({ soundEffects: v })}
          label="جلوه‌های صوتی بازی"
          description="پخش افکت‌های تاکتیکی هنگام نمایش نقش، رأی‌گیری و پیروزی."
        />
        <TacticalSwitch
          id="setting-music"
          checked={settings.ambientMusic}
          onChange={(v) => onUpdateSettings({ ambientMusic: v })}
          label="موسیقی پس‌زمینه"
          description="فضاسازی صوتی آرام در لابی و اتاق عملیات."
        />
        <TacticalSwitch
          id="setting-notifications"
          checked={settings.notifications}
          onChange={(v) => onUpdateSettings({ notifications: v })}
          label="اعلان‌های بازی و دعوت‌ها"
          description="نمایش پیام‌های فوری برای شروع نوبت و دعوت دوستان."
        />
      </section>

      {/* Language & Privacy */}
      <section className="glass-panel rounded-3xl p-6 space-y-5">
        <div className="flex items-center gap-2 text-sm font-bold text-[#F5F7FA]">
          <Globe className="h-4 w-4 text-[#C6F432]" />
          <span>زبان نمایش</span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 p-1 rounded-xl bg-[#0B101A] border border-white/[0.08]">
          <button
            type="button"
            onClick={() => onUpdateSettings({ language: 'fa' })}
            className={`rounded-lg py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
              settings.language === 'fa' ? 'bg-[#C6F432] text-[#080B12]' : 'text-[#8993A4] hover:text-[#F5F7FA]'
            }`}
          >
            فارسی خالص
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ language: 'bilingual' })}
            className={`rounded-lg py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
              settings.language === 'bilingual' ? 'bg-[#C6F432] text-[#080B12]' : 'text-[#8993A4] hover:text-[#F5F7FA]'
            }`}
          >
            فارسی + عناوین برند
          </button>
        </div>

        <div className="pt-2 border-t border-white/[0.06]">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F5F7FA] mb-1">
            <Shield className="h-4 w-4 text-[#C6F432]" />
            <span>حریم خصوصی</span>
          </div>
          <TacticalSwitch
            id="setting-anon"
            checked={settings.anonymousByDefault}
            onChange={(v) => onUpdateSettings({ anonymousByDefault: v })}
            label="ورود ناشناس پیش‌فرض"
            description="در رقابت‌های عمومی به جای نام پروفایل از اسم رمز موقت استفاده شود."
          />
          <TacticalSwitch
            id="setting-online"
            checked={settings.showOnlineStatus}
            onChange={(v) => onUpdateSettings({ showOnlineStatus: v })}
            label="نمایش وضعیت حضور"
            description="اجازه نمایش آنلاین بودن شما در لیست دعوت دوستان."
          />
        </div>
      </section>

      {/* Account & Telegram Mini App Info */}
      <section className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[#F5F7FA]">
          <Smartphone className="h-4 w-4 text-[#C6F432]" />
          <span>اطلاعات حساب و پلتفرم</span>
        </div>

        <div className="rounded-2xl bg-[#0B101A] border border-white/[0.08] p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[#8993A4]">نام مأمور</span>
            <span className="text-[#F5F7FA] font-semibold">{profile.username}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#8993A4]">محیط اجرا</span>
            <span className="text-[#F5F7FA] font-medium">
              {telegramInfo.isTelegram ? `Telegram Mini App (${telegramInfo.platform})` : 'مرورگر وب (حالت مستقل)'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#8993A4] shrink-0">سرویس پشتیبان</span>
            <span className={backendConfig.mode === 'cloudflare' ? 'text-[#C6F432] text-left' : 'text-[#E8FF8A] text-left'}>
              {backendConfig.mode === 'cloudflare'
                ? 'متصل به Cloudflare (Workers + D1 + Calls)'
                : 'حالت آزمایشی محلی (آماده اتصال به Cloudflare)'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#8993A4] shrink-0">موتور صوتی</span>
            <span className="text-[#F5F7FA] font-medium text-left">
              {backendConfig.mode === 'cloudflare' && backendConfig.voiceEnabled
                ? 'Cloudflare Calls WebRTC'
                : 'شبیه‌ساز هوشمند + میکروفون واقعی'}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <div className="text-xs text-[#8993A4]">
            بازنشانی آمار و تاریخچه ذخیره‌شده در حالت آزمایشی
          </div>
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/12 border border-rose-500/30 px-4 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>بازنشانی داده‌ها</span>
          </button>
        </div>
      </section>

      <div className="text-center text-xs text-[#8993A4] pt-2">
        <span className="font-brand tracking-[0.18em]" dir="ltr">LIMOO SPY · LIMOO VPN</span>
        <span className="mx-2">·</span>
        <span className="font-brand tracking-[0.18em]" dir="ltr">CONNECT • BUILD • BEYOND</span>
      </div>

      <ConfirmModal
        open={confirmResetOpen}
        title="بازنشانی داده‌های آزمایشی"
        description="آیا مطمئن هستید که می‌خواهید امتیاز، تاریخچه بازی‌ها و تنظیمات ذخیره شده محلی را به حالت اولیه برگردانید؟"
        confirmLabel="بله، بازنشانی شود"
        danger
        onConfirm={() => {
          setConfirmResetOpen(false);
          onResetDemoData();
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
};
