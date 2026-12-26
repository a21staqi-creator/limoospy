import type { TelegramContextInfo } from '../types/game';

interface TelegramWebAppLike {
  ready?: () => void;
  expand?: () => void;
  platform?: string;
  colorScheme?: 'dark' | 'light';
  initData?: string;
  initDataUnsafe?: {
    start_param?: string;
    user?: {
      id: number;
      first_name: string;
      last_name?: string;
      username?: string;
    };
  };
  contentSafeAreaInset?: { top?: number; bottom?: number };
  safeAreaInset?: { top?: number; bottom?: number };
  openTelegramLink?: (url: string) => void;
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppLike;
    };
  }
}

export function getTelegramContext(): TelegramContextInfo {
  if (typeof window === 'undefined') {
    return {
      isTelegram: false,
      telegramUserId: null,
      platform: 'web',
      colorScheme: 'dark',
      safeTop: 0,
      safeBottom: 0,
      userDisplayName: null,
      startParam: null,
    };
  }

  const tg = window.Telegram?.WebApp;
  if (!tg) {
    return {
      isTelegram: false,
      telegramUserId: null,
      platform: 'web',
      colorScheme: 'dark',
      safeTop: 0,
      safeBottom: 0,
      userDisplayName: null,
      startParam: null,
    };
  }

  try {
    tg.ready?.();
    tg.expand?.();
  } catch {
    // Gracefully ignore when Telegram bridge isn't interactive.
  }

  const user = tg.initDataUnsafe?.user;
  const fullName = user ? [user.first_name, user.last_name].filter(Boolean).join(' ') : null;

  return {
    isTelegram: Boolean(tg.initData?.trim() && user?.id),
    telegramUserId: user?.id ? String(user.id) : null,
    platform: tg.platform ?? 'telegram',
    colorScheme: tg.colorScheme === 'light' ? 'light' : 'dark',
    safeTop: tg.contentSafeAreaInset?.top ?? tg.safeAreaInset?.top ?? 0,
    safeBottom: tg.contentSafeAreaInset?.bottom ?? tg.safeAreaInset?.bottom ?? 0,
    userDisplayName: fullName || user?.username || null,
    startParam: tg.initDataUnsafe?.start_param ?? null,
  };
}

export function triggerHaptic(type: 'light' | 'medium' | 'heavy' | 'success' | 'error'): void {
  if (typeof window === 'undefined') return;
  const haptic = window.Telegram?.WebApp?.HapticFeedback;
  if (!haptic) return;
  try {
    if (type === 'success' || type === 'error') {
      haptic.notificationOccurred?.(type);
    } else {
      haptic.impactOccurred?.(type);
    }
  } catch {
    // Ignore unsupported haptic calls.
  }
}

export function isSafeTelegramGroupUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'tg:') return trimmed;
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 't.me' || parsed.hostname === 'telegram.me')
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function openTelegramUrl(rawUrl: string): boolean {
  const safe = isSafeTelegramGroupUrl(rawUrl);
  if (!safe || typeof window === 'undefined') return false;
  const tg = window.Telegram?.WebApp;
  if (tg?.openTelegramLink) {
    try {
      tg.openTelegramLink(safe);
      return true;
    } catch {
      // fall through to anchor click
    }
  }
  const a = document.createElement('a');
  a.href = safe;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
}

export function buildRoomInviteLink(roomCode: string): string {
  const cleanCode = roomCode.toUpperCase();
  if (typeof window === 'undefined') {
    return `https://limoo-spy.app/?room=${cleanCode}`;
  }
  const url = new URL(window.location.href);
  url.search = `?room=${cleanCode}`;
  url.hash = '';
  return url.toString();
}

export function getTelegramInitData(): string | null {
  if (typeof window === 'undefined') return null;
  const value = window.Telegram?.WebApp?.initData?.trim();
  return value || null;
}

export async function registerTelegramGameAccount(
  displayName: string,
  apiBaseUrl = 'https://limoo-spy-api.limoo-spy.workers.dev',
): Promise<{ ok: boolean; account: { telegram_id: string; display_name: string; xp: number; games_played: number; games_won: number } }> {
  const initData = getTelegramInitData();
  if (!initData) throw new Error('ورود امن فقط از داخل مینی‌اپ تلگرام امکان‌پذیر است.');
  const response = await fetch(`${apiBaseUrl.replace(/\/$/, '')}/api/auth/telegram`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Telegram-Init-Data': initData,
    },
    body: JSON.stringify({ displayName }),
  });
  const result = await response.json() as {
    ok?: boolean;
    account?: { telegram_id: string; display_name: string; xp: number; games_played: number; games_won: number };
    error?: string;
  };
  if (!response.ok || !result.ok || !result.account) {
    throw new Error(result.error || 'ثبت حساب بازی انجام نشد.');
  }
  return { ok: true, account: result.account };
}
