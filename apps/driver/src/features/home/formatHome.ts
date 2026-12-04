import type { Currency } from '@ridefood/types';

const DEFAULT_VND: Currency = {
  code: 'VND',
  symbol: 'đ',
  decimalPlaces: 0,
  name: 'Vietnamese Dong',
};

/** Hiển thị kiểu `324.000 đ`. */
export function formatHomeEarnings(
  amountMinor: number,
  currency: Currency = DEFAULT_VND,
): string {
  const major =
    currency.decimalPlaces > 0
      ? amountMinor / 10 ** currency.decimalPlaces
      : amountMinor;
  const num = new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: currency.decimalPlaces,
    minimumFractionDigits: 0,
  }).format(major);
  return `${num} đ`;
}

/** Hiển thị kiểu `4,9`. */
export function formatHomeRating(rating: number): string {
  return rating.toFixed(1).replace('.', ',');
}
