/** Hiển thị kiểu `73.960 đ`. */
export function formatTripMoney(amountMinor: number): string {
  const num = new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(Math.round(amountMinor));
  return `${num} đ`;
}

export function formatTripKm(meters: number | null | undefined): string {
  if (meters == null || meters <= 0) return '—';
  const km = meters / 1000;
  return `${km.toFixed(1).replace('.', ',')} km`;
}

export function formatEtaLabel(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes)) return '— phút';
  if (minutes < 1) return '< 1 phút';
  return `${Math.max(1, Math.round(minutes))} phút`;
}

export function paymentMethodLabel(method: string): string {
  switch (method) {
    case 'cash':
      return 'Tiền mặt';
    case 'wallet':
      return 'Ví';
    case 'card':
      return 'Thẻ';
    default:
      return 'Tiền mặt';
  }
}

export function firstNameOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return parts[parts.length - 1] || fullName || 'Khách';
}
