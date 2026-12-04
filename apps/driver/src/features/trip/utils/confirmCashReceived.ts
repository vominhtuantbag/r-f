import type { RideFoodApi } from '@ridefood/api';
import type { Ride } from '@ridefood/types';

/**
 * Persist Driver «Đã nhận tiền mặt» → rides.payment_status=paid + cash_confirmed_at.
 * Soft-fail: UI vẫn sang bước sau nếu mạng lỗi (Rider sẽ mở rating khi sync kịp).
 */
export async function confirmCashReceivedTransition(
  rides: RideFoodApi['rides'],
  rideId: string,
): Promise<{ ride: Ride | null; softFail: boolean }> {
  try {
    const res = await rides.confirmCash(rideId);
    return { ride: res.data, softFail: false };
  } catch {
    try {
      const check = await rides.get(rideId);
      if (check.data.cashConfirmedAt || check.data.paymentStatus === 'paid') {
        return { ride: check.data, softFail: false };
      }
    } catch {
      /* ignore */
    }
    return { ride: null, softFail: true };
  }
}
