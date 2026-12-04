/**
 * Monthly tier reset: drop 3 major ranks (15 sub-levels), floor at Bronze I (1).
 * Schedule when active: 00:00 on day 01 every month (`0 0 1 * *`).
 */
export const LEVEL_RESET_CRON = '0 0 1 * *';
export const LEVEL_RESET_DROP_SUBLEVELS = 15; // 3 major ranks × 5
export const LEVEL_RESET_FLOOR = 1;

export const MAJOR_TIERS = [
  { id: 'bronze', label: 'Bronze', min: 1, max: 5 },
  { id: 'silver', label: 'Silver', min: 6, max: 10 },
  { id: 'gold', label: 'Gold', min: 11, max: 15 },
  { id: 'platinum', label: 'Platinum', min: 16, max: 20 },
  { id: 'diamond', label: 'Diamond', min: 21, max: 25 },
] as const;

const ROMAN = ['I', 'II', 'III', 'IV', 'V'] as const;

export function majorTierForLevel(level: number): (typeof MAJOR_TIERS)[number] {
  return (
    MAJOR_TIERS.find((t) => level >= t.min && level <= t.max) ?? MAJOR_TIERS[0]!
  );
}

export function levelShortCode(level: number): string {
  const tier = majorTierForLevel(level);
  const sub = ((level - 1) % 5) + 1;
  return `${tier.label[0] ?? 'B'}${ROMAN[sub - 1]?.[0] ?? 'I'}`;
}

export function defaultLevelTitle(level: number): string {
  const tier = majorTierForLevel(level);
  const sub = ((level - 1) % 5) + 1;
  return `${tier.label} ${ROMAN[sub - 1]}`;
}

/** Apply monthly reset rule to a level number. */
export function computeMonthlyResetLevel(currentLevel: number): number {
  const n = Math.floor(Number(currentLevel));
  if (!Number.isFinite(n) || n < 1) return LEVEL_RESET_FLOOR;
  return Math.max(LEVEL_RESET_FLOOR, n - LEVEL_RESET_DROP_SUBLEVELS);
}

export interface ResetPreviewRow {
  fromLevel: number;
  fromTitle: string;
  toLevel: number;
  toTitle: string;
}

/** Representative preview rows for the 5 major bands. */
export function buildResetPreview(): ResetPreviewRow[] {
  const samples = [25, 21, 20, 16, 15, 11, 10, 6, 5, 1];
  return samples.map((fromLevel) => {
    const toLevel = computeMonthlyResetLevel(fromLevel);
    return {
      fromLevel,
      fromTitle: defaultLevelTitle(fromLevel),
      toLevel,
      toTitle: defaultLevelTitle(toLevel),
    };
  });
}

export function nextResetAt(from = new Date()): Date {
  const y = from.getFullYear();
  const m = from.getMonth();
  const thisMonth = new Date(y, m, 1, 0, 0, 0, 0);
  if (from.getTime() < thisMonth.getTime()) return thisMonth;
  return new Date(y, m + 1, 1, 0, 0, 0, 0);
}
