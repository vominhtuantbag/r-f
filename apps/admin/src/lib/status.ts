import type { FoodOrderStatus, RideStatus } from '@ridefood/types';

export function rideStatusLabel(status: RideStatus | string): string {
  switch (status) {
    case 'draft':
      return 'Đã đặt lịch';
    case 'searching':
    case 'bidding':
      return 'Đang tìm tài xế';
    case 'accepted':
      return 'Chờ nhận chuyến';
    case 'driver_arrived':
      return 'Tài xế đã đến';
    case 'in_progress':
      return 'Đang thực hiện';
    case 'completed':
      return 'Hoàn thành';
    case 'cancelled':
      return 'Đã hủy';
    case 'pending_review':
      return 'Chờ duyệt';
    default:
      return status;
  }
}

export function orderStatusLabel(status: FoodOrderStatus | string): string {
  switch (status) {
    case 'pending':
      return 'Chờ quán';
    case 'accepted':
      return 'Quán nhận';
    case 'preparing':
      return 'Đang chuẩn bị';
    case 'ready':
      return 'Sẵn sàng';
    case 'picked_up':
      return 'Đã lấy hàng';
    case 'delivered':
      return 'Đã giao';
    case 'cancelled':
      return 'Đã hủy';
    case 'refunded':
      return 'Hoàn tiền';
    default:
      return status;
  }
}

export function statusTone(
  status: string,
): 'success' | 'warn' | 'danger' | 'info' | 'muted' {
  if (['completed', 'delivered', 'accepted', 'ready'].includes(status)) return 'success';
  if (['cancelled', 'refunded'].includes(status)) return 'danger';
  if (['searching', 'bidding', 'pending', 'preparing', 'in_progress'].includes(status)) {
    return 'warn';
  }
  if (['driver_arrived', 'picked_up'].includes(status)) return 'info';
  return 'muted';
}
