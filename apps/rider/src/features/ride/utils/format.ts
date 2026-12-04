import type { Currency, GeoPoint } from '@ridefood/types';
import { formatMoney, roundFareMinor } from '@ridefood/utils';

export function formatRideMoney(amountMinor: number, currency: Currency): string {
  const rounded = roundFareMinor(amountMinor, currency);
  return formatMoney(rounded, { currency, locale: 'vi-VN' }).replace('₫', 'đ');
}

export function formatRideDistanceKm(meters: number): string {
  const km = meters / 1000;
  if (km < 1) return `${Math.round(meters)} m`;
  return `${km.toFixed(1).replace('.', ',')} km`;
}

export function formatRideDistanceKmDot(meters: number): string {
  const km = meters / 1000;
  return `${km.toFixed(1)} km`;
}

/** Haversine distance in meters. */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function midpoint(a: GeoPoint, b: GeoPoint): GeoPoint {
  return { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 };
}

export function paymentMethodLabel(method: string): string {
  switch (method) {
    case 'cash':
      return 'Tiền mặt';
    case 'wallet':
      return 'Ví Hỏa Tiễn';
    case 'stripe':
    case 'card':
      return 'Thẻ';
    default:
      return method;
  }
}

export function formatSearchTimer(elapsedMs: number): string {
  const totalSec = Math.max(0, Math.floor(elapsedMs / 1000));
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/** Đếm ngược mm:ss (vd. 02:00 → 00:00). */
export function formatCountdown(remainingMs: number): string {
  return formatSearchTimer(Math.max(0, remainingMs));
}

/** Dòng trạng thái phụ theo thời gian còn lại của tìm kiếm 2 phút. */
export function searchStatusHint(remainingMs: number): string {
  if (remainingMs > 80_000) {
    return 'Đang gửi yêu cầu đến các tài xế gần điểm đón nhất...';
  }
  if (remainingMs > 40_000) {
    return 'Đang mở rộng bán kính tìm kiếm quanh khu vực của bạn...';
  }
  return 'Đang ưu tiên kết nối tài xế Hỏa Tiễn Bike gần nhất...';
}

export function formatEtaMinutes(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return '— phút';
  const mins = Math.max(1, Math.round(seconds / 60));
  return `~${mins} phút`;
}

/** Chọn đúng loại xe máy từ danh sách thị trường (bỏ qua ô tô / tải). */
export function pickMotorbikeVehicle<T extends { id: string; slug?: string; name: string }>(
  vehicles: T[],
): T | null {
  if (!vehicles.length) return null;
  const bike =
    vehicles.find((v) => (v.slug ?? '').toLowerCase() === 'bike') ||
    vehicles.find((v) => {
      const n = v.name.toLowerCase();
      return n.includes('máy') || n.includes('bike') || n.includes('ôm') || n.includes('2 bánh');
    });
  return bike ?? vehicles[0] ?? null;
}
