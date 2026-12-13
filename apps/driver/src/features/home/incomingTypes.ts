import type { DriverServiceKey } from './types';

export interface IncomingRideRequest {
  id: string;
  kind: 'ride' | 'parcel' | 'intercity';
  customerName: string;
  rating: number;
  distanceKm: number;
  etaMinutes: number;
  fareMinor: number;
  pickupAddress: string;
  dropoffAddress: string;
  code?: string;
}

export interface IncomingFoodOrder {
  id: string;
  kind: 'food';
  restaurantName: string;
  rating: number;
  distanceKm: number;
  etaMinutes: number;
  payoutMinor: number;
  itemCount: number;
  orderCode: string;
  pickupLabel: string;
  dropoffAddress: string;
  /** ISO timestamp — dùng lọc thông báo poll trong 2 phút */
  createdAt?: string;
  /** pending | ready — để báo Nhận đơn lại khi quán Đã xong */
  status?: string;
}

/** Đơn đồ ăn tài xế đã nhận — chờ lấy / đang giao */
export interface ActiveFoodDelivery {
  id: string;
  orderCode: string;
  status: string;
  restaurantName: string;
  pickupLabel: string;
  dropoffAddress: string;
  itemCount: number;
  payoutMinor: number;
}

export type IncomingHomeItem = IncomingRideRequest | IncomingFoodOrder;

export function isFoodOrder(item: IncomingHomeItem): item is IncomingFoodOrder {
  return item.kind === 'food';
}

export function serviceStatusHint(service: DriverServiceKey, online: boolean): string {
  if (!online) return 'chưa nhận chuyến';
  switch (service) {
    case 'ride':
      return 'đang chờ chuyến xe';
    case 'food':
      return 'đang chờ đơn đồ ăn';
    case 'parcel':
      return 'đang chờ đơn giao hàng';
    case 'intercity':
      return 'đang chờ chuyến liên tỉnh';
  }
}

export function feedHeading(service: DriverServiceKey, count: number): string {
  switch (service) {
    case 'ride':
      return `${count} yêu cầu gần đây`;
    case 'food':
      return `${count} đơn hàng gần đây`;
    case 'parcel':
      return `${count} đơn giao hàng gần đây`;
    case 'intercity':
      return `${count} chuyến liên tỉnh gần đây`;
  }
}

export function emptyFeedText(service: DriverServiceKey): string {
  switch (service) {
    case 'ride':
      return 'Chưa có yêu cầu đặt xe gần đây.';
    case 'food':
      return 'Chưa có đơn đồ ăn gần đây.';
    case 'parcel':
      return 'Chưa có đơn giao hàng gần đây.';
    case 'intercity':
      return 'Chưa có chuyến liên tỉnh gần đây.';
  }
}
