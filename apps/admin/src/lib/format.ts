import type { Currency } from '@ridefood/types';
import { formatMoney } from '@ridefood/utils';

const VND: Currency = {
  code: 'VND',
  symbol: '₫',
  decimalPlaces: 0,
  name: 'Vietnamese Dong',
};

export function formatVnd(amountMinor: number, currency: Currency = VND): string {
  return formatMoney(amountMinor, { currency, locale: 'vi-VN' }).replace('₫', 'đ');
}

export function formatKm(meters: number | null | undefined): string {
  if (meters == null) return '—';
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function paymentLabel(method: string): string {
  switch (method) {
    case 'cash':
      return 'Tiền mặt';
    case 'wallet':
      return 'Chuyển khoản / Ví';
    case 'card':
      return 'Thẻ';
    default:
      return method;
  }
}
