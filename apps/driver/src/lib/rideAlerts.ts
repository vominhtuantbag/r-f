import { Alert, Platform } from 'react-native';

/** In-app + web push-style alert when a new trip is available. */
export function notifyIncomingRide(opts: {
  code: string;
  isParcel?: boolean;
  assigned?: boolean;
}): void {
  const title = opts.assigned ? 'Bạn được chỉ định chuyến mới' : 'Yêu cầu chuyến mới';
  const service = opts.isParcel ? 'Đặt xe & Giao hàng / Giao hàng' : 'Đặt xe';
  const body = opts.assigned
    ? `Chuyến ${opts.code} (${service}) đã được gán cho bạn.`
    : `Chuyến ${opts.code} (${service}) đang chờ nhận.`;

  Alert.alert(title, body);

  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window) {
    const show = () => {
      try {
        // eslint-disable-next-line no-new
        new Notification(title, { body, tag: `ride-${opts.code}` });
      } catch {
        // Ignore browsers that block Notification construction.
      }
    };
    if (Notification.permission === 'granted') {
      show();
    } else if (Notification.permission !== 'denied') {
      void Notification.requestPermission().then((p) => {
        if (p === 'granted') show();
      });
    }
  }
}
