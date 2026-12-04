import { useCallback, useEffect } from 'react';
import { Alert, BackHandler, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';

/**
 * Chặn back (hardware / stack / browser) khi đang trong chuyến active.
 * - Native: beforeRemove + BackHandler
 * - Web: history.pushState + popstate (giữ user trên màn hiện tại)
 */
export function useBlockLeaveActiveRide(enabled: boolean, message?: string) {
  const navigation = useNavigation();
  const body =
    message ??
    'Bạn đang có chuyến Hỏa Tiễn Bike đang hoạt động. Dùng Hủy tìm xe / Hủy chuyến nếu muốn thoát.';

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
      // Cho phép replace có chủ đích từ code — vẫn chặn POP / GO_BACK
      const action = (e as { data?: { action?: { type?: string } } }).data
        ?.action;
      const type = action?.type;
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
      // Đẩy lại state hiện tại để “nuốt” back
      window.history.pushState({ rfActiveRide: 1 }, '', window.location.href);
      warn();
    };

    window.history.pushState({ rfActiveRide: 1 }, '', window.location.href);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [enabled, warn]);
}
