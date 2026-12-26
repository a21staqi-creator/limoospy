import type { ActiveMatch, Player } from '../../types/game';
import type { AbilityExecutionResult, AbilityId } from './types';
import { getOperativeById } from './operatives';

export interface AbilityHandlerInput {
  match: ActiveMatch;
  players: Player[];
  actorId: string;
  operativeLevel: number;
  rng?: () => number;
}

export type AbilityHandler = (input: AbilityHandlerInput) => AbilityExecutionResult;

function pickRandom<T>(items: T[], rng: () => number): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(rng() * items.length)];
}

/**
 * Pluggable Ability Registry (8 unique tactical abilities).
 * Ability strength scales directly with the operative's mastery level!
 */
export const ABILITY_HANDLERS: Record<AbilityId, AbilityHandler> = {
  word_echo: ({ match, operativeLevel, rng = Math.random }) => {
    const word = match._demoSecret?.word ?? match.myAssignment.secretWord ?? '';
    const isSpy = match.myAssignment.role === 'spy';
    if (!word) {
      return {
        success: true,
        abilityId: 'word_echo',
        title: 'ردیاب رمز',
        intelText: `موضوع عملیات «${match.categoryLabel}» تأیید شد.`,
      };
    }

    const letters = word.replace(/\s+/g, '');
    const firstChar = word.trim().charAt(0);
    const lastChar = letters.charAt(letters.length - 1);
    const highTier = operativeLevel >= 5;

    if (isSpy) {
      const hintIdx = Math.min(letters.length - 1, Math.max(1, Math.floor(rng() * letters.length)));
      const secondChar = letters.charAt(hintIdx);
      return {
        success: true,
        abilityId: 'word_echo',
        title: 'ردیاب رمز (نفوذ)',
        intelText: highTier
          ? `شنود نخبه: شروع «${firstChar}»، پایان «${lastChar}»، حرف میانی «${secondChar}» (${letters.length} حرف).`
          : `شنود موفق! کلمه شامل «${firstChar}» و «${secondChar}» است (${letters.length} حرف).`,
      };
    }

    return {
      success: true,
      abilityId: 'word_echo',
      title: 'ردیاب رمز',
      intelText: highTier
        ? `تأیید نخبه: موضوع «${match.categoryLabel}»، شروع «${firstChar}» و پایان «${lastChar}» (${letters.length} حرف).`
        : `تأیید سیگنال: کلمه «${match.categoryLabel}» با «${firstChar}» شروع می‌شود (${letters.length} حرف).`,
    };
  },

  pulse_scan: ({ match, players, actorId, rng = Math.random }) => {
    const spyIds = match._demoSecret?.spyIds ?? [];
    const others = players.filter((p) => p.id !== actorId);
    const isSpy = match.myAssignment.role === 'spy';

    if (isSpy) {
      const safe = pickRandom(others.filter((p) => !spyIds.includes(p.id)), rng);
      return {
        success: true,
        abilityId: 'pulse_scan',
        title: 'اسکن نبض (استتار)',
        safePlayerId: safe?.id,
        intelText: safe
          ? `نبض «${safe.name}» آرام است؛ گزینه مناسبی برای همراهی و منحرف‌کردن رأی!`
          : 'اسکن تکمیل شد؛ فضای اتاق را رصد کن.',
      };
    }

    const realSpy = pickRandom(others.filter((p) => spyIds.includes(p.id)), rng);
    const innocent = pickRandom(others.filter((p) => !spyIds.includes(p.id)), rng);
    if (realSpy && innocent) {
      const pair = rng() > 0.5 ? [realSpy, innocent] : [innocent, realSpy];
      return {
        success: true,
        abilityId: 'pulse_scan',
        title: 'اسکن نبض',
        flaggedPlayerId: realSpy.id,
        intelText: `نوسان مشکوک بین «${pair[0].name}» و «${pair[1].name}» ثبت شد — یکی از این دو احتمالاً جاسوس است!`,
      };
    }

    return {
      success: true,
      abilityId: 'pulse_scan',
      title: 'اسکن نبض',
      intelText: 'اسکن تکمیل شد؛ به پاسخ‌های کوتاه‌تر دقت کنید.',
    };
  },

  loss_shield: ({ operativeLevel }) => {
    const shieldPercent = Math.min(60, 34 + operativeLevel * 3);
    return {
      success: true,
      abilityId: 'loss_shield',
      title: 'سپر دیپلماتیک',
      lossShieldPercent: shieldPercent,
      intelText: `مصونیت فعال شد: در صورت شکست در این دست، ${shieldPercent}% از افت MMR و XP خنثی می‌شود.`,
    };
  },

  phantom_clock: ({ match, operativeLevel }) => {
    const isSpy = match.myAssignment.role === 'spy';
    const levelBonus = Math.min(25, Math.max(0, operativeLevel - 1) * 4);
    const timeBonus = (isSpy ? 35 : 45) + levelBonus;
    const shieldPercent = isSpy ? 25 : 15;
    return {
      success: true,
      abilityId: 'phantom_clock',
      title: 'زمان‌بند سایه',
      timeBonusSeconds: timeBonus,
      lossShieldPercent: shieldPercent,
      intelText: isSpy
        ? `${timeBonus} ثانیه به تایمر اضافه شد + سپر امن ${shieldPercent}% برای حدس جسورانه کلمه.`
        : `${timeBonus} ثانیه زمان بازجویی بیشتر به اتاق اضافه شد؛ آرام و دقیق رأی بدهید!`,
    };
  },

  vote_insight: ({ match, players, actorId, rng = Math.random }) => {
    const spyIds = match._demoSecret?.spyIds ?? [];
    const safePool = players.filter((p) => p.id !== actorId && !spyIds.includes(p.id));
    const safePlayer = pickRandom(safePool, rng);

    if (!safePlayer) {
      return {
        success: true,
        abilityId: 'vote_insight',
        title: 'نفوذ در فایل',
        intelText: 'داده امنی در دسترس نیست؛ مراقب رأی‌گیری باشید.',
      };
    }

    return {
      success: true,
      abilityId: 'vote_insight',
      title: 'نفوذ در فایل',
      safePlayerId: safePlayer.id,
      intelText: `پرونده بررسی شد: «${safePlayer.name}» قطعاً جاسوس نیست (تأیید‌شده).`,
    };
  },

  double_cross: ({ match, players, actorId, operativeLevel, rng = Math.random }) => {
    const spyIds = match._demoSecret?.spyIds ?? [];
    const safePool = players.filter((p) => p.id !== actorId && !spyIds.includes(p.id));
    const safePlayer = pickRandom(safePool, rng);
    const shieldPercent = Math.min(60, 40 + operativeLevel * 2);

    return {
      success: true,
      abilityId: 'double_cross',
      title: 'کد لیمو',
      safePlayerId: safePlayer?.id,
      lossShieldPercent: shieldPercent,
      intelText: safePlayer
        ? `کد لیمو فعال شد: «${safePlayer.name}» تأیید امن شد + سپر ${shieldPercent}% در برابر باخت فعال است.`
        : `کد لیمو فعال شد: سپر ${shieldPercent}% در برابر باخت فعال است.`,
    };
  },

  spy_radar: ({ match, players, actorId, operativeLevel, rng = Math.random }) => {
    const spyIds = match._demoSecret?.spyIds ?? [];
    const isSpy = match.myAssignment.role === 'spy';
    const others = players.filter((p) => p.id !== actorId);
    const bonusSec = operativeLevel >= 5 ? 30 : 20;

    if (isSpy) {
      const safe = pickRandom(others.filter((p) => !spyIds.includes(p.id)), rng);
      return {
        success: true,
        abilityId: 'spy_radar',
        title: 'رادار سایه (استتار)',
        timeBonusSeconds: bonusSec,
        safePlayerId: safe?.id,
        intelText: safe
          ? `+${bonusSec} ثانیه مهلت اضافه + «${safe.name}» کم‌ترین احتمال اتهام را دارد.`
          : `+${bonusSec} ثانیه مهلت اضافه برای حدس کلمه.`,
      };
    }

    const spy = pickRandom(others.filter((p) => spyIds.includes(p.id)), rng);
    const decoys = others.filter((p) => !spyIds.includes(p.id)).slice(0, operativeLevel >= 5 ? 1 : 2);
    const shortlist = spy ? [spy, ...decoys] : decoys;
    const names = shortlist.map((p) => p.name).join('، ');
    return {
      success: true,
      abilityId: 'spy_radar',
      title: 'رادار سایه',
      timeBonusSeconds: bonusSec,
      flaggedPlayerId: spy?.id,
      intelText: `محدوده ردیابی (${spyIds.length} جاسوس): تمرکز روی «${names}» (+${bonusSec} ثانیه).`,
    };
  },

  counter_intel: ({ match, players, actorId, operativeLevel, rng = Math.random }) => {
    const spyIds = match._demoSecret?.spyIds ?? [];
    const shieldPercent = Math.min(45, 22 + operativeLevel * 2);
    const lastTurn = match.turns[match.turns.length - 1];
    const targetCandidate =
      players.find((p) => p.id === lastTurn?.toPlayerId && p.id !== actorId) ??
      pickRandom(players.filter((p) => p.id !== actorId), rng);

    if (!targetCandidate) {
      return {
        success: true,
        abilityId: 'counter_intel',
        title: 'ضدجاسوسی',
        lossShieldPercent: shieldPercent,
        intelText: `پروتکل ضدجاسوسی فعال شد: سپر ${shieldPercent}% برای محافظت از امتیاز.`,
      };
    }

    const isTargetSpy = spyIds.includes(targetCandidate.id);
    return {
      success: true,
      abilityId: 'counter_intel',
      title: 'ضدجاسوسی',
      lossShieldPercent: shieldPercent,
      safePlayerId: !isTargetSpy ? targetCandidate.id : undefined,
      flaggedPlayerId: isTargetSpy ? targetCandidate.id : undefined,
      intelText: isTargetSpy
        ? `هشدار قرمز! رفتار «${targetCandidate.name}» با الگوی نفوذی تطابق دارد + سپر ${shieldPercent}%.`
        : `تأیید امن: «${targetCandidate.name}» در بررسی ضدجاسوسی پاک بود + سپر ${shieldPercent}%.`,
    };
  },
};

export function executeOperativeAbility(
  operativeId: string,
  input: AbilityHandlerInput,
): AbilityExecutionResult {
  const op = getOperativeById(operativeId);
  const handler = ABILITY_HANDLERS[op.ability.id];
  return handler(input);
}
