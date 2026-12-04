export type ActiveTripPhase =
  | 'ARRIVING_PICKUP'
  | 'AT_PICKUP'
  | 'ON_TRIP'
  | 'COLLECT_PAYMENT'
  | 'TRIP_COMPLETE'
  | 'IDLE_SEARCHING';

export type TripPaymentMethod = 'cash' | 'wallet' | 'card';

export interface ActiveTripData {
  rideId: string;
  code: string;
  customerName: string;
  customerFirstName: string;
  paymentMethod: TripPaymentMethod;
  pickupAddress: string;
  dropoffAddress: string;
  pickupPoint: { lat: number; lng: number };
  dropoffPoint: { lat: number; lng: number };
  /** ETA tới điểm đón / điểm trả (phút). */
  etaMinutes: number | null;
  distanceMeters: number | null;
  /** Cước ước tính / cuối (minor units). */
  fareMinor: number;
  baseFareMinor: number;
  distanceFareMinor: number;
  currencySymbol: string;
  /** Chiết khấu nền tảng % khi tiền mặt. */
  commissionPercent: number;
  completedAtLabel?: string;
  /** Mã PIN lên xe (khớp Rider). */
  otpCode?: string | null;
  /** Market/ride yêu cầu PIN trước khi start. Mặc định true. */
  otpRequired?: boolean;
  riderPhone?: string | null;
}

export interface ActiveTripCallbacks {
  onConfirmArrival: () => Promise<void> | void;
  /** Bắt đầu chuyến sau khi xác thực PIN (truyền otp đã khớp / bỏ qua). */
  onStartTrip: (otp: string) => Promise<void> | void;
  onSlideEndTrip: () => Promise<void> | void;
  onConfirmCashReceived: () => Promise<void> | void;
  onSubmitRatingAndNextTrip: (payload: {
    rating: number;
    tags: string[];
  }) => Promise<void> | void;
  onCancelTrip: () => Promise<void> | void;
  onOpenNavigation: (target: 'pickup' | 'dropoff') => void;
  onOpenChat: () => void;
  onOpenMenu: () => void;
  onOpenSafety: () => void;
}

export const RATING_TAGS = ['Lịch sự', 'Đúng giờ', 'Chỉ đường rõ ràng'] as const;
