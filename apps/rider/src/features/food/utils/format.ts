import type { Currency } from '@ridefood/types';
import { formatMoney } from '@ridefood/utils';

export function formatFoodMoney(amountMinor: number, currency: Currency): string {
  return formatMoney(amountMinor, { currency, locale: 'vi-VN' }).replace('₫', 'đ');
}

export function formatFoodDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}
