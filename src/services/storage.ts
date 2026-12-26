import type { AppSettings, UserProfile } from '../types/game';
import { INITIAL_SETTINGS, INITIAL_USER_PROFILE } from './demoData';

const PROFILE_KEY = 'limoo_spy_profile_v2';
const profileKeyFor = (accountId?: string | null) =>
  accountId && /^\d+$/.test(accountId) ? `${PROFILE_KEY}_${accountId}` : PROFILE_KEY;
const SETTINGS_KEY = 'limoo_spy_settings_v1';

export function loadUserProfile(accountId?: string | null): UserProfile {
  if (typeof window === 'undefined') return INITIAL_USER_PROFILE;
  try {
    const raw = window.localStorage.getItem(profileKeyFor(accountId));
    if (!raw) return INITIAL_USER_PROFILE;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      ...INITIAL_USER_PROFILE,
      ...parsed,
      mmr: typeof parsed.mmr === 'number' ? parsed.mmr : INITIAL_USER_PROFILE.mmr,
      coins: typeof parsed.coins === 'number' ? parsed.coins : INITIAL_USER_PROFILE.coins,
      unlockedOperativeIds: Array.isArray(parsed.unlockedOperativeIds)
        ? parsed.unlockedOperativeIds
        : INITIAL_USER_PROFILE.unlockedOperativeIds,
      selectedOperativeId: parsed.selectedOperativeId ?? INITIAL_USER_PROFILE.selectedOperativeId,
      operatives: {
        ...INITIAL_USER_PROFILE.operatives,
        ...(parsed.operatives ?? {}),
      },
      achievements: parsed.achievements ?? INITIAL_USER_PROFILE.achievements,
      history: parsed.history ?? INITIAL_USER_PROFILE.history,
      dailyMission: parsed.dailyMission ?? INITIAL_USER_PROFILE.dailyMission,
    };
  } catch {
    return INITIAL_USER_PROFILE;
  }
}

export function saveUserProfile(profile: UserProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(profileKeyFor(profile.id), JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors.
  }
}

export function loadAppSettings(): AppSettings {
  if (typeof window === 'undefined') return INITIAL_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return INITIAL_SETTINGS;
    return { ...INITIAL_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
  } catch {
    return INITIAL_SETTINGS;
  }
}

export function saveAppSettings(settings: AppSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors.
  }
}

export function resetDemoStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const keys = Object.keys(window.localStorage);
    for (const key of keys) {
      if (key === PROFILE_KEY || key.startsWith(`${PROFILE_KEY}_`)) {
        window.localStorage.removeItem(key);
      }
    }
    window.localStorage.removeItem(SETTINGS_KEY);
  } catch {
    // Ignore errors.
  }
}
