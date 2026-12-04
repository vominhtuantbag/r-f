import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert, AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { subscribeDriverVerification } from '@ridefood/supabase';
import type { DriverOnboardingStatus, DriverVerificationStatus } from '@ridefood/types';
import { isAuthFailure } from '../../lib/authErrors';
import { useApi, useAuth } from '../../providers/AppProviders';
import { loadJson, saveJson } from '../../lib/storage';
import { BRAND } from '../../theme/brand';

interface VerificationContextValue {
  status: DriverOnboardingStatus | null;
  loading: boolean;
  /** Fetch onboarding thất bại vì hết phiên — Auth Gate ưu tiên Đăng nhập. */
  authExpired: boolean;
  canGoOnline: boolean;
  verificationStatus: DriverVerificationStatus;
  refresh: () => Promise<DriverOnboardingStatus | null>;
  /** Route target after login / session restore — chỉ khi đã auth hợp lệ. */
  onboardingRoute: '/onboarding/documents' | '/onboarding/vehicle' | null;
  setOnlineSafe: (online: boolean) => Promise<boolean>;
}

const VerificationContext = createContext<VerificationContextValue | null>(null);

function approvedNoticeKey(userId: string): string {
  return `rf.driver.approvedNotice.${userId}`;
}

export function useDriverVerification(): VerificationContextValue {
  const ctx = useContext(VerificationContext);
  if (!ctx) throw new Error('useDriverVerification requires VerificationProvider');
  return ctx;
}

export function VerificationProvider({ children }: { children: React.ReactNode }) {
  const { api } = useApi();
  const { user, isAuthenticated, online, setOnline, market, signOut } = useAuth();
  const [status, setStatus] = useState<DriverOnboardingStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [authExpired, setAuthExpired] = useState(false);
  const [approvedModal, setApprovedModal] = useState(false);
  const prevStatus = useRef<DriverVerificationStatus | null>(null);
  const statusRef = useRef<DriverOnboardingStatus | null>(null);
  statusRef.current = status;
  /** Tránh mở modal 2 lần từ realtime + refresh trong cùng lần duyệt. */
  const noticeInFlight = useRef(false);
  const onlineToggleLock = useRef(false);
  const onlineRef = useRef(online);
  onlineRef.current = online;
  /** Khóa thông báo khi Admin thu hồi duyệt / chưa duyệt mà vẫn đang Trực tuyến. */
  const approvalLockNoticeRef = useRef(false);
  const signingOutRef = useRef(false);

  const markApprovedNoticeSeen = useCallback(async (userId: string) => {
    await saveJson(approvedNoticeKey(userId), { seen: true, at: new Date().toISOString() });
  }, []);

  const hasSeenApprovedNotice = useCallback(async (userId: string) => {
    const row = await loadJson<{ seen?: boolean }>(approvedNoticeKey(userId));
    return Boolean(row?.seen);
  }, []);

  const clearApprovedNotice = useCallback(async (userId: string) => {
    await saveJson(approvedNoticeKey(userId), null);
  }, []);

  /**
   * Chỉ hiện «Hồ sơ đã được duyệt» đúng 1 lần khi chuyển sang approved.
   * Đã duyệt từ trước / reload / poll lại → không hiện.
   */
  const maybeShowApprovedOnce = useCallback(
    async (
      userId: string,
      previous: DriverVerificationStatus | null,
      next: DriverVerificationStatus,
    ) => {
      if (next !== 'approved') {
        // Cho phép hiện lại nếu Admin từ chối rồi duyệt lại sau này
        if (previous === 'approved') {
          await clearApprovedNotice(userId);
        }
        return;
      }

      // Lần fetch đầu đã là approved (reload / đăng nhập lại) → đánh dấu đã xem, không hiện
      if (previous == null || previous === 'approved') {
        const seen = await hasSeenApprovedNotice(userId);
        if (!seen) await markApprovedNoticeSeen(userId);
        return;
      }

      // Chuyển pending/rejected/unsubmitted → approved
      if (noticeInFlight.current) return;
      const seen = await hasSeenApprovedNotice(userId);
      if (seen) return;

      noticeInFlight.current = true;
      await markApprovedNoticeSeen(userId);
      setApprovedModal(true);
      noticeInFlight.current = false;
    },
    [clearApprovedNotice, hasSeenApprovedNotice, markApprovedNoticeSeen],
  );

  const refresh = useCallback(async () => {
    if (!user?.id) {
      setStatus(null);
      setAuthExpired(false);
      return null;
    }
    setLoading(true);
    try {
      const res = await api.driver.onboarding();
      const next = res.data;
      const previous = prevStatus.current;
      setAuthExpired(false);
      setStatus(next);
      prevStatus.current = next.verificationStatus;
      await maybeShowApprovedOnce(user.id, previous, next.verificationStatus);

      const localOnline = onlineRef.current;
      // Đồng bộ Trực tuyến / Ngoại tuyến với server + local (F5 / kill / Admin thu hồi duyệt)
      if (!next.canGoOnline) {
        if (localOnline || next.isOnline) {
          setOnline(false, { skipRemote: false });
          if (!approvalLockNoticeRef.current) {
            approvalLockNoticeRef.current = true;
            Alert.alert(
              'Đã chuyển sang Ngoại tuyến',
              next.verificationStatus === 'rejected'
                ? 'Hồ sơ bị từ chối — không thể giữ Trực tuyến. Vui lòng cập nhật giấy tờ rồi gửi lại.'
                : next.verificationStatus === 'pending'
                  ? 'Hồ sơ đang chờ duyệt — tạm khóa Trực tuyến cho đến khi được phê duyệt.'
                  : 'Vui lòng hoàn tất hồ sơ trước khi bật Trực tuyến.',
            );
          }
        }
      } else {
        approvalLockNoticeRef.current = false;
        // Không đụng khi đang gạt switch (optimistic)
        if (!onlineToggleLock.current) {
          if (next.isOnline && !localOnline) {
            // Server còn Trực tuyến (sau F5 / cache local mất) → khôi phục UI
            setOnline(true, { skipRemote: true });
          } else if (!next.isOnline && localOnline) {
            // Local còn Trực tuyến nhưng server offline → khẳng định lại lên server
            try {
              await api.driver.setOnline(true, market?.center ?? undefined);
              setOnline(true, { skipRemote: true });
            } catch {
              setOnline(false, { skipRemote: true });
            }
          }
        }
      }
      return next;
    } catch (e) {
      // Không map 401 / JWT hết hạn → «chưa nộp giấy tờ» (EMPTY unsubmitted)
      if (isAuthFailure(e)) {
        setAuthExpired(true);
        setStatus(null);
        statusRef.current = null;
        prevStatus.current = null;
        if (!signingOutRef.current) {
          signingOutRef.current = true;
          try {
            await signOut();
          } finally {
            signingOutRef.current = false;
          }
        }
        return null;
      }
      // Lỗi mạng tạm: giữ status cũ nếu có — không ép vào Giấy tờ hồ sơ
      return statusRef.current;
    } finally {
      setLoading(false);
    }
  }, [api.driver, market?.center, maybeShowApprovedOnce, setOnline, signOut, user?.id]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setStatus(null);
      statusRef.current = null;
      setAuthExpired(false);
      prevStatus.current = null;
      setApprovedModal(false);
      noticeInFlight.current = false;
      return;
    }
    void refresh();
  }, [isAuthenticated, user?.id, refresh]);

  // Realtime: Admin duyệt → refresh (modal chỉ mở qua maybeShowApprovedOnce)
  useEffect(() => {
    if (!user?.id) return;
    const sub = subscribeDriverVerification(user.id, () => {
      void refresh();
    });
    return () => {
      void sub.unsubscribe();
    };
  }, [refresh, user?.id]);

  // Foreground re-fetch fallback
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && user?.id) void refresh();
    });
    return () => sub.remove();
  }, [refresh, user?.id]);

  /**
   * Force onboarding only when hồ sơ chưa gửi đủ (lần đầu) **và** phiên còn hợp lệ.
   * Auth hết hạn → không bao giờ trả documents (Auth Gate → Đăng nhập).
   * Approved → Home. Pending/rejected sau khi đã gửi → Home khóa xem.
   */
  const onboardingRoute = useMemo(() => {
    if (authExpired || !isAuthenticated) return null;
    // Chưa có status: đợi fetch (layout đã chờ verificationLoading)
    if (!status) return null;
    // Đã duyệt → Home
    if (status.verificationStatus === 'approved' || status.canGoOnline) {
      return null;
    }
    // Đã nộp đủ 2 bước → Home (khóa xem), không ép lại onboarding
    if (status.onboardingSubmitted || (status.documentsSubmittedAt && status.vehicleSubmittedAt)) {
      return null;
    }
    // Lần đầu: thiếu giấy tờ → documents; thiếu xe → vehicle
    if (!status.documentsSubmittedAt) {
      return '/onboarding/documents' as const;
    }
    if (!status.vehicleSubmittedAt) {
      return '/onboarding/vehicle' as const;
    }
    return null;
  }, [authExpired, isAuthenticated, status]);

  const setOnlineSafe = useCallback(
    async (next: boolean) => {
      if (onlineToggleLock.current) return false;

      const approved =
        status?.verificationStatus === 'approved' || Boolean(status?.canGoOnline);

      // Chỉ chặn + thông báo khi chưa duyệt hồ sơ. Đã duyệt → đổi chế độ im lặng.
      if (next && status && !approved) {
        const msg =
          status.verificationStatus === 'rejected'
            ? 'Hồ sơ bị từ chối. Cập nhật giấy tờ / phương tiện rồi gửi lại trước khi bật Trực tuyến.'
            : status.verificationStatus === 'pending'
              ? 'Hồ sơ của bạn đang chờ quản trị viên duyệt. Bạn chưa thể bật trạng thái Trực tuyến cho đến khi hồ sơ được phê duyệt.'
              : 'Vui lòng hoàn tất Giấy tờ hồ sơ và Yêu cầu phương tiện trước khi bật Trực tuyến.';
        Alert.alert('Chưa thể trực tuyến', msg);
        return false;
      }

      const previous = online;
      onlineToggleLock.current = true;
      // Optimistic UI — không chờ GPS / mạng
      setOnline(next, { skipRemote: true });

      try {
        // Presence nhanh: dùng tâm market (đã có sẵn). GPS tinh chỉnh chạy nền.
        const point = market?.center ?? undefined;
        await api.driver.setOnline(next, point);

        if (next) {
          void (async () => {
            try {
              const { getDriverPosition } = await import('../../lib/geolocation');
              const refined = await getDriverPosition({
                timeoutMs: 4_000,
                maximumAgeMs: 60_000,
                enableHighAccuracy: false,
                fallback: market?.center ?? null,
              });
              await api.driver.setOnline(true, refined);
            } catch {
              /* giữ presence đã ghi */
            }
          })();
        }
        return true;
      } catch (e) {
        setOnline(previous, { skipRemote: true });
        const msg =
          e instanceof Error
            ? e.message
            : 'Không thể cập nhật trạng thái. Vui lòng thử lại.';
        Alert.alert(next ? 'Không thể bật Trực tuyến' : 'Không thể tắt Trực tuyến', msg);
        return false;
      } finally {
        onlineToggleLock.current = false;
      }
    },
    [api.driver, market?.center, online, setOnline, status],
  );

  const value = useMemo<VerificationContextValue>(
    () => ({
      status,
      loading,
      authExpired,
      canGoOnline:
        Boolean(status?.canGoOnline) || status?.verificationStatus === 'approved',
      verificationStatus: status?.verificationStatus ?? 'unsubmitted',
      refresh,
      onboardingRoute,
      setOnlineSafe,
    }),
    [authExpired, status, loading, refresh, onboardingRoute, setOnlineSafe],
  );

  return (
    <VerificationContext.Provider value={value}>
      {children}
      <Modal visible={approvedModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Hồ sơ đã được duyệt</Text>
            <Text style={styles.modalBody}>
              Chúc mừng! Bạn đã có thể bật trạng thái Trực tuyến để bắt đầu nhận chuyến.
            </Text>
            <Pressable
              style={styles.modalBtn}
              onPress={() => {
                setApprovedModal(false);
                if (user?.id) void markApprovedNoticeSeen(user.id);
              }}
              accessibilityRole="button"
            >
              <Text style={styles.modalBtnLabel}>Đã hiểu</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </VerificationContext.Provider>
  );
}

/** Optional focus refresh helper for home tab. */
export function useRefreshVerificationOnFocus() {
  const { refresh } = useDriverVerification();
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 22,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: BRAND.tealDark,
    textAlign: 'center',
  },
  modalBody: {
    marginTop: 10,
    fontSize: 15,
    lineHeight: 22,
    color: BRAND.textSub,
    textAlign: 'center',
  },
  modalBtn: {
    marginTop: 20,
    backgroundColor: BRAND.tealDark,
    borderRadius: 12,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnLabel: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
});
