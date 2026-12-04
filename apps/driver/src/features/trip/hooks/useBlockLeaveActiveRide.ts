import { useCallback, useEffect } from 'react';
import { Alert, BackHandler, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';

/**
 * Chặn back (hardware / stack / browser) khi Driver còn chuyến chưa tất toán.
 * Không hủy / không nhả chuyến — chỉ cảnh báo ở lại.
 */
export function useBlockLeaveActiveRide(enabled: boolean, message?: string) {
  const navigation = useNavigation();
  const body =
    message ??
    'Bạn đang có chuyến Hỏa Tiễn Bike chưa hoàn tất. Hoàn tất «Trượt kết thúc chuyến» → «Đã nhận tiền mặt» hoặc Hủy chuyến hợp lệ để thoát.';

  const warn = useCallback(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.alert(body);
      return;
    }
    Alert.alert('Chuyến đang hoạt động', body, [{ text: 'Ở lại', style: 'cancel' }]);
  }, [body]);

  useEffect(() => {
    if (!enabled) return;

    const unsub = navigation.addListener('beforeRemove', (e) => {
      const action = (e as { data?: { action?: { type?: string } } }).data
        ?.action;
      const type = action?.type;
      // Cho phép REPLACE / NAVIGATE có chủ đích từ code recovery
      if (type && type !== 'POP' && type !== 'GO_BACK') return;
      e.preventDefault();
      warn();
    });

    return unsub;
  }, [enabled, navigation, warn]);

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      warn();
      return true;
    });
    return () => sub.remove();
  }, [enabled, warn]);

  useEffect(() => {
    if (!enabled || Platform.OS !== 'web' || typeof window === 'undefined') return;

    const onPopState = () => {
      window.history.pushState({ rfDriverActiveRide: 1 }, '', window.location.href);
      warn();
    };

    window.history.pushState({ rfDriverActiveRide: 1 }, '', window.location.href);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [enabled, warn]);
}
